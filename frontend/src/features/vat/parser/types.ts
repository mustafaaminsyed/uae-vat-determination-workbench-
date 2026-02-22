export type CanonicalDocumentType = "invoice" | "credit-note";

export interface TaxFactHeader {
  supplierCountry?: string;
  supplierTRN?: string;
  buyerCountry?: string;
  buyerTRN?: string;
  documentType: CanonicalDocumentType;
  invoiceDate?: string;
}

export interface TaxFactLine {
  lineId: string;
  description: string;
  taxableAmount?: number;
  declaredTaxCategoryCode?: string;
  declaredPercent?: number;
  declaredTaxAmount?: number;
  exemptionCode?: string;
  shipToCountry?: string;
}

export interface TaxFactModel {
  header: TaxFactHeader;
  lines: TaxFactLine[];
}

export interface ParseError {
  code: string;
  message: string;
  path?: string;
  severity: "error" | "warning";
}

export interface ParseDocumentResult {
  model?: TaxFactModel;
  errors: ParseError[];
}
