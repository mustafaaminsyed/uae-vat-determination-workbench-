import path from "node:path";
import { parseTaxFacts } from "@/src/features/vat-determination/parser";
import { runSchematronValidations } from "@/src/features/vat-determination/schematron";
import type {
  DeterminationPipeline,
  DeterminationResult,
  ExplanationTraceItem,
  HeaderResult,
  Issue,
  LineDetermination,
  ScenarioClassificationResult,
  ScoreBreakdown,
  SufficiencyCheckResult,
  TaxFactModel,
  VatTreatment,
} from "@/src/features/vat-determination/types";

const ROUNDING_TOLERANCE = 0.02;
const UAE_CODE = "AE";

export interface DeterminationDefaults {
  defaultSupplierCountry?: string;
  defaultTaxPoint?: string;
  allowDegradedMode?: boolean;
  tolerance?: number;
}

function approxEqual(a: number, b: number, tolerance = ROUNDING_TOLERANCE): boolean {
  return Math.abs(a - b) <= tolerance;
}

function expectedFromCategory(code: string): VatTreatment {
  switch (code) {
    case "S":
      return "STANDARD_5";
    case "Z":
      return "ZERO_0";
    case "E":
      return "EXEMPT";
    case "O":
      return "OUT_OF_SCOPE";
    case "AE":
      return "REVERSE_CHARGE";
    default:
      return "UNKNOWN";
  }
}

function buildHeader(facts: TaxFactModel, lines: LineDetermination[]): HeaderResult {
  const scope =
    facts.shipToCountry && facts.shipToCountry !== UAE_CODE
      ? "OUTSIDE_UAE"
      : facts.shipToCountry === UAE_CODE || facts.buyerCountry === UAE_CODE
        ? "IN_UAE"
        : "AMBIGUOUS";
  return {
    scope,
    treatment: lines[0]?.expectedCategory ?? "UNKNOWN",
    reverseCharge: lines.some((line) => line.reverseCharge),
    timeOfSupplyCandidate: facts.invoiceDate ?? facts.dueDate,
  };
}

function pushIssue(list: Issue[], trace: ExplanationTraceItem[], issue: Issue, reason: string) {
  list.push(issue);
  trace.push({
    ruleId: issue.ruleId,
    fired: true,
    reason,
    lineId: issue.lineId,
    status: "fail",
    fixAction: "Review and correct the relevant VAT field values.",
  });
}

function validateLine(
  facts: TaxFactModel,
  line: TaxFactModel["lines"][number],
  tolerance: number
): { determination: LineDetermination; issues: Issue[]; trace: ExplanationTraceItem[] } {
  const issues: Issue[] = [];
  const trace: ExplanationTraceItem[] = [];
  const expectedCategory = expectedFromCategory(line.declaredCategoryCode);
  const reverseCharge = line.declaredCategoryCode === "AE";

  if (line.declaredCategoryCode === "S") {
    if (!approxEqual(line.taxPercent, 5, 0.01)) {
      pushIssue(
        issues,
        trace,
        {
          id: `line-${line.lineId}-s-percent`,
          severity: "critical",
          ruleId: "vat.s.percent",
          lineId: line.lineId,
          message: "Standard-rated line must declare 5% VAT.",
          source: "engine",
        },
        "Declared category S but tax percent is not 5."
      );
    } else {
      trace.push({
        ruleId: "vat.s.percent",
        fired: true,
        reason: "Declared category S with 5% VAT.",
        lineId: line.lineId,
        status: "pass",
      });
    }
    if (line.taxAmount > 0) {
      const expectedTax = line.taxableAmount * 0.05;
      if (!approxEqual(line.taxAmount, expectedTax, tolerance)) {
        pushIssue(
          issues,
          trace,
          {
            id: `line-${line.lineId}-s-arithmetic`,
            severity: "critical",
            ruleId: "vat.s.arithmetic",
            lineId: line.lineId,
            message: "Tax amount inconsistent with taxable amount x 5%.",
            source: "engine",
          },
          "Arithmetic check failed for standard-rated line."
        );
      }
    } else {
      pushIssue(
        issues,
        trace,
        {
          id: `line-${line.lineId}-s-arithmetic-missing`,
          severity: "minor",
          ruleId: "vat.s.arithmetic.missing",
          lineId: line.lineId,
          message: "Line-level tax amount missing; arithmetic check downgraded.",
          source: "engine",
        },
        "No line-level tax amount available for strict arithmetic validation."
      );
    }
    const freeZoneHint = (facts.supplyTypeHints ?? []).some(
      (hint) => hint.includes("free trade zone") || hint.includes("free zone") || hint.includes("ftz")
    );
    if (freeZoneHint) {
      pushIssue(
        issues,
        trace,
        {
          id: `line-${line.lineId}-freezone-ambiguity`,
          severity: "minor",
          ruleId: "vat.freezone.needs-evidence",
          lineId: line.lineId,
          message: "Free trade zone context detected; confirm place-of-supply evidence.",
          source: "engine",
        },
        "Free zone context detected; strong place-of-supply evidence required."
      );
    }
  }

  if (line.declaredCategoryCode === "Z") {
    if (!approxEqual(line.taxPercent, 0, 0.01)) {
      pushIssue(
        issues,
        trace,
        {
          id: `line-${line.lineId}-z-percent`,
          severity: "major",
          ruleId: "vat.z.percent",
          lineId: line.lineId,
          message: "Zero-rated line should declare 0% VAT.",
          source: "engine",
        },
        "Declared category Z but tax percent is non-zero."
      );
    }
    const hasExportEvidence = facts.shipToCountry !== UAE_CODE || (facts.deliveryLocation ?? "").toLowerCase().includes("export");
    if (!hasExportEvidence) {
      pushIssue(
        issues,
        trace,
        {
          id: `line-${line.lineId}-z-evidence`,
          severity: "major",
          ruleId: "vat.z.evidence",
          lineId: line.lineId,
          message: "Zero-rated supply requires non-UAE/export indicator.",
          source: "engine",
        },
        "Zero-rated line missing export evidence."
      );
    }
  }

  if (line.declaredCategoryCode === "E") {
    if (!approxEqual(line.taxPercent, 0, 0.01)) {
      pushIssue(
        issues,
        trace,
        {
          id: `line-${line.lineId}-e-percent`,
          severity: "major",
          ruleId: "vat.e.percent",
          lineId: line.lineId,
          message: "Exempt line should declare 0% VAT.",
          source: "engine",
        },
        "Exempt line has non-zero tax percent."
      );
    }
    if (!line.declaredExemptionCode) {
      pushIssue(
        issues,
        trace,
        {
          id: `line-${line.lineId}-e-exemption-code`,
          severity: "major",
          ruleId: "vat.e.exemption-code",
          lineId: line.lineId,
          message: "Exempt line requires exemption code.",
          source: "engine",
        },
        "Exempt line missing exemption reason code."
      );
    }
  }

  if (line.declaredCategoryCode === "AE") {
    if (facts.supplierCountry === UAE_CODE) {
      pushIssue(
        issues,
        trace,
        {
          id: `line-${line.lineId}-rcm-supplier-country`,
          severity: "critical",
          ruleId: "vat.rcm.supplier-country",
          lineId: line.lineId,
          message: "Reverse charge expected non-UAE supplier.",
          source: "engine",
        },
        "RCM declared but supplier country indicates UAE."
      );
    }
    if (!facts.buyerTRN) {
      pushIssue(
        issues,
        trace,
        {
          id: `line-${line.lineId}-rcm-buyer-trn`,
          severity: "critical",
          ruleId: "vat.rcm.buyer-trn",
          lineId: line.lineId,
          message: "Reverse charge requires buyer TRN.",
          source: "engine",
        },
        "RCM declared without buyer TRN."
      );
    }
    trace.push({
      ruleId: "vat.rcm.self-accounted",
      fired: true,
      reason: "Reverse charge line assessed as self-accounted 5%.",
      lineId: line.lineId,
      status: "pass",
    });
  }

  if (line.declaredCategoryCode === "O") {
    if (!approxEqual(line.taxPercent, 0, 0.01)) {
      pushIssue(
        issues,
        trace,
        {
          id: `line-${line.lineId}-o-percent`,
          severity: "major",
          ruleId: "vat.o.percent",
          lineId: line.lineId,
          message: "Out-of-scope line should declare 0% VAT.",
          source: "engine",
        },
        "Out-of-scope line has non-zero tax percent."
      );
    }
    const outsideIndicators =
      (facts.shipToCountry && facts.shipToCountry !== UAE_CODE) ||
      ((facts.supplierCountry ?? UAE_CODE) !== UAE_CODE && (facts.buyerCountry ?? UAE_CODE) !== UAE_CODE);
    if (!outsideIndicators) {
      pushIssue(
        issues,
        trace,
        {
          id: `line-${line.lineId}-o-evidence`,
          severity: "major",
          ruleId: "vat.o.evidence",
          lineId: line.lineId,
          message: "Out-of-scope needs outside-UAE indicator.",
          source: "engine",
        },
        "Out-of-scope line missing outside-UAE evidence."
      );
    }
  }

  return {
    determination: {
      lineId: line.lineId,
      description: line.description,
      declaredCategory: line.declaredCategoryCode,
      expectedCategory,
      vatRate: line.taxPercent,
      reverseCharge,
      issues,
    },
    issues,
    trace,
  };
}

function scoreIssues(issues: Issue[]): ScoreBreakdown {
  let total = 100;
  const critical = issues.filter((item) => item.severity === "critical").length;
  const major = issues.filter((item) => item.severity === "major").length;
  const minor = issues.filter((item) => item.severity === "minor").length;
  total -= critical * 25;
  total -= major * 10;
  total -= minor * 3;
  total = Math.max(0, Math.min(100, total));

  const classificationCorrectness = Math.max(0, 100 - critical * 20 - major * 5);
  const dataCompleteness = Math.max(
    0,
    100 - issues.filter((item) => item.ruleId.includes("required") || item.ruleId.includes("code") || item.ruleId.includes("evidence")).length * 10
  );
  const arithmeticConsistency = Math.max(
    0,
    100 - issues.filter((item) => item.ruleId.includes("arith") || item.ruleId.includes("percent")).length * 10
  );
  const schematronCompliance = Math.max(0, 100 - issues.filter((item) => item.source === "schematron").length * 6);
  const confidence = total >= 85 ? "High" : total >= 60 ? "Medium" : "Low";
  return {
    total,
    classificationCorrectness,
    dataCompleteness,
    arithmeticConsistency,
    schematronCompliance,
    confidence,
    penalties: { critical, major, minor },
  };
}

function inferResourceRoot(): string {
  return path.resolve(process.cwd(), "..", "resources", "pint-ae");
}

function applyDefaults(facts: TaxFactModel, defaults?: DeterminationDefaults): TaxFactModel {
  if (!defaults) return facts;
  return {
    ...facts,
    supplierCountry: facts.supplierCountry ?? defaults.defaultSupplierCountry,
    invoiceDate: facts.invoiceDate ?? defaults.defaultTaxPoint,
  };
}

export function evaluateSufficiency(facts: TaxFactModel): SufficiencyCheckResult {
  const missingFields: string[] = [];
  if (!facts.documentId) missingFields.push("documentId");
  if (!facts.supplierCountry) missingFields.push("supplierCountry");
  if (!facts.buyerCountry) missingFields.push("buyerCountry");
  if (!facts.invoiceDate) missingFields.push("invoiceDate");
  if (!facts.lines.length) missingFields.push("lines");
  if (!facts.lines.every((line) => !!line.declaredCategoryCode)) {
    missingFields.push("line.declaredCategoryCode");
  }

  if (!facts.lines.length || missingFields.includes("line.declaredCategoryCode")) {
    return { status: "BLOCKED", missingFields };
  }
  if (missingFields.length) {
    return { status: "DEGRADED", missingFields };
  }
  return { status: "OK", missingFields };
}

export function classifyScenario(facts: TaxFactModel): ScenarioClassificationResult {
  const category = facts.lines[0]?.declaredCategoryCode ?? "UNKNOWN";
  const drivers = [
    `category:${category}`,
    `supplier:${facts.supplierCountry ?? "missing"}`,
    `buyer:${facts.buyerCountry ?? "missing"}`,
    `shipTo:${facts.shipToCountry ?? "missing"}`,
  ];

  let scenario = "UNKNOWN_SCENARIO";
  let confidence = 55;
  if (category === "S" && facts.supplierCountry === "AE" && facts.buyerCountry === "AE") {
    scenario = "STANDARD_DOMESTIC_GOODS";
    confidence = 92;
  } else if (category === "Z") {
    scenario = "ZERO_RATED_EXPORT";
    confidence = facts.shipToCountry && facts.shipToCountry !== "AE" ? 90 : 66;
  } else if (category === "E") {
    scenario = "EXEMPT_SUPPLY";
    confidence = facts.lines[0]?.declaredExemptionCode ? 88 : 62;
  } else if (category === "AE") {
    scenario = "REVERSE_CHARGE_SERVICES";
    confidence = facts.supplierCountry !== "AE" && !!facts.buyerTRN ? 86 : 58;
  } else if (category === "O") {
    scenario = "OUT_OF_SCOPE";
    confidence = facts.shipToCountry && facts.shipToCountry !== "AE" ? 82 : 60;
  }
  return { scenario, confidence, drivers };
}

export async function runVatDetermination(
  xmlText: string,
  useSchematron: boolean,
  defaults?: DeterminationDefaults
): Promise<DeterminationResult> {
  const parsed = parseTaxFacts(xmlText);
  if (!parsed.facts) {
    return {
      header: { scope: "AMBIGUOUS", treatment: "UNKNOWN", reverseCharge: false },
      lines: [],
      score: scoreIssues(parsed.issues),
      issues: parsed.issues,
      trace: parsed.issues.map((issue) => ({
        ruleId: issue.ruleId,
        fired: true,
        reason: issue.message,
        status: "fail",
        fixAction: "Provide a valid PINT-AE UBL XML document.",
      })),
      facts: {
        documentType: "invoice",
        lines: [],
      },
      pipeline: {
        normalizedDocument: { documentType: "invoice", lines: [] },
        sufficiency: { status: "BLOCKED", missingFields: ["xml"] },
        classification: { scenario: "UNKNOWN_SCENARIO", confidence: 0, drivers: ["xml:parse_failed"] },
        determination: { lineResultsCount: 0, issueCount: parsed.issues.length },
      },
    };
  }

  const facts = applyDefaults(parsed.facts, defaults);
  return runVatDeterminationFromFacts(facts, useSchematron, defaults, xmlText, parsed.issues);
}

export async function runVatDeterminationFromFacts(
  factsInput: TaxFactModel,
  useSchematron: boolean,
  defaults?: DeterminationDefaults,
  sourceXml?: string,
  parserIssues: Issue[] = []
): Promise<DeterminationResult> {
  const facts = applyDefaults(factsInput, defaults);
  const tolerance = defaults?.tolerance ?? ROUNDING_TOLERANCE;
  const sufficiency = evaluateSufficiency(facts);
  const classification = classifyScenario(facts);

  const lineValidation = facts.lines.map((line) => validateLine(facts, line, tolerance));
  const lineResults = lineValidation.map((result) => result.determination);
  const trace: ExplanationTraceItem[] = lineValidation.flatMap((result) => result.trace);
  let issues: Issue[] = [...parserIssues, ...lineValidation.flatMap((result) => result.issues)];

  if (useSchematron && sourceXml) {
    const schematronIssues = await runSchematronValidations(sourceXml, facts.documentType, inferResourceRoot());
    issues = issues.concat(schematronIssues);
    trace.push(
      ...schematronIssues.map((issue) => ({
        ruleId: issue.ruleId,
        fired: true,
        reason: issue.message,
        lineId: issue.lineId,
        status: "fail" as const,
        fixAction: "Fix schema-rule violation and rerun.",
      }))
    );
  }

  trace.unshift(
    {
      ruleId: "pipeline.parse-normalize",
      fired: true,
      reason: "Document parsed and normalized into canonical model.",
      status: "pass",
    },
    {
      ruleId: "pipeline.sufficiency",
      fired: true,
      reason:
        sufficiency.status === "OK"
          ? "Sufficiency check passed."
          : `Sufficiency ${sufficiency.status.toLowerCase()} with missing: ${sufficiency.missingFields.join(", ")}`,
      status: sufficiency.status === "OK" ? "pass" : "fail",
      fixAction: sufficiency.status === "OK" ? undefined : "Populate missing fields or enable degraded mode.",
    },
    {
      ruleId: "pipeline.classification",
      fired: true,
      reason: `Scenario classified as ${classification.scenario} (confidence ${classification.confidence}%).`,
      status: classification.confidence >= 70 ? "pass" : "fail",
      fixAction: classification.confidence >= 70 ? undefined : "Provide stronger scenario evidence fields.",
    }
  );

  const pipeline: DeterminationPipeline = {
    normalizedDocument: facts,
    sufficiency,
    classification,
    determination: {
      lineResultsCount: lineResults.length,
      issueCount: issues.length,
    },
  };

  return {
    header: buildHeader(facts, lineResults),
    lines: lineResults,
    score: scoreIssues(issues),
    issues,
    trace,
    facts,
    pipeline,
  };
}
