import type { CsvScenarioRow } from "@/src/features/vat-determination/types";

function mulberry32(seed: number) {
  return function rng() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, values: T[]): T {
  return values[Math.floor(rng() * values.length)]!;
}

function taxAmount(taxable: number, percent: number): number {
  return Math.round(taxable * (percent / 100) * 100) / 100;
}

function row(partial: Partial<CsvScenarioRow>): CsvScenarioRow {
  return {
    document_id: partial.document_id ?? "DOC-1",
    document_type: partial.document_type ?? "invoice",
    invoice_date: partial.invoice_date ?? "2026-01-05",
    due_date: partial.due_date ?? "2026-02-05",
    supplier_country: partial.supplier_country ?? "AE",
    supplier_trn: partial.supplier_trn ?? "100000000000003",
    buyer_country: partial.buyer_country ?? "AE",
    buyer_trn: partial.buyer_trn ?? "200000000000003",
    ship_to_country: partial.ship_to_country ?? "AE",
    delivery_location: partial.delivery_location ?? "Dubai",
    payment_terms: partial.payment_terms ?? "Net 30",
    supply_type_hint: partial.supply_type_hint ?? partial.supply_type ?? "goods",
    line_id: partial.line_id ?? "1",
    line_description: partial.line_description ?? "Sample supply line",
    currency_code: partial.currency_code ?? "AED",
    supply_type: partial.supply_type ?? "goods",
    tax_category_code: partial.tax_category_code ?? "S",
    tax_exemption_code: partial.tax_exemption_code ?? "",
    taxable_amount: partial.taxable_amount ?? 1000,
    tax_percent: partial.tax_percent ?? 5,
    tax_amount: partial.tax_amount ?? 50,
    scenario_tag: partial.scenario_tag ?? "STANDARD_DOMESTIC_GOODS_POS",
    expected_treatment: partial.expected_treatment ?? "STANDARD_5",
    expected_rate: partial.expected_rate ?? 5,
    expected_rcm: partial.expected_rcm ?? false,
    expected_outcome: partial.expected_outcome ?? "PASS",
    notes: partial.notes ?? "",
  };
}

function scenarioSet(i: number, rng: () => number): CsvScenarioRow[] {
  const taxable = Math.round((800 + rng() * 2200) * 100) / 100;
  return [
    row({
      document_id: `STD-POS-${i}`,
      scenario_tag: "STANDARD_DOMESTIC_GOODS_POS",
      tax_category_code: "S",
      tax_percent: 5,
      taxable_amount: taxable,
      tax_amount: taxAmount(taxable, 5),
      expected_treatment: "STANDARD_5",
      expected_rate: 5,
      expected_outcome: "PASS",
      notes: "Domestic standard-rated invoice should pass.",
    }),
    row({
      document_id: `STD-NEG-${i}`,
      scenario_tag: "STANDARD_DOMESTIC_GOODS_NEG",
      tax_category_code: "S",
      tax_percent: pick(rng, [3, 4, 7]),
      taxable_amount: taxable,
      tax_amount: taxAmount(taxable, 4),
      expected_treatment: "STANDARD_5",
      expected_rate: 5,
      expected_outcome: "FAIL",
      notes: "Should fail due to wrong percent or arithmetic mismatch.",
    }),
    row({
      document_id: `ZER-POS-${i}`,
      scenario_tag: "ZERO_RATED_EXPORT_POS",
      tax_category_code: "Z",
      tax_percent: 0,
      tax_amount: 0,
      ship_to_country: pick(rng, ["SA", "OM", "IN"]),
      expected_treatment: "ZERO_0",
      expected_rate: 0,
      expected_outcome: "PASS",
      notes: "Export destination outside AE.",
    }),
    row({
      document_id: `ZER-NEG-${i}`,
      scenario_tag: "ZERO_RATED_EXPORT_NEG",
      tax_category_code: "Z",
      tax_percent: 0,
      tax_amount: pick(rng, [2, 8, 15]),
      ship_to_country: "AE",
      expected_treatment: "ZERO_0",
      expected_rate: 0,
      expected_outcome: "FAIL",
      notes: "Should fail/warn due to AE ship-to or non-zero tax.",
    }),
    row({
      document_id: `EXM-POS-${i}`,
      scenario_tag: "EXEMPT_SUPPLY_POS",
      tax_category_code: "E",
      tax_percent: 0,
      tax_amount: 0,
      tax_exemption_code: "VATEX-AE-134",
      expected_treatment: "EXEMPT",
      expected_rate: 0,
      expected_outcome: "PASS",
      notes: "Exempt line with exemption code.",
    }),
    row({
      document_id: `EXM-NEG-${i}`,
      scenario_tag: "EXEMPT_SUPPLY_NEG",
      tax_category_code: "E",
      tax_percent: 5,
      tax_amount: taxAmount(taxable, 5),
      tax_exemption_code: "",
      expected_treatment: "EXEMPT",
      expected_rate: 0,
      expected_outcome: "FAIL",
      notes: "Should fail for missing exemption code/non-zero percent.",
    }),
    row({
      document_id: `RCM-POS-${i}`,
      scenario_tag: "REVERSE_CHARGE_SERVICES_POS",
      supply_type: "services",
      supply_type_hint: "services",
      supplier_country: pick(rng, ["US", "GB", "SG"]),
      buyer_country: "AE",
      tax_category_code: "AE",
      tax_percent: 5,
      taxable_amount: taxable,
      tax_amount: taxAmount(taxable, 5),
      expected_treatment: "REVERSE_CHARGE",
      expected_rate: 5,
      expected_rcm: true,
      expected_outcome: "PASS",
      notes: "RCM should pass with non-AE supplier and buyer TRN.",
    }),
    row({
      document_id: `RCM-NEG-${i}`,
      scenario_tag: "REVERSE_CHARGE_SERVICES_NEG",
      supply_type: "services",
      supply_type_hint: "services",
      supplier_country: "AE",
      buyer_trn: "",
      tax_category_code: "AE",
      tax_percent: 5,
      taxable_amount: taxable,
      tax_amount: taxAmount(taxable, 5),
      expected_treatment: "REVERSE_CHARGE",
      expected_rate: 5,
      expected_rcm: true,
      expected_outcome: "FAIL",
      notes: "Should fail due to AE supplier or missing buyer TRN.",
    }),
    row({
      document_id: `OOS-POS-${i}`,
      scenario_tag: "OUT_OF_SCOPE_POS",
      tax_category_code: "O",
      tax_percent: 0,
      tax_amount: 0,
      ship_to_country: pick(rng, ["SA", "US", "IN"]),
      expected_treatment: "OUT_OF_SCOPE",
      expected_rate: 0,
      expected_outcome: "PASS",
      notes: "Outside-UAE indicator present.",
    }),
    row({
      document_id: `OOS-NEG-${i}`,
      scenario_tag: "OUT_OF_SCOPE_NEG",
      tax_category_code: "O",
      tax_percent: 0,
      tax_amount: 0,
      supplier_country: "AE",
      buyer_country: "AE",
      ship_to_country: "AE",
      expected_treatment: "OUT_OF_SCOPE",
      expected_rate: 0,
      expected_outcome: "WARN",
      notes: "Should warn/fail due to missing outside-UAE indicator.",
    }),
  ];
}

export function generateScenarioRows(rowCount: number, seed = 42): CsvScenarioRow[] {
  const rng = mulberry32(seed);
  const out: CsvScenarioRow[] = [];
  let i = 1;
  while (out.length < rowCount) {
    const batch = scenarioSet(i, rng);
    for (const candidate of batch) {
      if (out.length < rowCount) out.push(candidate);
    }
    i += 1;
  }
  return out;
}

function esc(value: string | number | boolean): string {
  const raw = String(value ?? "");
  if (raw.includes(",") || raw.includes('"') || raw.includes("\n")) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function toCsv(rows: CsvScenarioRow[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]) as Array<keyof CsvScenarioRow>;
  const lines = [headers.join(",")];
  rows.forEach((entry) => {
    lines.push(headers.map((header) => esc(entry[header])).join(","));
  });
  return lines.join("\n");
}
