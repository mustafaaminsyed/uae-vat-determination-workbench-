import type { CsvScenarioRow, VatTreatment } from "./types";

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

function toTaxAmount(taxable: number, percent: number): number {
  return Math.round(taxable * (percent / 100) * 100) / 100;
}

function buildRow(partial: Partial<CsvScenarioRow>): CsvScenarioRow {
  return {
    document_id: partial.document_id ?? "DOC-UNKNOWN",
    document_type: partial.document_type ?? "invoice",
    supplier_country: partial.supplier_country ?? "AE",
    supplier_trn: partial.supplier_trn ?? "100000000000003",
    buyer_country: partial.buyer_country ?? "AE",
    buyer_trn: partial.buyer_trn ?? "200000000000003",
    ship_to_country: partial.ship_to_country ?? "AE",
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

function scenarioPair(baseId: number, rng: () => number): CsvScenarioRow[] {
  const taxable = Math.round((900 + rng() * 2100) * 100) / 100;
  const servicesTaxable = Math.round((400 + rng() * 1200) * 100) / 100;
  const mismatchPercent = pick(rng, [3, 4, 7]);

  const rows: CsvScenarioRow[] = [];

  rows.push(
    buildRow({
      document_id: `STD-POS-${baseId}`,
      scenario_tag: "STANDARD_DOMESTIC_GOODS_POS",
      tax_category_code: "S",
      tax_percent: 5,
      taxable_amount: taxable,
      tax_amount: toTaxAmount(taxable, 5),
      expected_treatment: "STANDARD_5",
      expected_rate: 5,
      expected_outcome: "PASS",
      notes: "Expected clean domestic 5% pass.",
    }),
  );
  rows.push(
    buildRow({
      document_id: `STD-NEG-${baseId}`,
      scenario_tag: "STANDARD_DOMESTIC_GOODS_NEG",
      tax_category_code: "S",
      tax_percent: mismatchPercent,
      taxable_amount: taxable,
      tax_amount: toTaxAmount(taxable, mismatchPercent),
      expected_treatment: "STANDARD_5",
      expected_rate: 5,
      expected_outcome: "FAIL",
      notes: "Should fail due to non-5% standard VAT.",
    }),
  );

  rows.push(
    buildRow({
      document_id: `ZER-POS-${baseId}`,
      scenario_tag: "ZERO_RATED_EXPORT_POS",
      tax_category_code: "Z",
      tax_percent: 0,
      tax_amount: 0,
      ship_to_country: pick(rng, ["SA", "OM", "IN"]),
      expected_treatment: "ZERO_RATED",
      expected_rate: 0,
      expected_outcome: "PASS",
      notes: "Export destination outside AE.",
    }),
  );
  rows.push(
    buildRow({
      document_id: `ZER-NEG-${baseId}`,
      scenario_tag: "ZERO_RATED_EXPORT_NEG",
      tax_category_code: "Z",
      tax_percent: 0,
      ship_to_country: "AE",
      tax_amount: pick(rng, [1, 12, 30]),
      expected_treatment: "ZERO_RATED",
      expected_rate: 0,
      expected_outcome: "FAIL",
      notes: "Should fail/warn due to AE ship-to or non-zero tax.",
    }),
  );

  rows.push(
    buildRow({
      document_id: `EXM-POS-${baseId}`,
      scenario_tag: "EXEMPT_SUPPLY_POS",
      tax_category_code: "E",
      tax_percent: 0,
      tax_amount: 0,
      tax_exemption_code: "VATEX-AE-134",
      expected_treatment: "EXEMPT",
      expected_rate: 0,
      expected_outcome: "PASS",
      notes: "Exempt line with exemption reason code.",
    }),
  );
  rows.push(
    buildRow({
      document_id: `EXM-NEG-${baseId}`,
      scenario_tag: "EXEMPT_SUPPLY_NEG",
      tax_category_code: "E",
      tax_percent: 5,
      tax_amount: toTaxAmount(taxable, 5),
      tax_exemption_code: "",
      expected_treatment: "EXEMPT",
      expected_rate: 0,
      expected_outcome: "FAIL",
      notes: "Should fail for missing exemption code and non-zero rate.",
    }),
  );

  rows.push(
    buildRow({
      document_id: `RCM-POS-${baseId}`,
      scenario_tag: "REVERSE_CHARGE_SERVICES_POS",
      supply_type: "services",
      supplier_country: pick(rng, ["US", "GB", "SG"]),
      buyer_country: "AE",
      tax_category_code: "AE",
      tax_percent: 5,
      taxable_amount: servicesTaxable,
      tax_amount: toTaxAmount(servicesTaxable, 5),
      expected_treatment: "REVERSE_CHARGE",
      expected_rate: 5,
      expected_rcm: true,
      expected_outcome: "PASS",
      notes: "RCM with non-AE supplier and buyer TRN present.",
    }),
  );
  rows.push(
    buildRow({
      document_id: `RCM-NEG-${baseId}`,
      scenario_tag: "REVERSE_CHARGE_SERVICES_NEG",
      supply_type: "services",
      supplier_country: "AE",
      buyer_trn: "",
      tax_category_code: "AE",
      tax_percent: 5,
      taxable_amount: servicesTaxable,
      tax_amount: toTaxAmount(servicesTaxable, 5),
      expected_treatment: "REVERSE_CHARGE",
      expected_rate: 5,
      expected_rcm: true,
      expected_outcome: "FAIL",
      notes: "Should fail due to AE supplier and missing buyer TRN.",
    }),
  );

  rows.push(
    buildRow({
      document_id: `OOS-POS-${baseId}`,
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
  );
  rows.push(
    buildRow({
      document_id: `OOS-NEG-${baseId}`,
      scenario_tag: "OUT_OF_SCOPE_NEG",
      tax_category_code: "O",
      tax_percent: 0,
      ship_to_country: "AE",
      supplier_country: "AE",
      buyer_country: "AE",
      expected_treatment: "OUT_OF_SCOPE",
      expected_rate: 0,
      expected_outcome: "WARN",
      notes: "Should warn/fail because outside-UAE evidence is missing.",
    }),
  );

  return rows;
}

export function generateScenarioRows(count: number, seed = 42): CsvScenarioRow[] {
  const rng = mulberry32(seed);
  const rows: CsvScenarioRow[] = [];
  let seq = 1;
  while (rows.length < count) {
    const pairRows = scenarioPair(seq, rng);
    for (const row of pairRows) {
      if (rows.length < count) rows.push(row);
    }
    seq += 1;
  }
  return rows;
}

function csvEscape(value: string | number | boolean): string {
  const raw = String(value ?? "");
  if (raw.includes(",") || raw.includes('"') || raw.includes("\n")) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function toCsv(rows: CsvScenarioRow[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]) as Array<keyof CsvScenarioRow>;
  const lines = [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => csvEscape(row[header])).join(",")),
  ];
  return lines.join("\n");
}

export function expectedTreatmentFromCategory(category: string): VatTreatment {
  const c = category.toUpperCase();
  if (c === "S") return "STANDARD_5";
  if (c === "Z") return "ZERO_RATED";
  if (c === "E") return "EXEMPT";
  if (c === "O") return "OUT_OF_SCOPE";
  if (c === "AE") return "REVERSE_CHARGE";
  return "UNKNOWN";
}
