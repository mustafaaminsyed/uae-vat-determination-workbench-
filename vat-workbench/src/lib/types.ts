export type DocumentType = "invoice" | "creditnote";
export type Severity = "critical" | "major" | "minor";
export type Confidence = "High" | "Medium" | "Low";

export type VatTreatment = "STANDARD_5" | "ZERO_RATED" | "EXEMPT" | "OUT_OF_SCOPE" | "REVERSE_CHARGE" | "UNKNOWN";

export interface TaxFactLine {
  lineId: string;
  description: string;
  taxCategoryCode: string;
  exemptionCode?: string;
  taxPercent?: number;
  taxableAmount?: number;
  taxAmount?: number;
}

export interface TaxFactModel {
  sourceFile: string;
  documentType: DocumentType;
  documentId: string;
  issueDate?: string;
  dueDate?: string;
  supplierCountry?: string;
  supplierTrn?: string;
  buyerCountry?: string;
  buyerTrn?: string;
  shipToCountry?: string;
  paymentTerms?: string;
  lines: TaxFactLine[];
}

export interface Issue {
  severity: Severity;
  code: string;
  message: string;
  lineRef?: string;
  suggestedFix: string;
}

export interface ExplanationTrace {
  ruleId: string;
  lineRef?: string;
  facts: string[];
  outcome: string;
}

export interface LineDeterminationResult {
  lineId: string;
  description: string;
  declaredCategory: string;
  expectedCategory: VatTreatment;
  vatRate: number;
  reverseCharge: boolean;
  issues: Issue[];
}

export interface HeaderResult {
  scope: "Domestic UAE" | "Cross-border" | "Undetermined";
  treatment: VatTreatment;
  reverseCharge: boolean;
  timeOfSupplyCandidate?: string;
}

export interface ScoreBreakdown {
  overall: number;
  classificationCorrectness: number;
  dataCompleteness: number;
  arithmeticConsistency: number;
  schematronCompliance: number;
  confidence: Confidence;
}

export interface DocumentDeterminationResult {
  documentId: string;
  sourceFile: string;
  header: HeaderResult;
  lineResults: LineDeterminationResult[];
  issues: Issue[];
  score: ScoreBreakdown;
  explanationTrace: ExplanationTrace[];
  schematron: {
    executed: boolean;
    note: string;
  };
}

export interface ParseError {
  sourceFile: string;
  error: string;
}

export interface VatApiResponse {
  parsed: TaxFactModel[];
  results: DocumentDeterminationResult[];
  errors: ParseError[];
}

export interface CsvScenarioRow {
  document_id: string;
  document_type: DocumentType;
  supplier_country: string;
  supplier_trn: string;
  buyer_country: string;
  buyer_trn: string;
  ship_to_country: string;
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
