import { parseCsvRows } from "@/src/features/vat-determination/csv-schema";
import type { TaxFactModel, TaxLineFact } from "@/src/features/vat-determination/types";

function toNumber(value: string | undefined, fallback = 0): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeDocumentType(value: string | undefined): "invoice" | "credit-note" {
  const normalized = (value ?? "invoice").toLowerCase();
  return normalized === "creditnote" || normalized === "credit-note" ? "credit-note" : "invoice";
}

export function parseScenarioCsv(sourceFile: string, csvText: string): TaxFactModel[] {
  const parsed = parseCsvRows(csvText);
  if (parsed.rows.length === 0) return [];

  const byDoc = new Map<string, TaxFactModel>();

  parsed.rows.forEach((row, index) => {
    const documentId = row.document_id || `CSV-${index + 1}`;
    const documentType = normalizeDocumentType(row.document_type);

    let doc = byDoc.get(documentId);
    if (!doc) {
      const scenario = (row.scenario_tag || row.supply_type_hint || "CSV_INGEST").toLowerCase();
      doc = {
        sourceFile,
        documentId,
        documentType,
        supplierCountry: row.supplier_country || undefined,
        supplierTRN: row.supplier_trn || undefined,
        buyerCountry: row.buyer_country || undefined,
        buyerTRN: row.buyer_trn || undefined,
        shipToCountry: row.ship_to_country || undefined,
        deliveryLocation: row.delivery_location || undefined,
        invoiceDate: row.invoice_date || "2026-01-01",
        dueDate: row.due_date || "2026-01-31",
        paymentTerms: row.payment_terms || undefined,
        supplyTypeHints: [scenario],
        lines: [],
      };
      byDoc.set(documentId, doc);
    }

    const line: TaxLineFact = {
      lineId: row.line_id || `${documentId}-${doc.lines.length + 1}`,
      description: row.line_description || row.description || "CSV line",
      declaredCategoryCode: (row.tax_category_code || row.declared_tax_category_code || "").toUpperCase(),
      declaredExemptionCode: row.tax_exemption_code || undefined,
      taxPercent: toNumber(row.tax_percent),
      taxableAmount: toNumber(row.taxable_amount),
      taxAmount: toNumber(row.tax_amount),
    };

    doc.lines.push(line);
  });

  return Array.from(byDoc.values()).filter((doc) => doc.lines.length > 0);
}
