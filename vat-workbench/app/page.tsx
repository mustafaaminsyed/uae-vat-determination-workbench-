"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, FileCode2, Filter, Upload } from "lucide-react";
import type { DocumentDeterminationResult, TaxFactModel, VatApiResponse } from "@/src/lib/types";

type FilterMode = "all" | "failures" | "warnings";

export default function HomePage() {
  const [files, setFiles] = useState<File[]>([]);
  const [parsedDocs, setParsedDocs] = useState<TaxFactModel[]>([]);
  const [results, setResults] = useState<DocumentDeterminationResult[]>([]);
  const [errors, setErrors] = useState<{ sourceFile: string; error: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [runSchematron, setRunSchematron] = useState(true);
  const [selectedDocId, setSelectedDocId] = useState<string>("");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [confidenceFilter, setConfidenceFilter] = useState<string>("all");

  async function callApi(runDetermination: boolean) {
    if (files.length === 0) return;
    setLoading(true);
    const payload = new FormData();
    files.forEach((file) => payload.append("files", file));
    payload.append("runDetermination", String(runDetermination));
    payload.append("runSchematron", String(runSchematron));

    const response = await fetch("/api/vat-determine", {
      method: "POST",
      body: payload,
    });
    const body = (await response.json()) as VatApiResponse;
    setParsedDocs(body.parsed);
    setResults(body.results);
    setErrors(body.errors);
    if (!selectedDocId && body.parsed[0]) setSelectedDocId(body.parsed[0].documentId);
    setLoading(false);
  }

  const selectedResult = useMemo(
    () => results.find((item) => item.documentId === selectedDocId) ?? results[0],
    [results, selectedDocId],
  );

  const filteredLineResults = useMemo(() => {
    if (!selectedResult) return [];
    return selectedResult.lineResults.filter((line) => {
      const hasCritical = line.issues.some((issue) => issue.severity === "critical");
      const hasWarning = line.issues.some((issue) => issue.severity === "major" || issue.severity === "minor");
      if (filterMode === "failures" && !hasCritical) return false;
      if (filterMode === "warnings" && hasCritical) return false;
      if (categoryFilter !== "all" && line.expectedCategory !== categoryFilter) return false;
      if (confidenceFilter !== "all" && selectedResult.score.confidence !== confidenceFilter) return false;
      if (filterMode === "warnings" && !hasWarning) return false;
      return true;
    });
  }, [categoryFilter, confidenceFilter, filterMode, selectedResult]);

  function exportJson() {
    const blob = new Blob([JSON.stringify(results, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vat-determination-results.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  const categories = Array.from(new Set(results.flatMap((result) => result.lineResults.map((line) => line.expectedCategory))));

  return (
    <main className="space-y-6">
      <section className="card p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Workbench</p>
            <h1 className="text-3xl font-semibold text-slate-900">UAE VAT Determination & Validation</h1>
            <p className="mt-2 max-w-3xl text-sm text-slate-600">
              Upload PINT-AE UBL Invoice/CreditNote XML files, preview parsed facts, run deterministic VAT checks, and export scored results.
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center">
            <Upload className="mb-3 h-8 w-8 text-slate-500" />
            <span className="text-sm font-medium text-slate-700">Upload Invoice/CreditNote XML files</span>
            <span className="mt-1 text-xs text-slate-500">Multiple files supported</span>
            <input
              className="sr-only"
              type="file"
              multiple
              accept=".xml,text/xml"
              onChange={(event) => {
                const selected = Array.from(event.target.files ?? []);
                setFiles(selected);
                setResults([]);
                setParsedDocs([]);
                setErrors([]);
                if (selected.length > 0) {
                  const nextDocId = selected[0].name.replace(".xml", "");
                  setSelectedDocId(nextDocId);
                }
              }}
            />
          </label>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-800">Options</p>
            <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
              <input checked={runSchematron} onChange={(e) => setRunSchematron(e.target.checked)} type="checkbox" />
              Use PINT Schematron rules
            </label>
            <div className="mt-4 space-y-2">
              <button
                className="w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                disabled={loading || files.length === 0}
                onClick={() => void callApi(false)}
              >
                Preview Ingestion
              </button>
              <button
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
                disabled={loading || files.length === 0}
                onClick={() => void callApi(true)}
              >
                Determine VAT
              </button>
            </div>
          </div>
        </div>

        {files.length > 0 && (
          <div className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            {files.length} file(s) selected: {files.map((f) => f.name).join(", ")}
          </div>
        )}
        {errors.length > 0 && (
          <div className="mt-4 space-y-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {errors.map((error) => (
              <p key={`${error.sourceFile}-${error.error}`}>
                <span className="font-semibold">{error.sourceFile}:</span> {error.error}
              </p>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-3 flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-slate-600" />
            <h2 className="text-lg font-semibold text-slate-900">Parsed Transactions</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="pb-2">Document</th>
                  <th className="pb-2">Type</th>
                  <th className="pb-2">Supplier</th>
                  <th className="pb-2">Buyer</th>
                  <th className="pb-2">Lines</th>
                </tr>
              </thead>
              <tbody>
                {parsedDocs.map((doc) => (
                  <tr
                    className={`cursor-pointer border-t border-slate-100 ${selectedDocId === doc.documentId ? "bg-slate-50" : ""}`}
                    key={doc.documentId + doc.sourceFile}
                    onClick={() => setSelectedDocId(doc.documentId)}
                  >
                    <td className="py-2 pr-2 font-medium">{doc.documentId}</td>
                    <td className="py-2 pr-2">{doc.documentType}</td>
                    <td className="py-2 pr-2">{doc.supplierCountry ?? "N/A"}</td>
                    <td className="py-2 pr-2">{doc.buyerCountry ?? "N/A"}</td>
                    <td className="py-2 pr-2">{doc.lines.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Compliance Score</h2>
            <button
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50"
              disabled={results.length === 0}
              onClick={exportJson}
            >
              Export JSON
            </button>
          </div>
          {selectedResult ? (
            <div className="space-y-3">
              <div className="flex items-end justify-between">
                <p className="text-4xl font-bold">{selectedResult.score.overall}</p>
                <span className="pill">{selectedResult.score.confidence} confidence</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-slate-50 p-2">Classification: {selectedResult.score.classificationCorrectness}</div>
                <div className="rounded-lg bg-slate-50 p-2">Completeness: {selectedResult.score.dataCompleteness}</div>
                <div className="rounded-lg bg-slate-50 p-2">Arithmetic: {selectedResult.score.arithmeticConsistency}</div>
                <div className="rounded-lg bg-slate-50 p-2">Schematron: {selectedResult.score.schematronCompliance}</div>
              </div>
              <p className="text-xs text-slate-500">{selectedResult.schematron.note}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Run determination to score results.</p>
          )}
        </div>
      </section>

      {selectedResult && (
        <section className="card p-5">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Filter className="h-4 w-4 text-slate-600" />
            <select className="rounded-lg border border-slate-300 px-2 py-1 text-sm" onChange={(e) => setFilterMode(e.target.value as FilterMode)} value={filterMode}>
              <option value="all">All rows</option>
              <option value="failures">Failures only</option>
              <option value="warnings">Warnings only</option>
            </select>
            <select className="rounded-lg border border-slate-300 px-2 py-1 text-sm" onChange={(e) => setCategoryFilter(e.target.value)} value={categoryFilter}>
              <option value="all">All VAT categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            <select className="rounded-lg border border-slate-300 px-2 py-1 text-sm" onChange={(e) => setConfidenceFilter(e.target.value)} value={confidenceFilter}>
              <option value="all">All confidence</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Line</th>
                    <th className="px-3 py-2">Declared</th>
                    <th className="px-3 py-2">Expected</th>
                    <th className="px-3 py-2">Rate</th>
                    <th className="px-3 py-2">Issues</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLineResults.map((line) => (
                    <tr className="border-t border-slate-100" key={line.lineId}>
                      <td className="px-3 py-2 font-medium">{line.lineId}</td>
                      <td className="px-3 py-2">{line.declaredCategory}</td>
                      <td className="px-3 py-2">{line.expectedCategory}</td>
                      <td className="px-3 py-2">{line.vatRate}%</td>
                      <td className="px-3 py-2">{line.issues.length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-slate-900">Header Result</h3>
              <dl className="mt-2 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Scope</dt>
                  <dd className="font-medium">{selectedResult.header.scope}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Treatment</dt>
                  <dd className="font-medium">{selectedResult.header.treatment}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Reverse charge</dt>
                  <dd className="font-medium">{selectedResult.header.reverseCharge ? "Yes" : "No"}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Time-of-supply</dt>
                  <dd className="font-medium">{selectedResult.header.timeOfSupplyCandidate ?? "N/A"}</dd>
                </div>
              </dl>
              <h3 className="mt-4 text-sm font-semibold text-slate-900">Explanation Trace</h3>
              <div className="mt-2 max-h-48 space-y-2 overflow-auto text-xs">
                {selectedResult.explanationTrace.map((trace) => (
                  <div className="rounded-lg border border-slate-200 bg-white p-2" key={`${trace.ruleId}-${trace.lineRef ?? "header"}`}>
                    <p className="font-semibold text-slate-900">{trace.ruleId}</p>
                    <p className="mt-1 text-slate-600">{trace.facts.join(" | ")}</p>
                  </div>
                ))}
              </div>
              {selectedResult.issues.length > 0 && (
                <>
                  <h3 className="mt-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    Validation Issues
                  </h3>
                  <div className="mt-2 max-h-48 space-y-2 overflow-auto text-xs">
                    {selectedResult.issues.map((issue, index) => (
                      <div className="rounded-lg border border-slate-200 bg-white p-2" key={`${issue.code}-${index}`}>
                        <p className="font-semibold text-slate-900">
                          [{issue.severity.toUpperCase()}] {issue.code}
                        </p>
                        <p className="text-slate-600">{issue.message}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
