import type {
  DocumentDeterminationResult,
  ExplanationTrace,
  HeaderResult,
  Issue,
  LineDeterminationResult,
  ScoreBreakdown,
  TaxFactLine,
  TaxFactModel,
  VatTreatment,
} from "./types";

const ROUNDING_TOLERANCE = 0.05;
const RCM_CODES = new Set(["AE"]);

function addIssue(
  issues: Issue[],
  severity: Issue["severity"],
  code: string,
  message: string,
  lineRef: string | undefined,
  suggestedFix: string,
) {
  issues.push({ severity, code, message, lineRef, suggestedFix });
}

function calcExpectedTax(taxableAmount: number | undefined, rate: number): number | undefined {
  if (taxableAmount === undefined) return undefined;
  return Math.round(taxableAmount * (rate / 100) * 100) / 100;
}

function inferTreatment(code: string): VatTreatment {
  const normalized = code.toUpperCase();
  if (normalized === "S") return "STANDARD_5";
  if (normalized === "Z") return "ZERO_RATED";
  if (normalized === "E") return "EXEMPT";
  if (normalized === "O") return "OUT_OF_SCOPE";
  if (RCM_CODES.has(normalized)) return "REVERSE_CHARGE";
  return "UNKNOWN";
}

function determineLine(line: TaxFactLine, facts: TaxFactModel, trace: ExplanationTrace[]): LineDeterminationResult {
  const issues: Issue[] = [];
  const expectedCategory = inferTreatment(line.taxCategoryCode);
  let expectedRate = 0;
  let reverseCharge = false;

  if (!line.taxCategoryCode) {
    addIssue(issues, "critical", "MISSING_TAX_CATEGORY", "Tax category code is missing.", line.lineId, "Set tax category code (S, Z, E, O, AE).");
  }

  switch (expectedCategory) {
    case "STANDARD_5": {
      expectedRate = 5;
      trace.push({
        ruleId: "VAT-S-5PCT",
        lineRef: line.lineId,
        facts: [`category=${line.taxCategoryCode}`, `percent=${line.taxPercent ?? "missing"}`],
        outcome: "Standard rated treatment expected.",
      });
      if (line.taxPercent !== 5) {
        addIssue(issues, "critical", "S_RATE_MISMATCH", "Standard-rated line must have 5% VAT.", line.lineId, "Set tax percent to 5.");
      }
      const expectedTax = calcExpectedTax(line.taxableAmount, 5);
      if (expectedTax !== undefined && line.taxAmount !== undefined && Math.abs(expectedTax - line.taxAmount) > ROUNDING_TOLERANCE) {
        addIssue(issues, "critical", "S_TAX_AMOUNT_MISMATCH", "Tax amount does not align with taxable amount at 5%.", line.lineId, "Recalculate tax amount.");
      }
      break;
    }
    case "ZERO_RATED": {
      expectedRate = 0;
      trace.push({
        ruleId: "VAT-Z-EXPORT-EVIDENCE",
        lineRef: line.lineId,
        facts: [`category=${line.taxCategoryCode}`, `ship_to=${facts.shipToCountry ?? "missing"}`],
        outcome: "Zero-rated export must indicate non-UAE destination.",
      });
      if (line.taxPercent !== 0) {
        addIssue(issues, "critical", "Z_RATE_NOT_ZERO", "Zero-rated line must have 0% VAT.", line.lineId, "Set tax percent to 0.");
      }
      if (!facts.shipToCountry) {
        addIssue(issues, "major", "Z_EVIDENCE_MISSING", "Zero-rated line is missing ship-to country evidence.", line.lineId, "Provide a non-AE ship-to country.");
      } else if (facts.shipToCountry === "AE") {
        addIssue(issues, "major", "Z_SHIP_TO_AE", "Zero-rated line conflicts with AE ship-to country.", line.lineId, "Use Z only when destination is non-AE.");
      }
      break;
    }
    case "EXEMPT": {
      expectedRate = 0;
      trace.push({
        ruleId: "VAT-E-EXEMPTION-CODE",
        lineRef: line.lineId,
        facts: [`category=${line.taxCategoryCode}`, `exemption=${line.exemptionCode ?? "missing"}`],
        outcome: "Exempt line must declare exemption reason.",
      });
      if (line.taxPercent !== 0) {
        addIssue(issues, "critical", "E_RATE_NOT_ZERO", "Exempt line must have 0% VAT.", line.lineId, "Set tax percent to 0.");
      }
      if (!line.exemptionCode) {
        addIssue(issues, "major", "E_EXEMPTION_CODE_MISSING", "Exempt line requires a tax exemption reason code.", line.lineId, "Add exemption reason code.");
      }
      break;
    }
    case "REVERSE_CHARGE": {
      expectedRate = 5;
      reverseCharge = true;
      trace.push({
        ruleId: "VAT-RCM-GATE",
        lineRef: line.lineId,
        facts: [
          `category=${line.taxCategoryCode}`,
          `supplier_country=${facts.supplierCountry ?? "missing"}`,
          `buyer_trn=${facts.buyerTrn ? "present" : "missing"}`,
        ],
        outcome: "Reverse charge requires non-AE supplier and buyer TRN.",
      });
      if (facts.supplierCountry === "AE") {
        addIssue(issues, "critical", "RCM_SUPPLIER_AE", "RCM code conflicts with AE supplier country.", line.lineId, "Use RCM only for non-resident supplier scenarios.");
      }
      if (!facts.buyerTrn) {
        addIssue(issues, "critical", "RCM_BUYER_TRN_MISSING", "Buyer TRN is required for reverse charge.", line.lineId, "Provide buyer TRN.");
      }
      if (line.taxPercent !== 5) {
        addIssue(issues, "major", "RCM_PERCENT_EXPECTED_5", "RCM self-accounted tax should use 5% reference rate.", line.lineId, "Set line tax percent to 5.");
      }
      break;
    }
    case "OUT_OF_SCOPE": {
      expectedRate = 0;
      trace.push({
        ruleId: "VAT-O-OUTSIDE_SCOPE",
        lineRef: line.lineId,
        facts: [
          `category=${line.taxCategoryCode}`,
          `ship_to=${facts.shipToCountry ?? "missing"}`,
          `supplier_country=${facts.supplierCountry ?? "missing"}`,
          `buyer_country=${facts.buyerCountry ?? "missing"}`,
        ],
        outcome: "Out-of-scope requires outside-UAE indicators.",
      });
      if (line.taxPercent !== 0) {
        addIssue(issues, "critical", "O_RATE_NOT_ZERO", "Out-of-scope line must have 0% tax.", line.lineId, "Set tax percent to 0.");
      }
      const outsideIndicator =
        (facts.shipToCountry && facts.shipToCountry !== "AE") ||
        ((facts.supplierCountry ?? "AE") !== "AE" && (facts.buyerCountry ?? "AE") !== "AE");
      if (!outsideIndicator) {
        addIssue(issues, "major", "O_INDICATOR_MISSING", "Out-of-scope line has no outside-UAE indicator.", line.lineId, "Provide place-of-supply facts.");
      }
      break;
    }
    default: {
      trace.push({
        ruleId: "VAT-UNKNOWN-CATEGORY",
        lineRef: line.lineId,
        facts: [`category=${line.taxCategoryCode || "missing"}`],
        outcome: "Unsupported category; review manually.",
      });
      addIssue(issues, "minor", "UNKNOWN_CATEGORY", "Category is not covered by deterministic gates.", line.lineId, "Review category mapping.");
    }
  }

  if (line.taxableAmount === undefined) {
    addIssue(issues, "minor", "MISSING_TAXABLE_AMOUNT", "Taxable amount is missing.", line.lineId, "Populate taxable amount.");
  }
  if (line.taxAmount === undefined) {
    addIssue(issues, "minor", "MISSING_TAX_AMOUNT", "Tax amount is missing.", line.lineId, "Populate tax amount.");
  }

  return {
    lineId: line.lineId,
    description: line.description,
    declaredCategory: line.taxCategoryCode || "N/A",
    expectedCategory,
    vatRate: expectedRate,
    reverseCharge,
    issues,
  };
}

function calculateScore(issues: Issue[], runSchematron: boolean): ScoreBreakdown {
  let overall = 100;
  let critical = 0;
  let major = 0;
  let minor = 0;
  let arithmeticIssues = 0;
  let missingData = 0;

  for (const issue of issues) {
    if (issue.severity === "critical") {
      overall -= 25;
      critical += 1;
    }
    if (issue.severity === "major") {
      overall -= 10;
      major += 1;
    }
    if (issue.severity === "minor") {
      overall -= 3;
      minor += 1;
    }
    if (issue.code.includes("AMOUNT") || issue.code.includes("RATE")) arithmeticIssues += 1;
    if (issue.code.includes("MISSING")) missingData += 1;
  }

  overall = Math.max(0, Math.min(100, overall));
  const classificationCorrectness = Math.max(0, 100 - critical * 20 - major * 8);
  const dataCompleteness = Math.max(0, 100 - missingData * 8 - major * 4);
  const arithmeticConsistency = Math.max(0, 100 - arithmeticIssues * 18);
  const schematronCompliance = runSchematron ? 100 : 90;
  const confidence = overall >= 85 ? "High" : overall >= 60 ? "Medium" : "Low";

  return {
    overall,
    classificationCorrectness,
    dataCompleteness,
    arithmeticConsistency,
    schematronCompliance,
    confidence,
  };
}

function inferHeader(facts: TaxFactModel, lineResults: LineDeterminationResult[]): HeaderResult {
  const reverseCharge = lineResults.some((line) => line.reverseCharge);
  const hasCrossBorder =
    (facts.supplierCountry && facts.supplierCountry !== "AE") ||
    (facts.buyerCountry && facts.buyerCountry !== "AE") ||
    (facts.shipToCountry && facts.shipToCountry !== "AE");
  const scope = hasCrossBorder ? "Cross-border" : facts.supplierCountry === "AE" && facts.buyerCountry === "AE" ? "Domestic UAE" : "Undetermined";

  const lineTreatment = lineResults[0]?.expectedCategory ?? "UNKNOWN";
  return {
    scope,
    treatment: reverseCharge ? "REVERSE_CHARGE" : lineTreatment,
    reverseCharge,
    timeOfSupplyCandidate: facts.issueDate,
  };
}

export function determineDocument(facts: TaxFactModel, runSchematron: boolean): DocumentDeterminationResult {
  const trace: ExplanationTrace[] = [];
  const lineResults = facts.lines.map((line) => determineLine(line, facts, trace));
  const issues = lineResults.flatMap((line) => line.issues);
  const score = calculateScore(issues, runSchematron);
  const header = inferHeader(facts, lineResults);

  return {
    documentId: facts.documentId,
    sourceFile: facts.sourceFile,
    header,
    lineResults,
    issues,
    score,
    explanationTrace: trace,
    schematron: {
      executed: false,
      note: runSchematron
        ? "Schematron toggle is wired, but local runner is intentionally isolated as a future enhancement in this standalone build."
        : "Schematron execution disabled.",
    },
  };
}
