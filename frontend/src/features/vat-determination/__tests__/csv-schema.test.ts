import { describe, expect, it } from "vitest";
import {
  buildCombinedTemplate,
  mergeHeaderLineCsv,
  parseScenarioCsv,
  validateCsvSchema,
} from "@/src/features/vat-determination";

describe("csv schema and ingest", () => {
  it("validates a PINT-AE combined template", () => {
    const template = buildCombinedTemplate();
    const validation = validateCsvSchema(template, "combined");
    expect(validation.missingColumns).toEqual([]);
    expect(validation.rowIssues).toEqual([]);
  });

  it("flags missing required columns", () => {
    const badCsv = ["document_id,document_type", "INV-1,invoice"].join("\n");
    const validation = validateCsvSchema(badCsv, "combined");
    expect(validation.missingColumns.length).toBeGreaterThan(0);
  });

  it("merges header and line csv into canonical line-bearing documents", () => {
    const headerCsv = [
      "document_id,document_type,invoice_date,due_date,supplier_country,supplier_trn,buyer_country,buyer_trn,ship_to_country,delivery_location,payment_terms,supply_type_hint,currency_code",
      "INV-1,invoice,2026-01-01,2026-01-31,AE,100,AE,200,AE,Dubai,Net 30,goods,AED",
    ].join("\n");
    const lineCsv = [
      "document_id,line_id,line_description,tax_category_code,tax_exemption_code,taxable_amount,tax_percent,tax_amount",
      "INV-1,1,Line A,S,,1000,5,50",
      "INV-1,2,Line B,Z,,200,0,0",
    ].join("\n");

    const merged = mergeHeaderLineCsv(headerCsv, lineCsv);
    const docs = parseScenarioCsv("merged.csv", merged);

    expect(docs).toHaveLength(1);
    expect(docs[0]?.lines).toHaveLength(2);
    expect(docs[0]?.lines[0]?.declaredCategoryCode).toBe("S");
    expect(docs[0]?.lines[1]?.declaredCategoryCode).toBe("Z");
  });
});
