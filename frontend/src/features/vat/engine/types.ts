import type { TaxFactModel } from "@/src/features/vat/parser/types";

export type Severity = "critical" | "major" | "minor";
export type SupportabilityConfidence = "High" | "Medium" | "Low";
export type ExpectedTreatment =
  | "STANDARD_5"
  | "ZERO_0"
  | "EXEMPT"
  | "REVERSE_CHARGE"
  | "OUT_OF_SCOPE"
  | "UNKNOWN";

export interface DeterminationIssue {
  code: string;
  severity: Severity;
  message: string;
  lineId?: string;
}

export interface ExplanationTraceStep {
  ruleId: string;
  fired: boolean;
  factsUsed: string[];
  missingFacts: string[];
}

export interface LineDeterminationResult {
  lineId: string;
  declared_treatment: string;
  expected_treatment: ExpectedTreatment;
  declared_percent?: number;
  expected_percent?: number;
  supportability_confidence: SupportabilityConfidence;
  issues: DeterminationIssue[];
  explanation_trace: ExplanationTraceStep[];
}

export interface HeaderDeterminationResult {
  declared_treatment: string;
  expected_treatment: ExpectedTreatment | "MIXED";
  supportability_confidence: SupportabilityConfidence;
}

export interface ScoreBreakdown {
  total: number;
  penalties: {
    critical: number;
    major: number;
    minor: number;
  };
}

export interface DeterminationResult {
  headerResult: HeaderDeterminationResult;
  lineResults: LineDeterminationResult[];
  issues: DeterminationIssue[];
  scoreBreakdown: ScoreBreakdown;
}

export interface DetermineVatOptions {
  tolerance?: number;
}

export interface DeterminationInput {
  model: TaxFactModel;
  options?: DetermineVatOptions;
}
