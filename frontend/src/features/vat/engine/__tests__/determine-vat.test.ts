import { describe, expect, it } from "vitest";
import { determineVat } from "@/src/features/vat/engine";
import type { TaxFactModel } from "@/src/features/vat/parser";

function modelWithLine(overrides: Partial<TaxFactModel["lines"][number]>, headerOverrides?: Partial<TaxFactModel["header"]>): TaxFactModel {
  return {
    header: {
      supplierCountry: "AE",
      supplierTRN: "123",
      buyerCountry: "AE",
      buyerTRN: "456",
      documentType: "invoice",
      invoiceDate: "2026-01-01",
      ...headerOverrides,
    },
    lines: [
      {
        lineId: "1",
        description: "Line",
        taxableAmount: 100,
        declaredTaxCategoryCode: "S",
        declaredPercent: 5,
        declaredTaxAmount: 5,
        shipToCountry: "AE",
        ...overrides,
      },
    ],
  };
}

describe("determineVat rule gates", () => {
  it("S positive", () => {
    const res = determineVat({ model: modelWithLine({ declaredTaxCategoryCode: "S", declaredPercent: 5, taxableAmount: 100, declaredTaxAmount: 5 }) });
    expect(res.lineResults[0].expected_treatment).toBe("STANDARD_5");
    expect(res.lineResults[0].issues.length).toBe(0);
  });

  it("S negative", () => {
    const res = determineVat({ model: modelWithLine({ declaredTaxCategoryCode: "S", declaredPercent: 4, taxableAmount: 100, declaredTaxAmount: 4 }) });
    expect(res.issues.some((i) => i.code === "S_PERCENT_NOT_5")).toBe(true);
  });

  it("Z positive", () => {
    const res = determineVat({ model: modelWithLine({ declaredTaxCategoryCode: "Z", declaredPercent: 0, declaredTaxAmount: 0, shipToCountry: "SA" }) });
    expect(res.lineResults[0].issues.length).toBe(0);
  });

  it("Z negative", () => {
    const res = determineVat({ model: modelWithLine({ declaredTaxCategoryCode: "Z", declaredPercent: 0, declaredTaxAmount: 0, shipToCountry: "AE" }) });
    expect(res.issues.some((i) => i.code === "Z_SHIP_TO_AE_CONTRADICTION")).toBe(true);
  });

  it("E positive", () => {
    const res = determineVat({ model: modelWithLine({ declaredTaxCategoryCode: "E", declaredPercent: 0, declaredTaxAmount: 0, exemptionCode: "EX-1" }) });
    expect(res.lineResults[0].issues.length).toBe(0);
  });

  it("E negative", () => {
    const res = determineVat({ model: modelWithLine({ declaredTaxCategoryCode: "E", declaredPercent: 0, declaredTaxAmount: 0, exemptionCode: undefined }) });
    expect(res.issues.some((i) => i.code === "E_EXEMPTION_CODE_MISSING")).toBe(true);
  });

  it("RCM positive", () => {
    const res = determineVat({
      model: modelWithLine(
        { declaredTaxCategoryCode: "AE", declaredPercent: 5, declaredTaxAmount: 5 },
        { supplierCountry: "US", buyerTRN: "456" }
      ),
    });
    expect(res.lineResults[0].expected_treatment).toBe("REVERSE_CHARGE");
    expect(res.lineResults[0].issues.length).toBe(0);
  });

  it("RCM negative", () => {
    const res = determineVat({
      model: modelWithLine(
        { declaredTaxCategoryCode: "AE", declaredPercent: 5, declaredTaxAmount: 5 },
        { supplierCountry: "AE", buyerTRN: undefined }
      ),
    });
    expect(res.issues.some((i) => i.code === "RCM_SUPPLIER_AE_CONTRADICTION")).toBe(true);
    expect(res.issues.some((i) => i.code === "RCM_BUYER_TRN_MISSING")).toBe(true);
  });

  it("O positive", () => {
    const res = determineVat({ model: modelWithLine({ declaredTaxCategoryCode: "O", declaredPercent: 0, declaredTaxAmount: 0, shipToCountry: "SA" }) });
    expect(res.lineResults[0].issues.length).toBe(0);
  });

  it("O negative warns", () => {
    const res = determineVat({
      model: modelWithLine(
        { declaredTaxCategoryCode: "O", declaredPercent: 0, declaredTaxAmount: 0, shipToCountry: "AE" },
        { supplierCountry: "AE", buyerCountry: "AE" }
      ),
    });
    expect(res.issues.some((i) => i.code === "O_OUTSIDE_INDICATOR_MISSING")).toBe(true);
  });
});
