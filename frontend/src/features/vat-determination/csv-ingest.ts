import type { TaxFactModel } from "@/src/features/vat-determination/types";

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (ch === "," && !quoted) {
      out.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out.map((v) => v.trim());
}

function toNumber(value: string | undefined, fallback = 0): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parseScenarioCsv(sourceFile: string, csvText: string): TaxFactModel[] {
  const lines = csvText.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (name: string) => headers.indexOf(name);

  const out: TaxFactModel[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const values = splitCsvLine(lines[i]);
    const documentId = values[idx("document_id")] || `CSV-${i}`;
    const declaredCategory = values[idx("tax_category_code")] || "";
    const taxPercent = toNumber(values[idx("tax_percent")]);
    const taxableAmount = toNumber(values[idx("taxable_amount")]);
    const taxAmount = toNumber(values[idx("tax_amount")]);
    const exemption = values[idx("tax_exemption_code")] || undefined;
    const scenario = values[idx("scenario_tag")] || "CSV_SCENARIO";

    out.push({
      sourceFile,
      documentId,
      documentType: (values[idx("document_type")] as "invoice" | "creditnote") === "creditnote" ? "credit-note" : "invoice",
      supplierCountry: values[idx("supplier_country")] || undefined,
      supplierTRN: values[idx("supplier_trn")] || undefined,
      buyerCountry: values[idx("buyer_country")] || undefined,
      buyerTRN: values[idx("buyer_trn")] || undefined,
      shipToCountry: values[idx("ship_to_country")] || undefined,
      invoiceDate: "2026-01-01",
      dueDate: "2026-01-31",
      supplyTypeHints: [scenario.toLowerCase()],
      lines: [
        {
          lineId: `${documentId}-1`,
          description: scenario.replaceAll("_", " "),
          declaredCategoryCode: declaredCategory.toUpperCase(),
          declaredExemptionCode: exemption,
          taxPercent,
          taxableAmount,
          taxAmount,
        },
      ],
    });
  }
  return out;
}
