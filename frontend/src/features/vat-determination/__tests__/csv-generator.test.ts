import { describe, expect, it } from "vitest";
import { generateScenarioRows, toCsv } from "@/src/features/vat-determination";

describe("sample csv generator", () => {
  it("is deterministic with the same seed", () => {
    const first = generateScenarioRows(20, 99);
    const second = generateScenarioRows(20, 99);
    expect(first).toEqual(second);
  });

  it("produces csv with required headers", () => {
    const rows = generateScenarioRows(5, 42);
    const csv = toCsv(rows);
    const header = csv.split("\n")[0];
    expect(header).toContain("document_id");
    expect(header).toContain("expected_outcome");
    expect(header).toContain("notes");
  });
});
