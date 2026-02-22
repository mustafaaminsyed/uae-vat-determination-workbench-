import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parsePintAeXml } from "../xml-parser";

function loadFixture(relativePath: string): string {
  const fullPath = path.resolve(__dirname, "../../../../", relativePath);
  return fs.readFileSync(fullPath, "utf-8");
}

describe("xml parser", () => {
  it("parses standard tax invoice example", () => {
    const xml = loadFixture("resources/pint-ae/trn-invoice/example/Standard tax invoice.xml");
    const result = parsePintAeXml("standard.xml", xml);
    expect(result.documentType).toBe("invoice");
    expect(result.documentId).toBeTruthy();
    expect(result.lines.length).toBeGreaterThan(0);
  });

  it("parses zero rated example", () => {
    const xml = loadFixture("resources/pint-ae/trn-invoice/example/Zero rated supplies.xml");
    const result = parsePintAeXml("zero.xml", xml);
    expect(result.documentType).toBe("invoice");
    expect(result.lines.length).toBeGreaterThan(0);
    expect(result.shipToCountry).toBeDefined();
  });
});
