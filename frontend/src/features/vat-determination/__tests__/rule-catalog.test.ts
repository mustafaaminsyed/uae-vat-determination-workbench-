import { describe, expect, it } from "vitest";
import { loadValidationCatalog } from "@/src/features/vat-determination/rule-catalog";

describe("validation catalog", () => {
  it("loads rule catalog from pipeline, rules pack and schematron sources", async () => {
    const catalog = await loadValidationCatalog();
    expect(catalog.counts.pipeline).toBeGreaterThan(0);
    expect(catalog.counts.total).toBeGreaterThanOrEqual(catalog.counts.pipeline);
    expect(catalog.allRules.some((rule) => rule.source === "rules-pack")).toBe(true);
  });
});
