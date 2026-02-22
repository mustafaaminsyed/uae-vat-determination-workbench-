export type CsvTemplateKind = "combined" | "header" | "line";

export interface CsvRowIssue {
  row: number;
  field: string;
  message: string;
}

export interface CsvValidationResult {
  kind: CsvTemplateKind;
  headers: string[];
  missingColumns: string[];
  rowIssues: CsvRowIssue[];
  duplicateKeys: string[];
}

export interface ParsedCsv {
  headers: string[];
  rows: Array<Record<string, string>>;
}

const COMBINED_COLUMNS = [
  "document_id",
  "document_type",
  "invoice_date",
  "due_date",
  "supplier_country",
  "supplier_trn",
  "buyer_country",
  "buyer_trn",
  "ship_to_country",
  "delivery_location",
  "payment_terms",
  "supply_type_hint",
  "line_id",
  "line_description",
  "tax_category_code",
  "tax_exemption_code",
  "taxable_amount",
  "tax_percent",
  "tax_amount",
  "currency_code",
] as const;

const HEADER_COLUMNS = [
  "document_id",
  "document_type",
  "invoice_date",
  "due_date",
  "supplier_country",
  "supplier_trn",
  "buyer_country",
  "buyer_trn",
  "ship_to_country",
  "delivery_location",
  "payment_terms",
  "supply_type_hint",
  "currency_code",
] as const;

const LINE_COLUMNS = [
  "document_id",
  "line_id",
  "line_description",
  "tax_category_code",
  "tax_exemption_code",
  "taxable_amount",
  "tax_percent",
  "tax_amount",
] as const;

const NUMERIC_FIELDS = new Set(["taxable_amount", "tax_percent", "tax_amount"]);

function isDocumentType(value: string): boolean {
  const normalized = value.toLowerCase();
  return normalized === "invoice" || normalized === "creditnote" || normalized === "credit-note";
}

export function splitCsvLine(line: string): string[] {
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

export function parseCsvRows(text: string): ParsedCsv {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (!lines.length) {
    return { headers: [], rows: [] };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const rows = lines.slice(1).map((line) => {
    const values = splitCsvLine(line);
    const row: Record<string, string> = {};
    headers.forEach((header, index) => {
      row[header] = values[index] ?? "";
    });
    return row;
  });

  return { headers, rows };
}

function requiredColumnsFor(kind: CsvTemplateKind): readonly string[] {
  if (kind === "combined") return COMBINED_COLUMNS;
  if (kind === "header") return HEADER_COLUMNS;
  return LINE_COLUMNS;
}

export function validateCsvSchema(text: string, kind: CsvTemplateKind): CsvValidationResult {
  const parsed = parseCsvRows(text);
  const required = requiredColumnsFor(kind);
  const headerSet = new Set(parsed.headers);
  const missingColumns = required.filter((col) => !headerSet.has(col));
  const rowIssues: CsvRowIssue[] = [];
  const duplicateKeys: string[] = [];
  const seenKeys = new Set<string>();

  parsed.rows.forEach((row, idx) => {
    const rowNumber = idx + 2;

    for (const col of required) {
      const value = row[col] ?? "";
      if (!value && col !== "tax_exemption_code" && col !== "delivery_location" && col !== "payment_terms" && col !== "ship_to_country" && col !== "due_date") {
        rowIssues.push({ row: rowNumber, field: col, message: "Required field is empty" });
      }

      if (NUMERIC_FIELDS.has(col) && value) {
        const parsedNumber = Number(value);
        if (!Number.isFinite(parsedNumber)) {
          rowIssues.push({ row: rowNumber, field: col, message: "Must be a valid number" });
        }
      }
    }

    const documentType = row.document_type ?? "";
    if (documentType && !isDocumentType(documentType)) {
      rowIssues.push({ row: rowNumber, field: "document_type", message: "Expected invoice or creditnote" });
    }

    if ((row.tax_category_code ?? "") === "E" && !(row.tax_exemption_code ?? "")) {
      rowIssues.push({ row: rowNumber, field: "tax_exemption_code", message: "Required when tax_category_code is E" });
    }

    if (kind === "header") {
      const key = row.document_id ?? "";
      if (key) {
        if (seenKeys.has(key)) duplicateKeys.push(key);
        seenKeys.add(key);
      }
    }

    if (kind === "line" || kind === "combined") {
      const key = `${row.document_id ?? ""}::${row.line_id ?? ""}`;
      if (key !== "::") {
        if (seenKeys.has(key)) duplicateKeys.push(key);
        seenKeys.add(key);
      }
    }
  });

  return {
    kind,
    headers: parsed.headers,
    missingColumns,
    rowIssues,
    duplicateKeys,
  };
}

export function buildCombinedTemplate(): string {
  return [
    COMBINED_COLUMNS.join(","),
    "INV-1001,invoice,2026-01-05,2026-02-05,AE,100000000000003,AE,200000000000003,AE,Dubai,Net 30,goods,1,Consulting service,S,,1000,5,50,AED",
  ].join("\n");
}

export function buildHeaderTemplate(): string {
  return [
    HEADER_COLUMNS.join(","),
    "INV-1001,invoice,2026-01-05,2026-02-05,AE,100000000000003,AE,200000000000003,AE,Dubai,Net 30,goods,AED",
  ].join("\n");
}

export function buildLineTemplate(): string {
  return [
    LINE_COLUMNS.join(","),
    "INV-1001,1,Consulting service,S,,1000,5,50",
  ].join("\n");
}

export function mergeHeaderLineCsv(headerCsv: string, lineCsv: string): string {
  const headerParsed = parseCsvRows(headerCsv);
  const lineParsed = parseCsvRows(lineCsv);
  const byDoc = new Map<string, Record<string, string>>();

  headerParsed.rows.forEach((row) => {
    const documentId = row.document_id ?? "";
    if (documentId) byDoc.set(documentId, row);
  });

  const outRows = lineParsed.rows.map((line) => {
    const header = byDoc.get(line.document_id ?? "") ?? {};
    const out = {
      document_id: line.document_id || header.document_id || "DOC-UNKNOWN",
      document_type: header.document_type || "invoice",
      invoice_date: header.invoice_date || "",
      due_date: header.due_date || "",
      supplier_country: header.supplier_country || "",
      supplier_trn: header.supplier_trn || "",
      buyer_country: header.buyer_country || "",
      buyer_trn: header.buyer_trn || "",
      ship_to_country: header.ship_to_country || "",
      delivery_location: header.delivery_location || "",
      payment_terms: header.payment_terms || "",
      supply_type_hint: header.supply_type_hint || "goods",
      line_id: line.line_id || "1",
      line_description: line.line_description || "Merged line",
      tax_category_code: line.tax_category_code || "",
      tax_exemption_code: line.tax_exemption_code || "",
      taxable_amount: line.taxable_amount || "0",
      tax_percent: line.tax_percent || "0",
      tax_amount: line.tax_amount || "0",
      currency_code: header.currency_code || "AED",
    };

    return COMBINED_COLUMNS.map((col) => out[col] ?? "").join(",");
  });

  return [COMBINED_COLUMNS.join(","), ...outRows].join("\n");
}
