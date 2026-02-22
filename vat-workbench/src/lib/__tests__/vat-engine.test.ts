import { describe, expect, it } from "vitest";
import { determineDocument } from "../vat-engine";
import type { TaxFactModel } from "../types";

function baseFacts(): TaxFactModel {
  return {
    sourceFile: "fixture.xml",
    documentType: "invoice",
    documentId: "INV-1",
    issueDate: "2026-01-01",
    supplierCountry: "AE",
    supplierTrn: "111111111111111",
    buyerCountry: "AE",
    buyerTrn: "222222222222222",
    shipToCountry: "AE",
    lines: [],
  };
}

describe("vat engine gates", () => {
  it("S positive passes", () => {
    const facts = baseFacts();
    facts.lines = [{ lineId: "1", description: "Goods", taxCategoryCode: "S", taxPercent: 5, taxableAmount: 100, taxAmount: 5 }];
    const result = determineDocument(facts, false);
    expect(result.issues.length).toBe(0);
    expect(result.score.overall).toBe(100);
  });

  it("S negative fails for rate mismatch", () => {
    const facts = baseFacts();
    facts.lines = [{ lineId: "1", description: "Goods", taxCategoryCode: "S", taxPercent: 4, taxableAmount: 100, taxAmount: 4 }];
    const result = determineDocument(facts, false);
    expect(result.issues.some((issue) => issue.code === "S_RATE_MISMATCH")).toBe(true);
  });

  it("Z positive passes with non-AE ship-to", () => {
    const facts = baseFacts();
    facts.shipToCountry = "SA";
    facts.lines = [{ lineId: "1", description: "Export", taxCategoryCode: "Z", taxPercent: 0, taxableAmount: 100, taxAmount: 0 }];
    const result = determineDocument(facts, false);
    expect(result.issues.length).toBe(0);
  });

  it("Z negative flags AE ship-to", () => {
    const facts = baseFacts();
    facts.lines = [{ lineId: "1", description: "Export", taxCategoryCode: "Z", taxPercent: 0, taxableAmount: 100, taxAmount: 0 }];
    const result = determineDocument(facts, false);
    expect(result.issues.some((issue) => issue.code === "Z_SHIP_TO_AE")).toBe(true);
  });

  it("E positive passes with exemption code", () => {
    const facts = baseFacts();
    facts.lines = [{ lineId: "1", description: "Exempt", taxCategoryCode: "E", exemptionCode: "VATEX-1", taxPercent: 0, taxableAmount: 100, taxAmount: 0 }];
    const result = determineDocument(facts, false);
    expect(result.issues.length).toBe(0);
  });

  it("E negative fails missing exemption code", () => {
    const facts = baseFacts();
    facts.lines = [{ lineId: "1", description: "Exempt", taxCategoryCode: "E", taxPercent: 0, taxableAmount: 100, taxAmount: 0 }];
    const result = determineDocument(facts, false);
    expect(result.issues.some((issue) => issue.code === "E_EXEMPTION_CODE_MISSING")).toBe(true);
  });

  it("RCM positive passes for non-AE supplier and buyer TRN", () => {
    const facts = baseFacts();
    facts.supplierCountry = "US";
    facts.lines = [{ lineId: "1", description: "Service", taxCategoryCode: "AE", taxPercent: 5, taxableAmount: 100, taxAmount: 5 }];
    const result = determineDocument(facts, false);
    expect(result.issues.length).toBe(0);
    expect(result.header.reverseCharge).toBe(true);
  });

  it("RCM negative fails for AE supplier and missing buyer TRN", () => {
    const facts = baseFacts();
    facts.buyerTrn = undefined;
    facts.lines = [{ lineId: "1", description: "Service", taxCategoryCode: "AE", taxPercent: 5, taxableAmount: 100, taxAmount: 5 }];
    const result = determineDocument(facts, false);
    expect(result.issues.some((issue) => issue.code === "RCM_SUPPLIER_AE")).toBe(true);
    expect(result.issues.some((issue) => issue.code === "RCM_BUYER_TRN_MISSING")).toBe(true);
  });

  it("O positive passes when outside indicator exists", () => {
    const facts = baseFacts();
    facts.shipToCountry = "IN";
    facts.lines = [{ lineId: "1", description: "OOS", taxCategoryCode: "O", taxPercent: 0, taxableAmount: 100, taxAmount: 0 }];
    const result = determineDocument(facts, false);
    expect(result.issues.length).toBe(0);
  });

  it("O negative warns when all parties are AE", () => {
    const facts = baseFacts();
    facts.shipToCountry = "AE";
    facts.lines = [{ lineId: "1", description: "OOS", taxCategoryCode: "O", taxPercent: 0, taxableAmount: 100, taxAmount: 0 }];
    const result = determineDocument(facts, false);
    expect(result.issues.some((issue) => issue.code === "O_INDICATOR_MISSING")).toBe(true);
  });
});
