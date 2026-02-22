import fs from "node:fs";
import path from "node:path";
import type { TaxFactModel, TaxFactLine } from "@/src/features/vat/parser/types";
import type {
  DeterminationInput,
  DeterminationIssue,
  DeterminationResult,
  ExplanationTraceStep,
  ExpectedTreatment,
  HeaderDeterminationResult,
  LineDeterminationResult,
  ScoreBreakdown,
  SupportabilityConfidence,
} from "@/src/features/vat/engine/types";

const DEFAULT_TOLERANCE = 0.01;
const UAE = "AE";
let cachedRcmCodes: Set<string> | null = null;

function readRcmCodes(): Set<string> {
  if (cachedRcmCodes) return cachedRcmCodes;
  const fallback = new Set(["AE"]);
  try {
    const p = path.resolve(process.cwd(), "..", "resources", "pint-ae", "trn-invoice", "codelist", "Aligned-TaxCategoryCodes.gc");
    const xml = fs.readFileSync(p, "utf8");
    const rows = [...xml.matchAll(/<gc:Row>([\s\S]*?)<\/gc:Row>/g)];
    const codes = new Set<string>();
    for (const row of rows) {
      const chunk = row[1];
      const id = chunk.match(/ColumnRef="id">[\s\S]*?<gc:SimpleValue>([^<]+)<\/gc:SimpleValue>/)?.[1]?.trim().toUpperCase();
      const name = chunk.match(/ColumnRef="name">[\s\S]*?<gc:SimpleValue>([^<]+)<\/gc:SimpleValue>/)?.[1]?.trim().toLowerCase();
      if (id && name?.includes("reverse charge")) {
        codes.add(id);
      }
    }
    cachedRcmCodes = codes.size ? codes : fallback;
    return cachedRcmCodes;
  } catch {
    cachedRcmCodes = fallback;
    return fallback;
  }
}

function approx(a: number | undefined, b: number, tolerance: number): boolean {
  if (a === undefined) return false;
  return Math.abs(a - b) <= tolerance;
}

function confidenceFrom(issues: DeterminationIssue[], missingFacts: string[]): SupportabilityConfidence {
  if (issues.some((i) => i.severity === "critical")) return "Low";
  if (issues.some((i) => i.severity === "major") || missingFacts.length > 0) return "Medium";
  return "High";
}

function mapExpectedTreatment(code: string | undefined, rcmCodes: Set<string>): ExpectedTreatment {
  const category = (code ?? "").toUpperCase();
  if (category === "S") return "STANDARD_5";
  if (category === "Z") return "ZERO_0";
  if (category === "E") return "EXEMPT";
  if (rcmCodes.has(category)) return "REVERSE_CHARGE";
  if (category === "O") return "OUT_OF_SCOPE";
  return "UNKNOWN";
}

function determineLine(
  line: TaxFactLine,
  model: TaxFactModel,
  tolerance: number,
  rcmCodes: Set<string>
): LineDeterminationResult {
  const issues: DeterminationIssue[] = [];
  const trace: ExplanationTraceStep[] = [];
  const missingFacts: string[] = [];
  const category = (line.declaredTaxCategoryCode ?? "").toUpperCase();
  const expected = mapExpectedTreatment(category, rcmCodes);
  let expectedPercent: number | undefined;

  const addIssue = (code: string, severity: DeterminationIssue["severity"], message: string) => {
    issues.push({ code, severity, message, lineId: line.lineId });
  };
  const addTrace = (ruleId: string, fired: boolean, factsUsed: string[], missing: string[]) => {
    trace.push({ ruleId, fired, factsUsed, missingFacts: missing });
    missing.forEach((m) => {
      if (!missingFacts.includes(m)) missingFacts.push(m);
    });
  };

  if (expected === "STANDARD_5") {
    expectedPercent = 5;
    const expectedTax = line.taxableAmount !== undefined ? line.taxableAmount * 0.05 : undefined;
    const localMissing: string[] = [];
    if (line.declaredPercent === undefined) localMissing.push("declaredPercent");
    if (line.taxableAmount === undefined) localMissing.push("taxableAmount");
    if (line.declaredTaxAmount === undefined) localMissing.push("declaredTaxAmount");
    if (!approx(line.declaredPercent, 5, tolerance)) addIssue("S_PERCENT_NOT_5", "critical", "Declared percent must be 5 for category S.");
    if (expectedTax !== undefined && line.declaredTaxAmount !== undefined && !approx(line.declaredTaxAmount, expectedTax, tolerance)) {
      addIssue("S_TAX_MISMATCH", "critical", "Declared tax amount must equal taxable_amount x 0.05.");
    }
    addTrace("VAT.S.RATE_AND_ARITHMETIC", true, [`category=${category}`, `declaredPercent=${line.declaredPercent ?? "n/a"}`], localMissing);
  } else if (expected === "ZERO_0") {
    expectedPercent = 0;
    const localMissing: string[] = [];
    if (line.declaredPercent === undefined) localMissing.push("declaredPercent");
    if (line.shipToCountry === undefined) localMissing.push("shipToCountry");
    if (!approx(line.declaredPercent, 0, tolerance)) addIssue("Z_PERCENT_NOT_0", "major", "Declared percent should be 0 for category Z.");
    if (!line.shipToCountry) {
      addIssue("Z_EVIDENCE_MISSING", "major", "Zero-rated line needs ship-to evidence.");
    } else if (line.shipToCountry.toUpperCase() === UAE) {
      addIssue("Z_SHIP_TO_AE_CONTRADICTION", "major", "Zero-rated line contradicts AE ship-to country.");
    }
    addTrace("VAT.Z.EXPORT_EVIDENCE", true, [`category=${category}`, `shipToCountry=${line.shipToCountry ?? "n/a"}`], localMissing);
  } else if (expected === "EXEMPT") {
    expectedPercent = 0;
    const localMissing: string[] = [];
    if (line.declaredPercent === undefined) localMissing.push("declaredPercent");
    if (!line.exemptionCode) localMissing.push("exemptionCode");
    if (!approx(line.declaredPercent, 0, tolerance)) addIssue("E_PERCENT_NOT_0", "major", "Declared percent should be 0 for category E.");
    if (!line.exemptionCode) addIssue("E_EXEMPTION_CODE_MISSING", "major", "Exemption code is required for category E.");
    addTrace("VAT.E.EXEMPT_REQUIREMENTS", true, [`category=${category}`, `exemptionCode=${line.exemptionCode ?? "n/a"}`], localMissing);
  } else if (expected === "REVERSE_CHARGE") {
    const localMissing: string[] = [];
    const supplierCountry = model.header.supplierCountry?.toUpperCase();
    const buyerTRN = model.header.buyerTRN;
    if (!supplierCountry) localMissing.push("header.supplierCountry");
    if (!buyerTRN) localMissing.push("header.buyerTRN");
    if (supplierCountry === UAE) addIssue("RCM_SUPPLIER_AE_CONTRADICTION", "critical", "RCM category requires non-AE supplier country.");
    if (!buyerTRN) addIssue("RCM_BUYER_TRN_MISSING", "critical", "RCM category requires buyer TRN.");
    addTrace(
      "VAT.RCM.CROSS_BORDER_CHECK",
      true,
      [`category=${category}`, `supplierCountry=${supplierCountry ?? "n/a"}`, `buyerTRN=${buyerTRN ? "present" : "missing"}`],
      localMissing
    );
  } else if (expected === "OUT_OF_SCOPE") {
    expectedPercent = 0;
    const localMissing: string[] = [];
    if (line.declaredPercent === undefined) localMissing.push("declaredPercent");
    if (!approx(line.declaredPercent, 0, tolerance)) addIssue("O_PERCENT_NOT_0", "minor", "Category O should have 0 percent.");
    const outsideIndicator =
      (line.shipToCountry && line.shipToCountry.toUpperCase() !== UAE) ||
      (model.header.supplierCountry && model.header.supplierCountry.toUpperCase() !== UAE) ||
      (model.header.buyerCountry && model.header.buyerCountry.toUpperCase() !== UAE);
    if (!outsideIndicator) {
      addIssue("O_OUTSIDE_INDICATOR_MISSING", "minor", "Out-of-scope line needs outside-scope indicator.");
    }
    addTrace("VAT.O.OUTSIDE_SCOPE_INDICATOR", true, [`category=${category}`, `shipToCountry=${line.shipToCountry ?? "n/a"}`], localMissing);
  } else {
    addIssue("UNKNOWN_DECLARED_CATEGORY", "minor", "Declared category is not in supported deterministic gates.");
    addTrace("VAT.UNKNOWN.CATEGORY", true, [`category=${category || "n/a"}`], ["declaredTaxCategoryCode"]);
  }

  return {
    lineId: line.lineId,
    declared_treatment: category || "UNKNOWN",
    expected_treatment: expected,
    declared_percent: line.declaredPercent,
    expected_percent: expectedPercent,
    supportability_confidence: confidenceFrom(issues, missingFacts),
    issues,
    explanation_trace: trace,
  };
}

function scoreFromIssues(issues: DeterminationIssue[]): ScoreBreakdown {
  const critical = issues.filter((i) => i.severity === "critical").length;
  const major = issues.filter((i) => i.severity === "major").length;
  const minor = issues.filter((i) => i.severity === "minor").length;
  let total = 100 - critical * 25 - major * 10 - minor * 3;
  total = Math.max(0, Math.min(100, total));
  return { total, penalties: { critical, major, minor } };
}

function buildHeaderResult(lineResults: LineDeterminationResult[]): HeaderDeterminationResult {
  if (!lineResults.length) {
    return {
      declared_treatment: "UNKNOWN",
      expected_treatment: "UNKNOWN",
      supportability_confidence: "Low",
    };
  }
  const declaredSet = Array.from(new Set(lineResults.map((l) => l.declared_treatment)));
  const expectedSet = Array.from(new Set(lineResults.map((l) => l.expected_treatment)));
  const confidence: SupportabilityConfidence =
    lineResults.some((line) => line.supportability_confidence === "Low")
      ? "Low"
      : lineResults.some((line) => line.supportability_confidence === "Medium")
        ? "Medium"
        : "High";

  return {
    declared_treatment: declaredSet.length === 1 ? declaredSet[0] : "MIXED",
    expected_treatment: expectedSet.length === 1 ? expectedSet[0] : "MIXED",
    supportability_confidence: confidence,
  };
}

export function determineVat(input: DeterminationInput): DeterminationResult {
  const tolerance = input.options?.tolerance ?? DEFAULT_TOLERANCE;
  const rcmCodes = readRcmCodes();
  const lineResults = input.model.lines.map((line) => determineLine(line, input.model, tolerance, rcmCodes));
  const issues = lineResults.flatMap((line) => line.issues);
  return {
    headerResult: buildHeaderResult(lineResults),
    lineResults,
    issues,
    scoreBreakdown: scoreFromIssues(issues),
  };
}
