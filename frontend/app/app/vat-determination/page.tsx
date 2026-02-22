"use client";

import * as React from "react";
import { AlertTriangle, FileCode2, Filter, Upload } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { adaptWorkbenchResponse, hasLineResults } from "@/src/features/vat-determination/ui-adapter";
import type { VatWorkbenchResponse } from "@/src/features/vat-determination/types";

type LineFilterMode = "all" | "failures" | "warnings";
type QueueFilter = "all" | "blocked" | "degraded" | "low-confidence";
type QueueStatus = "OK" | "DEGRADED" | "BLOCKED" | "PREVIEW";

interface QueueRow {
  documentId: string;
  status: QueueStatus;
  confidence: string;
  scenario: string;
  topIssue: string;
}

function downloadJson(data: unknown, fileName: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function VatDeterminationPage() {
  const [files, setFiles] = React.useState<File[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [useSchematron, setUseSchematron] = React.useState(true);
  const [queueFilter, setQueueFilter] = React.useState<QueueFilter>("all");
  const [lineFilterMode, setLineFilterMode] = React.useState<LineFilterMode>("all");
  const [selectedDocId, setSelectedDocId] = React.useState<string>("");
  const [response, setResponse] = React.useState<VatWorkbenchResponse>({ parsed: [], results: [], errors: [] });
  const [diagnostics, setDiagnostics] = React.useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [confidenceFilter, setConfidenceFilter] = React.useState<string>("all");
  const [defaultSupplierCountry, setDefaultSupplierCountry] = React.useState("AE");
  const [defaultTaxPoint, setDefaultTaxPoint] = React.useState("");
  const [allowDegradedMode, setAllowDegradedMode] = React.useState(true);
  const [tolerance, setTolerance] = React.useState("0.02");

  const adapted = React.useMemo(() => adaptWorkbenchResponse(response), [response]);
  const workQueue = adapted.items;

  const queueRows = React.useMemo<QueueRow[]>(() => {
    const byId = new Map<string, QueueRow>();

    response.parsed.forEach((doc) => {
      const id = doc.documentId ?? doc.sourceFile ?? "";
      if (!id) return;
      byId.set(id, {
        documentId: id,
        status: "PREVIEW",
        confidence: "-",
        scenario: "Preview only",
        topIssue: "Run determination to score and classify.",
      });
    });

    workQueue.forEach((item) => {
      byId.set(item.documentId, {
        documentId: item.documentId,
        status: item.status,
        confidence: item.confidence,
        scenario: item.scenario,
        topIssue: item.topIssue,
      });
    });

    return Array.from(byId.values());
  }, [response.parsed, workQueue]);

  React.useEffect(() => {
    if (!selectedDocId && response.parsed[0]) {
      setSelectedDocId(response.parsed[0].documentId ?? response.parsed[0].sourceFile ?? "");
    }
  }, [response.parsed, selectedDocId]);

  React.useEffect(() => {
    setDiagnostics(adapted.diagnostics);
  }, [adapted.diagnostics]);

  const filteredQueue = React.useMemo(() => {
    return queueRows.filter((item) => {
      if (queueFilter === "blocked" && item.status !== "BLOCKED") return false;
      if (queueFilter === "degraded" && item.status !== "DEGRADED") return false;
      if (queueFilter === "low-confidence" && item.confidence !== "Low") return false;
      return true;
    });
  }, [queueFilter, queueRows]);

  const selectedItem = React.useMemo(
    () => workQueue.find((item) => item.documentId === selectedDocId),
    [selectedDocId, workQueue],
  );

  const categories = React.useMemo(
    () => Array.from(new Set(workQueue.flatMap((item) => item.lineResults.map((line) => line.expectedCategory)))),
    [workQueue],
  );

  const filteredLines = React.useMemo(() => {
    if (!selectedItem) return [];
    return selectedItem.lineResults.filter((line) => {
      const hasCritical = line.issues.some((issue) => issue.severity === "critical");
      const hasWarnings = line.issues.some((issue) => issue.severity === "major" || issue.severity === "minor");
      if (lineFilterMode === "failures" && !hasCritical) return false;
      if (lineFilterMode === "warnings" && !hasWarnings) return false;
      if (categoryFilter !== "all" && line.expectedCategory !== categoryFilter) return false;
      if (confidenceFilter !== "all" && line.confidence !== confidenceFilter) return false;
      return true;
    });
  }, [categoryFilter, confidenceFilter, lineFilterMode, selectedItem]);

  async function submit(runDetermination: boolean) {
    if (!files.length) return;
    setLoading(true);
    try {
      const form = new FormData();
      files.forEach((file) => form.append("files", file));
      form.append("runDetermination", String(runDetermination));
      form.append("useSchematron", String(useSchematron));
      form.append("defaultSupplierCountry", defaultSupplierCountry);
      form.append("defaultTaxPoint", defaultTaxPoint);
      form.append("allowDegradedMode", String(allowDegradedMode));
      form.append("tolerance", tolerance);

      const res = await fetch("/api/vat-determination", { method: "POST", body: form });
      const body = (await res.json()) as VatWorkbenchResponse;
      if (!res.ok) throw new Error((body as { error?: string }).error || "Failed to process files.");
      setResponse(body);
      const firstDoc = body.parsed[0]?.documentId ?? body.parsed[0]?.sourceFile ?? "";
      setSelectedDocId(firstDoc);
    } catch (error) {
      setResponse({
        parsed: [],
        results: [],
        errors: [{ sourceFile: "request", error: (error as Error).message }],
      });
      setSelectedDocId("");
    } finally {
      setLoading(false);
    }
  }

  const parsedLinesCount =
    response.parsed.find((doc) => (doc.documentId ?? doc.sourceFile ?? "") === selectedDocId)?.lines.length ?? 0;
  const determinationLineResultsCount = selectedItem?.lineResults.length ?? 0;

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">UAE VAT Determination Workbench</h1>

      <Card>
        <CardHeader>
          <CardTitle>Input</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="block cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition hover:bg-muted/40">
            <Upload className="mx-auto mb-2 h-6 w-6 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Upload XML or CSV scenario files</p>
            <input
              type="file"
              accept=".xml,.csv,text/xml,application/xml,text/csv"
              multiple
              className="sr-only"
              onChange={(event) => {
                const selected = Array.from(event.target.files ?? []);
                setFiles(selected);
                setResponse({ parsed: [], results: [], errors: [] });
                setSelectedDocId("");
              }}
            />
          </label>

          {!!files.length && (
            <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              {files.length} selected: {files.map((file) => file.name).join(", ")}
            </p>
          )}

          <div className="rounded-xl border p-3">
            <p className="mb-2 text-sm font-medium">Defaults &amp; Assumptions</p>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <label className="text-xs">
                <span className="mb-1 block">Default supplier country</span>
                <input className="w-full rounded-md border px-2 py-1" value={defaultSupplierCountry} onChange={(e) => setDefaultSupplierCountry(e.target.value)} />
              </label>
              <label className="text-xs">
                <span className="mb-1 block">Default tax point</span>
                <input className="w-full rounded-md border px-2 py-1" placeholder="YYYY-MM-DD" value={defaultTaxPoint} onChange={(e) => setDefaultTaxPoint(e.target.value)} />
              </label>
              <label className="text-xs">
                <span className="mb-1 block">Tolerance</span>
                <input className="w-full rounded-md border px-2 py-1" value={tolerance} onChange={(e) => setTolerance(e.target.value)} />
              </label>
              <label className="inline-flex items-center gap-2 text-xs">
                <input type="checkbox" checked={allowDegradedMode} onChange={(e) => setAllowDegradedMode(e.target.checked)} />
                Allow degraded mode
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" checked={useSchematron} onChange={(e) => setUseSchematron(e.target.checked)} />
              Use PINT-AE Schematron rules
            </label>
            <button className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60" disabled={loading || !files.length} onClick={() => void submit(false)}>
              Preview Ingestion
            </button>
            <button className="rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-60" disabled={loading || !files.length} onClick={() => void submit(true)}>
              Run Determination
            </button>
            <button className="rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-60" disabled={!response.results.length} onClick={() => downloadJson(response.results, "vat-determination-results.json")}>
              Export JSON
            </button>
          </div>

          {!!response.errors.length && (
            <div className="space-y-2 rounded-xl border border-rose-300 bg-rose-50 p-3">
              {response.errors.map((entry) => (
                <p className="text-sm text-rose-700" key={`${entry.sourceFile}-${entry.error}`}>
                  <span className="font-medium">{entry.sourceFile}: </span>
                  {entry.error}
                </p>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {!!diagnostics.length && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-700">
          <p className="font-medium">Diagnostic Banner</p>
          {diagnostics.map((item) => (
            <p key={item}>{item}</p>
          ))}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileCode2 className="h-4 w-4" />
              Parsed Transactions Work Queue
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <select className="rounded-md border px-2 py-1 text-sm" value={queueFilter} onChange={(e) => setQueueFilter(e.target.value as QueueFilter)}>
                <option value="all">All</option>
                <option value="blocked">Blocked only</option>
                <option value="degraded">Degraded only</option>
                <option value="low-confidence">Low confidence</option>
              </select>
            </div>
            <div className="overflow-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Document</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Confidence</th>
                    <th className="px-3 py-2">Scenario</th>
                    <th className="px-3 py-2">Top Issue</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredQueue.map((item) => (
                    <tr key={item.documentId} className={`cursor-pointer border-t ${selectedDocId === item.documentId ? "bg-muted/40" : ""}`} onClick={() => setSelectedDocId(item.documentId)}>
                      <td className="px-3 py-2">{item.documentId}</td>
                      <td className="px-3 py-2">{item.status}</td>
                      <td className="px-3 py-2">{item.confidence}</td>
                      <td className="px-3 py-2">{item.scenario}</td>
                      <td className="px-3 py-2">{item.topIssue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Compliance Summary</CardTitle>
          </CardHeader>
          <CardContent>
            {selectedItem ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-3xl font-semibold">{selectedItem.raw.score.total}</p>
                  <span className="rounded-full border px-2 py-1 text-xs">{selectedItem.confidence}</span>
                </div>
                <div className="grid gap-2 text-xs md:grid-cols-2">
                  <p className="rounded-md bg-muted/40 px-2 py-1">Status: {selectedItem.status}</p>
                  <p className="rounded-md bg-muted/40 px-2 py-1">Scenario: {selectedItem.scenario}</p>
                  <p className="rounded-md bg-muted/40 px-2 py-1">Lines: {selectedItem.raw.pipeline?.determination.lineResultsCount ?? 0}</p>
                  <p className="rounded-md bg-muted/40 px-2 py-1">Missing fields: {selectedItem.raw.pipeline?.sufficiency.missingFields.length ?? 0}</p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Select a transaction from the work queue.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Line Determination</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {!selectedItem && <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">Select a transaction to view line determination</p>}

            {selectedDocId && !selectedItem && (
              <div className="rounded-xl border border-sky-300 bg-sky-50 p-3 text-sm text-sky-700">
                Preview loaded for <span className="font-medium">{selectedDocId}</span>. Run determination to view line-level validation results.
              </div>
            )}

            {selectedItem && !hasLineResults(selectedItem.raw) && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-700">
                Missing `lineResults` from response adapter for {selectedItem.documentId}. Check API payload shape.
              </div>
          )}

          {selectedItem && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <select className="rounded-lg border px-2 py-1 text-sm" value={lineFilterMode} onChange={(e) => setLineFilterMode(e.target.value as LineFilterMode)}>
                  <option value="all">All rows</option>
                  <option value="failures">Failures only</option>
                  <option value="warnings">Warnings only</option>
                </select>
                <select className="rounded-lg border px-2 py-1 text-sm" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                  <option value="all">All categories</option>
                  {categories.map((entry) => (
                    <option key={entry} value={entry}>
                      {entry}
                    </option>
                  ))}
                </select>
                <select className="rounded-lg border px-2 py-1 text-sm" value={confidenceFilter} onChange={(e) => setConfidenceFilter(e.target.value)}>
                  <option value="all">All confidence</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>

              <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
                <div className="overflow-auto rounded-xl border">
                  <table className="w-full min-w-[820px] text-sm">
                    <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">Line</th>
                        <th className="px-3 py-2">Description</th>
                        <th className="px-3 py-2">Declared VAT</th>
                        <th className="px-3 py-2">Expected VAT</th>
                        <th className="px-3 py-2">Confidence</th>
                        <th className="px-3 py-2">Issues</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLines.map((line) => (
                        <tr key={line.lineId} className="border-t">
                          <td className="px-3 py-2">{line.lineId}</td>
                          <td className="px-3 py-2">{line.description}</td>
                          <td className="px-3 py-2">{line.declaredVatRate}%</td>
                          <td className="px-3 py-2">{line.expectedVatRate}%</td>
                          <td className="px-3 py-2">{line.confidence}</td>
                          <td className="px-3 py-2">{line.issues.length}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-4 rounded-xl border bg-muted/20 p-3">
                  <div className="space-y-1 text-sm">
                    <p>
                      <span className="font-medium">Scope:</span> {selectedItem.header.scope}
                    </p>
                    <p>
                      <span className="font-medium">Treatment:</span> {selectedItem.header.treatment}
                    </p>
                    <p>
                      <span className="font-medium">Reverse Charge:</span> {selectedItem.header.reverseCharge ? "Yes" : "No"}
                    </p>
                  </div>

                  <div>
                    <p className="mb-2 text-sm font-medium">Explanation Trace Steps</p>
                    <div className="max-h-52 space-y-2 overflow-auto">
                      {selectedItem.trace.map((trace, idx) => (
                        <div key={`${trace.ruleId}-${idx}`} className="rounded-lg border bg-card p-2 text-xs">
                          <p className="font-medium">
                            {idx + 1}. {trace.ruleId} {trace.status === "fail" ? "(fail)" : "(pass)"}
                          </p>
                          <p className="text-muted-foreground">{trace.reason}</p>
                          {trace.fixAction && <p className="mt-1 text-amber-700">Fix: {trace.fixAction}</p>}
                        </div>
                      ))}
                    </div>
                  </div>

                  {!!selectedItem.raw.issues.length && (
                    <div>
                      <p className="mb-2 flex items-center gap-2 text-sm font-medium">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        Validation Issues
                      </p>
                      <div className="max-h-44 space-y-2 overflow-auto">
                        {selectedItem.raw.issues.map((issue, idx) => (
                          <div key={`${issue.id}-${idx}`} className="rounded-lg border bg-card p-2 text-xs">
                            <p className="font-medium">
                              [{issue.severity.toUpperCase()}] {issue.ruleId}
                            </p>
                            <p className="text-muted-foreground">{issue.message}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {process.env.NODE_ENV !== "production" && (
        <Card>
          <CardHeader>
            <CardTitle>Debug Panel (dev only)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-xs md:grid-cols-2">
            <p>selectedDocumentId: {selectedDocId || "(none)"}</p>
            <p>parsedLinesCount: {parsedLinesCount}</p>
            <p>determinationLineResultsCount: {determinationLineResultsCount}</p>
            <p>activeFilters: {JSON.stringify({ queueFilter, lineFilterMode, categoryFilter, confidenceFilter })}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
