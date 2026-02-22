export type DocumentType = "invoice" | "credit-note";
export type VatTreatment = "STANDARD_5" | "ZERO_0" | "EXEMPT" | "OUT_OF_SCOPE" | "REVERSE_CHARGE" | "UNKNOWN";
export type Severity = "critical" | "major" | "minor";
export type ConfidenceLabel = "High" | "Medium" | "Low";

export interface TaxLineFact {
  lineId: string;
  description: string;
  declaredCategoryCode: string;
  declaredExemptionCode?: string;
  taxPercent: number;
  taxableAmount: number;
  taxAmount: number;
}

export interface TaxFactModel {
  sourceFile?: string;
  documentId?: string;
  documentType: DocumentType;
  supplierCountry?: string;
  supplierTRN?: string;
  buyerCountry?: string;
  buyerTRN?: string;
  invoiceDate?: string;
  dueDate?: string;
  paymentTerms?: string;
  supplyTypeHints?: string[];
  shipToCountry?: string;
  deliveryLocation?: string;
  headerTaxCategoryCode?: string;
  headerExemptionCode?: string;
  headerTaxPercent?: number;
  headerTaxableAmount?: number;
  headerTaxAmount?: number;
  lines: TaxLineFact[];
}

export interface Issue {
  id: string;
  severity: Severity;
  ruleId: string;
  message: string;
  lineId?: string;
  source: "engine" | "schematron" | "parser";
}

export interface LineDetermination {
  lineId: string;
  description: string;
  declaredCategory: string;
  expectedCategory: VatTreatment;
  vatRate: number;
  reverseCharge: boolean;
  issues: Issue[];
}

export interface ScoreBreakdown {
  total: number;
  classificationCorrectness: number;
  dataCompleteness: number;
  arithmeticConsistency: number;
  schematronCompliance: number;
  confidence: ConfidenceLabel;
  penalties: {
    critical: number;
    major: number;
    minor: number;
  };
}

export interface HeaderResult {
  scope: "IN_UAE" | "OUTSIDE_UAE" | "AMBIGUOUS";
  treatment: VatTreatment;
  reverseCharge: boolean;
  timeOfSupplyCandidate?: string;
}

export interface ExplanationTraceItem {
  ruleId: string;
  fired: boolean;
  reason: string;
  lineId?: string;
  status?: "pass" | "fail";
  fixAction?: string;
}

export interface DeterminationResult {
  header: HeaderResult;
  lines: LineDetermination[];
  score: ScoreBreakdown;
  issues: Issue[];
  trace: ExplanationTraceItem[];
  facts: TaxFactModel;
  pipeline?: DeterminationPipeline;
}

export interface ParsePreviewError {
  sourceFile: string;
  error: string;
}

export interface VatWorkbenchResult extends DeterminationResult {
  sourceFile: string;
  documentId: string;
}

export interface VatWorkbenchResponse {
  parsed: TaxFactModel[];
  results: VatWorkbenchResult[];
  errors: ParsePreviewError[];
}

export type SufficiencyStatus = "OK" | "DEGRADED" | "BLOCKED";

export interface SufficiencyCheckResult {
  status: SufficiencyStatus;
  missingFields: string[];
}

export interface ScenarioClassificationResult {
  scenario: string;
  confidence: number;
  drivers: string[];
}

export interface DeterminationPipeline {
  normalizedDocument: TaxFactModel;
  sufficiency: SufficiencyCheckResult;
  classification: ScenarioClassificationResult;
  determination: {
    lineResultsCount: number;
    issueCount: number;
  };
}

export interface UiLineResult {
  lineId: string;
  description: string;
  declaredVatRate: number;
  expectedVatRate: number;
  issues: Issue[];
  confidence: ConfidenceLabel;
  declaredCategory: string;
  expectedCategory: VatTreatment;
}

export interface UiWorkbenchResult {
  sourceFile: string;
  documentId: string;
  status: SufficiencyStatus;
  scenario: string;
  confidence: ConfidenceLabel;
  topIssue: string;
  lineResults: UiLineResult[];
  header: HeaderResult;
  trace: ExplanationTraceItem[];
  raw: VatWorkbenchResult;
}

export interface CsvScenarioRow {
  document_id: string;
  document_type: "invoice" | "creditnote";
  invoice_date: string;
  due_date: string;
  supplier_country: string;
  supplier_trn: string;
  buyer_country: string;
  buyer_trn: string;
  ship_to_country: string;
  delivery_location: string;
  payment_terms: string;
  supply_type_hint: "goods" | "services";
  line_id: string;
  line_description: string;
  currency_code: string;
  supply_type: "goods" | "services";
  tax_category_code: string;
  tax_exemption_code: string;
  taxable_amount: number;
  tax_percent: number;
  tax_amount: number;
  scenario_tag: string;
  expected_treatment: VatTreatment;
  expected_rate: number;
  expected_rcm: boolean;
  expected_outcome: "PASS" | "WARN" | "FAIL";
  notes: string;
}
