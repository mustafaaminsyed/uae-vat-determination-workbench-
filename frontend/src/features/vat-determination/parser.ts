import { DOMParser } from "@xmldom/xmldom";
import xpath from "xpath";
import invoiceMapping from "@/src/features/vat-determination/mappings/pintae_ubl_invoice.json";
import creditNoteMapping from "@/src/features/vat-determination/mappings/pintae_ubl_creditnote.json";
import type { DocumentType, Issue, TaxFactModel, TaxLineFact } from "@/src/features/vat-determination/types";

const NS = {
  cbc: "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2",
  cac: "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2",
};
const select = xpath.useNamespaces(NS);

type Mapping = typeof invoiceMapping;
type XmlNode = any;

function textByXPaths(doc: XmlNode, xpaths: string[] | undefined, contextNode?: XmlNode): string | undefined {
  if (!xpaths) return undefined;
  for (const xp of xpaths) {
    const node = select(xp, contextNode ?? doc, true) as any;
    if (typeof node === "string" && node.trim()) return node.trim();
    const out = node?.firstChild?.data ?? node?.data ?? node?.textContent;
    if (out && String(out).trim()) return String(out).trim();
  }
  return undefined;
}

function numberByXPaths(doc: XmlNode, xpaths: string[] | undefined, contextNode?: XmlNode): number | undefined {
  const v = textByXPaths(doc, xpaths, contextNode);
  if (!v) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function parseLines(doc: XmlNode, mapping: Mapping): TaxLineFact[] {
  const lineNodes = select(mapping.line.path, doc) as any[];
  return lineNodes.map((node, idx) => ({
    lineId: textByXPaths(doc, mapping.line.id, node) ?? String(idx + 1),
    description: textByXPaths(doc, mapping.line.description, node) ?? "",
    declaredCategoryCode: (textByXPaths(doc, mapping.line.declaredCategoryCode, node) ?? "").toUpperCase(),
    declaredExemptionCode: textByXPaths(doc, mapping.line.declaredExemptionCode, node),
    taxPercent: numberByXPaths(doc, mapping.line.taxPercent, node) ?? 0,
    taxableAmount: numberByXPaths(doc, mapping.line.taxableAmount, node) ?? 0,
    taxAmount: numberByXPaths(doc, mapping.line.taxAmount, node) ?? 0,
  }));
}

function collectHints(doc: XmlNode): string[] {
  const nodes = select("//*[local-name()='Note' or local-name()='Description' or local-name()='Name' or local-name()='ID']", doc) as any[];
  const hints = nodes
    .map((n) => (n.textContent ?? n.firstChild?.data ?? "").trim())
    .filter(Boolean)
    .map((v) => v.toLowerCase());
  return Array.from(new Set(hints));
}

export function detectDocumentType(xmlText: string): DocumentType {
  if (xmlText.includes("<CreditNote") || xmlText.includes(":CreditNote")) return "credit-note";
  return "invoice";
}

export function parseTaxFacts(xmlText: string): { facts?: TaxFactModel; issues: Issue[] } {
  const issues: Issue[] = [];
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(xmlText, "text/xml");
  } catch (error) {
    return {
      issues: [{
        id: "parser-invalid-xml",
        severity: "critical",
        ruleId: "parser.xml",
        message: `Malformed XML: ${(error as Error).message}`,
        source: "parser",
      }],
    };
  }

  const documentType = detectDocumentType(xmlText);
  const mapping = documentType === "invoice" ? invoiceMapping : creditNoteMapping;

  const facts: TaxFactModel = {
    documentType,
    documentId: textByXPaths(doc, ["/*/cbc:ID"]),
    supplierCountry: textByXPaths(doc, mapping.fields.supplierCountry),
    supplierTRN: textByXPaths(doc, mapping.fields.supplierTRN),
    buyerCountry: textByXPaths(doc, mapping.fields.buyerCountry),
    buyerTRN: textByXPaths(doc, mapping.fields.buyerTRN),
    invoiceDate: textByXPaths(doc, mapping.fields.invoiceDate),
    dueDate: textByXPaths(doc, mapping.fields.dueDate),
    paymentTerms: textByXPaths(doc, mapping.fields.paymentTerms),
    shipToCountry: textByXPaths(doc, mapping.fields.shipToCountry) ?? textByXPaths(doc, mapping.fields.buyerCountry),
    deliveryLocation: textByXPaths(doc, mapping.fields.deliveryLocation),
    headerTaxCategoryCode: (textByXPaths(doc, mapping.fields.headerTaxCategoryCode) ?? "").toUpperCase(),
    headerExemptionCode: textByXPaths(doc, mapping.fields.headerExemptionCode),
    headerTaxPercent: numberByXPaths(doc, mapping.fields.headerTaxPercent),
    headerTaxableAmount: numberByXPaths(doc, mapping.fields.headerTaxableAmount),
    headerTaxAmount: numberByXPaths(doc, mapping.fields.headerTaxAmount),
    supplyTypeHints: collectHints(doc),
    lines: parseLines(doc, mapping),
  };

  const required: Array<[keyof TaxFactModel, string]> = [
    ["supplierCountry", "Supplier country missing"],
    ["buyerCountry", "Buyer country missing"],
    ["invoiceDate", "Invoice issue date missing"],
  ];

  for (const [field, msg] of required) {
    if (!facts[field]) {
      issues.push({
        id: `missing-${String(field)}`,
        severity: "major",
        ruleId: "parser.required",
        message: msg,
        source: "parser",
      });
    }
  }

  if (!facts.lines.length) {
    issues.push({
      id: "missing-lines",
      severity: "critical",
      ruleId: "parser.lines",
      message: "No taxable lines found in document.",
      source: "parser",
    });
  }

  return { facts, issues };
}
