import { describe, expect, it } from "vitest";
import { adaptWorkbenchResponse, evaluateSufficiency } from "@/src/features/vat-determination";
import type { TaxFactModel, VatWorkbenchResponse } from "@/src/features/vat-determination";

describe("adapter and sufficiency", () => {
  it("adapts line fields for UI rendering", () => {
    const payload: VatWorkbenchResponse = {
      parsed: [],
      errors: [],
      results: [
        {
          sourceFile: "x.xml",
          documentId: "INV-1",
          header: { scope: "IN_UAE", treatment: "STANDARD_5", reverseCharge: false },
          lines: [
            {
              lineId: "1",
              description: "line",
              declaredCategory: "S",
              expectedCategory: "STANDARD_5",
              vatRate: 5,
              reverseCharge: false,
              issues: [],
            },
          ],
          score: {
            total: 100,
            classificationCorrectness: 100,
            dataCompleteness: 100,
            arithmeticConsistency: 100,
            schematronCompliance: 100,
            confidence: "High",
            penalties: { critical: 0, major: 0, minor: 0 },
          },
          issues: [],
          trace: [],
          facts: { documentType: "invoice", lines: [] },
          pipeline: {
            normalizedDocument: { documentType: "invoice", lines: [] },
            sufficiency: { status: "OK", missingFields: [] },
            classification: { scenario: "STANDARD_DOMESTIC_GOODS", confidence: 90, drivers: [] },
            determination: { lineResultsCount: 1, issueCount: 0 },
          },
        },
      ],
    };
    const adapted = adaptWorkbenchResponse(payload);
    expect(adapted.items[0].lineResults[0].declaredVatRate).toBe(5);
    expect(adapted.items[0].lineResults[0].expectedVatRate).toBe(5);
  });

  it("marks sufficiency blocked when categories or lines are missing", () => {
    const facts: TaxFactModel = {
      documentType: "invoice",
      documentId: "INV-X",
      supplierCountry: "AE",
      buyerCountry: "AE",
      invoiceDate: "2026-01-01",
      lines: [{ lineId: "1", description: "x", declaredCategoryCode: "", taxPercent: 0, taxableAmount: 0, taxAmount: 0 }],
    };
    const status = evaluateSufficiency(facts);
    expect(status.status).toBe("BLOCKED");
    expect(status.missingFields).toContain("line.declaredCategoryCode");
  });
});
