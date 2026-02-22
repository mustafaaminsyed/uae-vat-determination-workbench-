import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runVatDetermination } from "@/src/features/vat-determination";

async function readExample(fileName: string) {
  const p = path.resolve(
    process.cwd(),
    "..",
    "resources",
    "pint-ae",
    "trn-invoice",
    "example",
    fileName
  );
  return fs.readFile(p, "utf8");
}

describe("UAE VAT determination engine", () => {
  it("Standard tax invoice.xml should pass with S and 5%", async () => {
    const xml = await readExample("Standard tax invoice.xml");
    const result = await runVatDetermination(xml, false);
    expect(result.lines.length).toBeGreaterThan(0);
    expect(result.lines[0].declaredCategory).toBe("S");
    expect(result.lines[0].expectedCategory).toBe("STANDARD_5");
    expect(result.lines[0].vatRate).toBe(5);
    expect(result.score.total).toBeGreaterThanOrEqual(80);
  });

  it("Zero rated supplies.xml should pass with Z and 0%", async () => {
    const xml = await readExample("Zero rated supplies.xml");
    const result = await runVatDetermination(xml, false);
    expect(result.lines[0].declaredCategory).toBe("Z");
    expect(result.lines[0].expectedCategory).toBe("ZERO_0");
    expect(result.lines[0].vatRate).toBe(0);
  });

  it("Supply under Reverse charge mechanism.xml should pass with RCM checks", async () => {
    const xml = await readExample("Supply under Reverse charge mechanism.xml");
    const result = await runVatDetermination(xml, false);
    expect(result.lines[0].declaredCategory).toBe("AE");
    expect(result.lines[0].expectedCategory).toBe("REVERSE_CHARGE");
    expect(result.header.reverseCharge).toBe(true);
  });

  it("Supply involving free trade zone.xml should raise ambiguity warning if evidence unclear", async () => {
    const xml = await readExample("Supply involving free trade zone.xml");
    const result = await runVatDetermination(xml, false);
    const warnings = result.issues.filter((i) => i.ruleId === "vat.freezone.needs-evidence");
    expect(warnings.length).toBeGreaterThanOrEqual(1);
  });
});
