import { XMLParser } from "fast-xml-parser";
import invoiceMap from "./mappings/pintae_ubl_invoice.json";
import creditNoteMap from "./mappings/pintae_ubl_creditnote.json";
import type { DocumentType, TaxFactLine, TaxFactModel } from "./types";

type Mapping = {
  documentId: string[];
  issueDate: string[];
  dueDate: string[];
  supplierCountry: string[];
  supplierTrn: string[];
  buyerCountry: string[];
  buyerTrn: string[];
  shipToCountry: string[];
  paymentTerms: string[];
  linePath: string;
};

const parser = new XMLParser({
  ignoreAttributes: false,
  trimValues: true,
});

function asArray<T>(value: T | T[] | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function getAtPath(node: unknown, path: string): unknown {
  const steps = path.split(".");
  let current: unknown = node;
  for (const step of steps) {
    if (!current || typeof current !== "object") return undefined;
    const record = current as Record<string, unknown>;
    current = record[step];
    if (Array.isArray(current)) {
      current = current[0];
    }
  }
  return current;
}

function firstString(node: unknown, paths: string[]): string | undefined {
  for (const path of paths) {
    const value = getAtPath(node, path);
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return undefined;
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return undefined;
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? parsed : undefined;
}

function detectRoot(parsed: Record<string, unknown>): { type: DocumentType; root: Record<string, unknown>; map: Mapping } {
  if (parsed.Invoice && typeof parsed.Invoice === "object") {
    return { type: "invoice", root: parsed.Invoice as Record<string, unknown>, map: invoiceMap as Mapping };
  }
  if (parsed.CreditNote && typeof parsed.CreditNote === "object") {
    return { type: "creditnote", root: parsed.CreditNote as Record<string, unknown>, map: creditNoteMap as Mapping };
  }
  throw new Error("Unsupported XML root. Expected Invoice or CreditNote.");
}

function parseLine(line: Record<string, unknown>, index: number): TaxFactLine {
  const taxCategory =
    firstString(line, ["cac:Item.cac:ClassifiedTaxCategory.cbc:ID", "cac:TaxTotal.cac:TaxSubtotal.cac:TaxCategory.cbc:ID"]) ??
    "";
  const taxPercent = toNumber(
    getAtPath(line, "cac:Item.cac:ClassifiedTaxCategory.cbc:Percent") ??
      getAtPath(line, "cac:TaxTotal.cac:TaxSubtotal.cac:TaxCategory.cbc:Percent"),
  );
  const taxAmount = toNumber(getAtPath(line, "cac:TaxTotal.cbc:TaxAmount") ?? getAtPath(line, "cac:TaxTotal.cac:TaxSubtotal.cbc:TaxAmount"));
  const taxableAmount = toNumber(getAtPath(line, "cbc:LineExtensionAmount") ?? getAtPath(line, "cac:TaxTotal.cac:TaxSubtotal.cbc:TaxableAmount"));
  return {
    lineId: firstString(line, ["cbc:ID"]) ?? `line-${index + 1}`,
    description: firstString(line, ["cac:Item.cbc:Description", "cbc:Note"]) ?? "No description",
    taxCategoryCode: taxCategory,
    exemptionCode: firstString(line, [
      "cac:Item.cac:ClassifiedTaxCategory.cbc:TaxExemptionReasonCode",
      "cac:TaxTotal.cac:TaxSubtotal.cac:TaxCategory.cbc:TaxExemptionReasonCode",
    ]),
    taxPercent,
    taxableAmount,
    taxAmount,
  };
}

export function parsePintAeXml(sourceFile: string, xml: string): TaxFactModel {
  let parsed: Record<string, unknown>;
  try {
    parsed = parser.parse(xml) as Record<string, unknown>;
  } catch {
    throw new Error("Malformed XML: parser failed to decode document.");
  }

  const { type, root, map } = detectRoot(parsed);
  const rawLines = asArray(getAtPath(root, map.linePath) as Record<string, unknown> | Record<string, unknown>[] | undefined);
  if (rawLines.length === 0) {
    throw new Error("No invoice lines found in document.");
  }

  const facts: TaxFactModel = {
    sourceFile,
    documentType: type,
    documentId: firstString(root, map.documentId) ?? "UNKNOWN-DOC-ID",
    issueDate: firstString(root, map.issueDate),
    dueDate: firstString(root, map.dueDate),
    supplierCountry: firstString(root, map.supplierCountry),
    supplierTrn: firstString(root, map.supplierTrn),
    buyerCountry: firstString(root, map.buyerCountry),
    buyerTrn: firstString(root, map.buyerTrn),
    shipToCountry: firstString(root, map.shipToCountry),
    paymentTerms: firstString(root, map.paymentTerms),
    lines: rawLines.map((line, index) => parseLine(line, index)),
  };

  return facts;
}
