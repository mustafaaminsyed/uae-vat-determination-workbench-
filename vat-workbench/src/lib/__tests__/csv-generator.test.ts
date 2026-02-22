import { describe, expect, it } from "vitest";
import { generateScenarioRows, toCsv } from "../csv-generator";

describe("csv generator", () => {
  it("is deterministic with fixed seed", () => {
    const a = generateScenarioRows(20, 77);
    const b = generateScenarioRows(20, 77);
    expect(a).toEqual(b);
  });

  it("returns all required columns in CSV", () => {
    const rows = generateScenarioRows(5, 12);
    const csv = toCsv(rows);
    expect(csv.split("\n")[0]).toContain("document_id");
    expect(csv.split("\n")[0]).toContain("expected_outcome");
    expect(csv.split("\n")).toHaveLength(6);
  });
});
