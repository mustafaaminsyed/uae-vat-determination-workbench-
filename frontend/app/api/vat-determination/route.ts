import { NextResponse } from "next/server";
import {
  parseScenarioCsv,
  parseTaxFacts,
  runVatDetermination,
  runVatDeterminationFromFacts,
  validateCsvSchema,
} from "@/src/features/vat-determination";
import type { TaxFactModel, VatWorkbenchResponse, VatWorkbenchResult } from "@/src/features/vat-determination";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const files = form.getAll("files").filter((entry): entry is File => entry instanceof File);
    const legacyFile = form.get("file");
    const useSchematron = String(form.get("useSchematron") ?? "true") === "true";
    const runDetermination = String(form.get("runDetermination") ?? "true") === "true";
    const defaults = {
      defaultSupplierCountry: String(form.get("defaultSupplierCountry") ?? "") || undefined,
      defaultTaxPoint: String(form.get("defaultTaxPoint") ?? "") || undefined,
      allowDegradedMode: String(form.get("allowDegradedMode") ?? "true") === "true",
      tolerance: Number(form.get("tolerance") ?? "0.02"),
    };

    const allFiles = [...files];
    if (legacyFile instanceof File) {
      allFiles.push(legacyFile);
    }

    if (!allFiles.length) {
      return NextResponse.json({ error: "At least one XML or CSV file is required." }, { status: 400 });
    }

    const parsed: TaxFactModel[] = [];
    const results: VatWorkbenchResult[] = [];
    const errors: Array<{ sourceFile: string; error: string }> = [];

    for (const file of allFiles) {
      const text = await file.text();
      if (!text.trim()) {
        errors.push({ sourceFile: file.name, error: "Uploaded file is empty." });
        continue;
      }

      const isCsv = file.name.toLowerCase().endsWith(".csv");
      if (isCsv) {
        const validation = validateCsvSchema(text, "combined");
        if (validation.missingColumns.length || validation.rowIssues.length || validation.duplicateKeys.length) {
          const parts: string[] = [];
          if (validation.missingColumns.length) {
            parts.push(`Missing columns: ${validation.missingColumns.join(", ")}`);
          }
          if (validation.duplicateKeys.length) {
            parts.push(`Duplicate keys: ${validation.duplicateKeys.slice(0, 5).join(", ")}`);
          }
          if (validation.rowIssues.length) {
            const sample = validation.rowIssues
              .slice(0, 5)
              .map((issue) => `r${issue.row}:${issue.field} ${issue.message}`)
              .join("; ");
            parts.push(`Row issues: ${sample}`);
          }
          errors.push({ sourceFile: file.name, error: parts.join(" | ") });
          continue;
        }

        const csvDocs = parseScenarioCsv(file.name, text);
        if (!csvDocs.length) {
          errors.push({ sourceFile: file.name, error: "CSV contains no valid records." });
          continue;
        }
        for (const csvDoc of csvDocs) {
          const documentId = csvDoc.documentId ?? `${file.name}-doc`;
          const factsWithMeta: TaxFactModel = { ...csvDoc, sourceFile: file.name, documentId };
          parsed.push(factsWithMeta);
          if (runDetermination) {
            const determination = await runVatDeterminationFromFacts(factsWithMeta, false, defaults);
            results.push({
              ...determination,
              sourceFile: file.name,
              documentId,
              facts: factsWithMeta,
            });
          }
        }
      } else {
        const preview = parseTaxFacts(text);
        if (!preview.facts) {
          errors.push({
            sourceFile: file.name,
            error: preview.issues.map((issue) => issue.message).join("; "),
          });
          continue;
        }

        const documentId = preview.facts.documentId ?? preview.facts.lines[0]?.lineId ?? file.name;
        const factsWithMeta: TaxFactModel = {
          ...preview.facts,
          sourceFile: file.name,
          documentId,
        };
        parsed.push(factsWithMeta);

        if (runDetermination) {
          const determination = await runVatDetermination(text, useSchematron, defaults);
          results.push({
            ...determination,
            sourceFile: file.name,
            documentId,
            facts: factsWithMeta,
          });
        }
      }
    }

    const response: VatWorkbenchResponse = { parsed, results, errors };
    return NextResponse.json(response);
  } catch (error) {
    return NextResponse.json(
      { error: `VAT determination failed: ${(error as Error).message}` },
      { status: 500 }
    );
  }
}
