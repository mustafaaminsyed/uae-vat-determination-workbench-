import fs from "node:fs";
import path from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import xpath from "xpath";
import type { CanonicalDocumentType, ParseDocumentResult, ParseError, TaxFactLine, TaxFactModel } from "@/src/features/vat/parser/types";

const NS = {
  cbc: "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2",
  cac: "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2",
};
const select = xpath.useNamespaces(NS);

let cachedTaxCategoryCodes: Set<string> | null = null;

function toText(node: Node | string | number | boolean | undefined): string | undefined {
  if (node === undefined || node === null) return undefined;
  if (typeof node === "string") return node.trim() || undefined;
  if (typeof node === "number" || typeof node === "boolean") return String(node);
  const text = (node as Node).textContent?.trim();
  return text || undefined;
}

function toNumber(input: string | undefined): number | undefined {
  if (!input) return undefined;
  const parsed = Number(input);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function textByXpaths(doc: Document, xpaths: string[], context?: Node): string | undefined {
  for (const xp of xpaths) {
    const node = select(xp, context ?? doc, true) as Node | string | number | boolean | undefined;
    const value = toText(node);
    if (value) return value;
  }
  return undefined;
}

function detectDocumentType(doc: Document): CanonicalDocumentType | undefined {
  const invoiceRoot = select("/*[local-name()='Invoice']", doc, true);
  if (invoiceRoot) return "invoice";
  const creditRoot = select("/*[local-name()='CreditNote']", doc, true);
  if (creditRoot) return "credit-note";
  return undefined;
}

function readAllowedTaxCategoryCodes(): Set<string> {
  if (cachedTaxCategoryCodes) return cachedTaxCategoryCodes;
  const fallback = new Set(["S", "E", "O", "AE", "Z"]);
  try {
    const codelistPath = path.resolve(process.cwd(), "..", "resources", "pint-ae", "trn-invoice", "codelist", "Aligned-TaxCategoryCodes.gc");
    const xml = fs.readFileSync(codelistPath, "utf8");
    const matches = [...xml.matchAll(/<gc:Value\s+ColumnRef="id">[\s\S]*?<gc:SimpleValue>([^<]+)<\/gc:SimpleValue>/g)];
    if (!matches.length) {
      cachedTaxCategoryCodes = fallback;
      return fallback;
    }
    cachedTaxCategoryCodes = new Set(matches.map((match) => match[1].trim().toUpperCase()));
    return cachedTaxCategoryCodes;
  } catch {
    cachedTaxCategoryCodes = fallback;
    return fallback;
  }
}

function addMissingFieldError(errors: ParseError[], value: string | undefined, code: string, message: string, pathHint: string) {
  if (!value) {
    errors.push({
      code,
      message,
      path: pathHint,
      severity: "warning",
    });
  }
}

function parseLines(doc: Document, documentType: CanonicalDocumentType, shipToCountry: string | undefined, errors: ParseError[]): TaxFactLine[] {
  const linePath = documentType === "invoice" ? "/*/cac:InvoiceLine" : "/*/cac:CreditNoteLine";
  const lineNodes = select(linePath, doc) as Node[];
  if (!lineNodes.length) {
    errors.push({
      code: "MISSING_LINES",
      message: "Document has no invoice/credit-note lines.",
      path: linePath,
      severity: "error",
    });
    return [];
  }

  const allowedCodes = readAllowedTaxCategoryCodes();
  return lineNodes.map((lineNode, index) => {
    const lineId = textByXpaths(doc, ["cbc:ID"], lineNode) ?? String(index + 1);
    const description = textByXpaths(doc, ["cac:Item/cbc:Name", "cac:Item/cbc:Description"], lineNode) ?? "";
    const declaredTaxCategoryCode = textByXpaths(doc, ["cac:Item/cac:ClassifiedTaxCategory/cbc:ID"], lineNode)?.toUpperCase();
    const declaredPercent = toNumber(textByXpaths(doc, ["cac:Item/cac:ClassifiedTaxCategory/cbc:Percent"], lineNode));
    const taxableAmount = toNumber(textByXpaths(doc, ["cbc:LineExtensionAmount"], lineNode));
    const declaredTaxAmount = toNumber(
      textByXpaths(doc, ["cac:TaxTotal/cbc:TaxAmount", "cac:TaxTotal/cac:TaxSubtotal/cbc:TaxAmount"], lineNode),
    );
    const exemptionCode = textByXpaths(doc, ["cac:Item/cac:ClassifiedTaxCategory/cbc:TaxExemptionReasonCode"], lineNode);

    if (!declaredTaxCategoryCode) {
      errors.push({
        code: "MISSING_LINE_TAX_CATEGORY",
        message: `Line ${lineId} is missing declared tax category code.`,
        path: `${linePath}[${index + 1}]/cac:Item/cac:ClassifiedTaxCategory/cbc:ID`,
        severity: "error",
      });
    } else if (!allowedCodes.has(declaredTaxCategoryCode)) {
      errors.push({
        code: "UNKNOWN_TAX_CATEGORY",
        message: `Line ${lineId} has unknown tax category code '${declaredTaxCategoryCode}'.`,
        path: `${linePath}[${index + 1}]/cac:Item/cac:ClassifiedTaxCategory/cbc:ID`,
        severity: "warning",
      });
    }

    return {
      lineId,
      description,
      taxableAmount,
      declaredTaxCategoryCode,
      declaredPercent,
      declaredTaxAmount,
      exemptionCode,
      shipToCountry,
    };
  });
}

export function parseDocument(xml: string): ParseDocumentResult {
  const errors: ParseError[] = [];
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(xml, "text/xml");
  } catch (error) {
    return {
      errors: [
        {
          code: "MALFORMED_XML",
          message: `XML parsing failed: ${(error as Error).message}`,
          severity: "error",
        },
      ],
    };
  }

  const parseErrorNode = select("//*[local-name()='parsererror']", doc, true);
  if (parseErrorNode) {
    return {
      errors: [{ code: "MALFORMED_XML", message: "XML parser reported invalid markup.", severity: "error" }],
    };
  }

  const documentType = detectDocumentType(doc);
  if (!documentType) {
    return {
      errors: [
        {
          code: "UNSUPPORTED_DOCUMENT_TYPE",
          message: "Root element must be Invoice or CreditNote.",
          severity: "error",
        },
      ],
    };
  }

  const supplierCountry = textByXpaths(doc, ["/*/cac:AccountingSupplierParty/cac:Party/cac:PostalAddress/cac:Country/cbc:IdentificationCode"]);
  const supplierTRN = textByXpaths(doc, ["/*/cac:AccountingSupplierParty/cac:Party/cac:PartyTaxScheme/cbc:CompanyID"]);
  const buyerCountry = textByXpaths(doc, ["/*/cac:AccountingCustomerParty/cac:Party/cac:PostalAddress/cac:Country/cbc:IdentificationCode"]);
  const buyerTRN = textByXpaths(doc, ["/*/cac:AccountingCustomerParty/cac:Party/cac:PartyTaxScheme/cbc:CompanyID"]);
  const invoiceDate = textByXpaths(doc, ["/*/cbc:IssueDate"]);
  const shipToCountry = textByXpaths(doc, [
    "/*/cac:Delivery/cac:DeliveryLocation/cac:Address/cac:Country/cbc:IdentificationCode",
    "/*/cac:AccountingCustomerParty/cac:Party/cac:PostalAddress/cac:Country/cbc:IdentificationCode",
  ]);

  addMissingFieldError(
    errors,
    supplierCountry,
    "MISSING_SUPPLIER_COUNTRY",
    "Supplier country is missing.",
    "/*/cac:AccountingSupplierParty/.../cbc:IdentificationCode",
  );
  addMissingFieldError(
    errors,
    supplierTRN,
    "MISSING_SUPPLIER_TRN",
    "Supplier TRN is missing.",
    "/*/cac:AccountingSupplierParty/.../cbc:CompanyID",
  );
  addMissingFieldError(
    errors,
    buyerCountry,
    "MISSING_BUYER_COUNTRY",
    "Buyer country is missing.",
    "/*/cac:AccountingCustomerParty/.../cbc:IdentificationCode",
  );
  addMissingFieldError(
    errors,
    buyerTRN,
    "MISSING_BUYER_TRN",
    "Buyer TRN is missing.",
    "/*/cac:AccountingCustomerParty/.../cbc:CompanyID",
  );
  addMissingFieldError(errors, invoiceDate, "MISSING_INVOICE_DATE", "Invoice issue date is missing.", "/*/cbc:IssueDate");

  const lines = parseLines(doc, documentType, shipToCountry, errors);
  const model: TaxFactModel = {
    header: {
      supplierCountry,
      supplierTRN,
      buyerCountry,
      buyerTRN,
      documentType,
      invoiceDate,
    },
    lines,
  };

  return { model, errors };
}
