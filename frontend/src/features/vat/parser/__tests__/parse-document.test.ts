import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseDocument } from "@/src/features/vat/parser";

function readFixture(relativePath: string): string {
  const filePath = path.resolve(process.cwd(), "..", "resources", "pint-ae", relativePath);
  return fs.readFileSync(filePath, "utf8");
}

describe("parseDocument", () => {
  it("parses standard tax invoice xml into canonical facts", () => {
    const xml = readFixture("trn-invoice/example/Standard tax invoice.xml");
    const result = parseDocument(xml);
    expect(result.model).toBeDefined();
    expect(result.model?.header.documentType).toBe("invoice");
    expect(result.model?.header.supplierCountry).toBe("AE");
    expect(result.model?.header.buyerCountry).toBe("AE");
    expect(result.model?.lines.length).toBeGreaterThan(0);
    expect(result.model?.lines[0].declaredTaxCategoryCode).toBeTruthy();
  });

  it("parses zero-rated invoice xml", () => {
    const xml = readFixture("trn-invoice/example/Zero rated supplies.xml");
    const result = parseDocument(xml);
    expect(result.model?.header.documentType).toBe("invoice");
    expect(result.model?.lines.length).toBeGreaterThan(0);
    expect(result.errors.filter((error) => error.severity === "error").length).toBe(0);
  });

  it("parses credit note xml", () => {
    const xml = readFixture("trn-creditnote/example/Standard tax credit Note.xml");
    const result = parseDocument(xml);
    expect(result.model?.header.documentType).toBe("credit-note");
    expect(result.model?.lines.length).toBeGreaterThan(0);
  });

  it("returns structured errors for missing required nodes", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
      xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
      xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
      <cbc:IssueDate>2026-01-01</cbc:IssueDate>
      <cac:InvoiceLine>
        <cbc:ID>1</cbc:ID>
      </cac:InvoiceLine>
    </Invoice>`;

    const result = parseDocument(xml);
    expect(result.model).toBeDefined();
    expect(result.errors.some((error) => error.code === "MISSING_SUPPLIER_COUNTRY")).toBe(true);
    expect(result.errors.some((error) => error.code === "MISSING_LINE_TAX_CATEGORY")).toBe(true);
  });
});
