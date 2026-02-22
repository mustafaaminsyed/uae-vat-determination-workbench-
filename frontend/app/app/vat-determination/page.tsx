"use client";

import * as React from "react";
import { CheckCircle2, FileCode2, FileWarning, Filter, ShieldCheck, Sigma, Upload } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildCombinedTemplate,
  buildHeaderTemplate,
  buildLineTemplate,
  mergeHeaderLineCsv,
  parseCsvRows,
  validateCsvSchema,
} from "@/src/features/vat-determination/csv-schema";
import { adaptWorkbenchResponse, hasLineResults } from "@/src/features/vat-determination/ui-adapter";
import type { UiWorkbenchResult, VatWorkbenchResponse } from "@/src/features/vat-determination/types";

type QueueFilter = "all" | "blocked" | "degraded" | "low-confidence";
type UploadMode = "single" | "separate";
type Step = 0 | 1 | 2 | 3 | 4 | 5;
type QueueStatus = "OK" | "DEGRADED" | "BLOCKED" | "PREVIEW";
type StepStatus = "Not started" | "Ready" | "Complete" | "Blocked";
type StepResultState = "Pass" | "Warn" | "Fail";
type AnalysisTab = "documents" | "lines" | "issues";

interface QueueRow {
  documentId: string;
  status: QueueStatus;
  confidence: string;
  scenario: string;
  topIssue: string;
}

interface RulesPackMeta {
  name: string;
  version: string;
  jurisdiction: string;
}

interface CsvDiagnostic {
  source: "combined" | "header" | "line" | "merged";
  message: string;
}

type PreflightStatus = "valid" | "invalid" | "unknown";

interface PreflightReport {
  fileName: string;
  fileType: "xml" | "combined-csv" | "header-csv" | "line-csv";
  rowCount: number;
  status: PreflightStatus;
  issues: string[];
}

type UploadState = "idle" | "received" | "validated" | "invalid";

interface ConsolidatedSummaryRow {
  documentId: string;
  step1Parse: StepResultState;
  step2Compliance: StepResultState;
  step3Consistency: StepResultState;
  step4Supportability: StepResultState;
  overall: StepResultState;
  confidence: string;
  topIssue: string;
  recommendedAction: string;
}

const STEPS: Array<{ id: Step; title: string }> = [
  { id: 0, title: "Ingest" },
  { id: 1, title: "Verify Upload" },
  { id: 2, title: "PINT-AE Compliance" },
  { id: 3, title: "Consistency Validation" },
  { id: 4, title: "Supportability Scoring" },
  { id: 5, title: "Summary" },
];

function toStepStateFromSeverity(hasCritical: boolean, hasNonCritical: boolean): StepResultState {
  if (hasCritical) return "Fail";
  if (hasNonCritical) return "Warn";
  return "Pass";
}

function stateTone(state: StepResultState): string {
  if (state === "Pass") return "bg-emerald-100 text-emerald-700";
  if (state === "Warn") return "bg-amber-100 text-amber-700";
  return "bg-rose-100 text-rose-700";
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

function downloadText(content: string, name: string) {
  const blob = new Blob([content], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function VatDeterminationPage() {
  const [currentStep, setCurrentStep] = React.useState<Step>(0);
  const [uploadMode, setUploadMode] = React.useState<UploadMode>("single");
  const [singleFiles, setSingleFiles] = React.useState<File[]>([]);
  const [headerFile, setHeaderFile] = React.useState<File | null>(null);
  const [lineFile, setLineFile] = React.useState<File | null>(null);

  const [loading, setLoading] = React.useState(false);
  const [queueFilter, setQueueFilter] = React.useState<QueueFilter>("all");
  const [selectedDocId, setSelectedDocId] = React.useState<string>("");
  const [response, setResponse] = React.useState<VatWorkbenchResponse>({ parsed: [], results: [], errors: [] });
  const [diagnostics, setDiagnostics] = React.useState<string[]>([]);
  const [csvDiagnostics, setCsvDiagnostics] = React.useState<CsvDiagnostic[]>([]);
  const [preflightReports, setPreflightReports] = React.useState<PreflightReport[]>([]);
  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const [summaryFilter, setSummaryFilter] = React.useState<"all" | "failures" | "warnings" | "low-confidence">("all");
  const [analysisTab, setAnalysisTab] = React.useState<AnalysisTab>("documents");
  const [analysisStatusFilter, setAnalysisStatusFilter] = React.useState<"all" | "pass" | "warn" | "fail">("all");
  const [analysisSearch, setAnalysisSearch] = React.useState("");
  const [lastPrecheckAt, setLastPrecheckAt] = React.useState<string>("");
  const [ingestionConfirmedAt, setIngestionConfirmedAt] = React.useState<string>("");
  const [expandedIssueFiles, setExpandedIssueFiles] = React.useState<string[]>([]);
  const [rulesPackMeta, setRulesPackMeta] = React.useState<RulesPackMeta | null>(null);
  const [useSchematron, setUseSchematron] = React.useState(true);

  const [defaultSupplierCountry, setDefaultSupplierCountry] = React.useState("AE");
  const [defaultTaxPoint, setDefaultTaxPoint] = React.useState("");
  const [allowDegradedMode, setAllowDegradedMode] = React.useState(true);
  const [tolerance, setTolerance] = React.useState("0.02");

  const adapted = React.useMemo(() => adaptWorkbenchResponse(response), [response]);
  const workQueue = adapted.items;

  React.useEffect(() => {
    if (!selectedDocId && response.parsed[0]) {
      setSelectedDocId(response.parsed[0].documentId ?? response.parsed[0].sourceFile ?? "");
    }
  }, [response.parsed, selectedDocId]);

  React.useEffect(() => {
    setDiagnostics(adapted.diagnostics);
  }, [adapted.diagnostics]);

  React.useEffect(() => {
    let cancelled = false;

    async function runPreflight() {
      const reports: PreflightReport[] = [];
      if (uploadMode === "single") {
        for (const file of singleFiles) {
          if (file.name.toLowerCase().endsWith(".csv")) {
            const text = await file.text();
            const validation = validateCsvSchema(text, "combined");
            const rows = parseCsvRows(text).rows.length;
            const issues: string[] = [];
            if (validation.missingColumns.length) {
              issues.push(`Missing columns: ${validation.missingColumns.join(", ")}`);
            }
            if (validation.duplicateKeys.length) {
              issues.push(`Duplicate keys: ${validation.duplicateKeys.slice(0, 5).join(", ")}`);
            }
            if (validation.rowIssues.length) {
              issues.push(`${validation.rowIssues.length} row-level field issues`);
            }
            reports.push({
              fileName: file.name,
              fileType: "combined-csv",
              rowCount: rows,
              status: issues.length ? "invalid" : "valid",
              issues,
            });
          } else {
            reports.push({
              fileName: file.name,
              fileType: "xml",
              rowCount: 0,
              status: "unknown",
              issues: [],
            });
          }
        }
      } else {
        if (headerFile) {
          const text = await headerFile.text();
          const validation = validateCsvSchema(text, "header");
          const rows = parseCsvRows(text).rows.length;
          const issues: string[] = [];
          if (validation.missingColumns.length) {
            issues.push(`Missing columns: ${validation.missingColumns.join(", ")}`);
          }
          if (validation.duplicateKeys.length) {
            issues.push(`Duplicate document_id: ${validation.duplicateKeys.slice(0, 5).join(", ")}`);
          }
          if (validation.rowIssues.length) {
            issues.push(`${validation.rowIssues.length} row-level field issues`);
          }
          reports.push({
            fileName: headerFile.name,
            fileType: "header-csv",
            rowCount: rows,
            status: issues.length ? "invalid" : "valid",
            issues,
          });
        }
        if (lineFile) {
          const text = await lineFile.text();
          const validation = validateCsvSchema(text, "line");
          const rows = parseCsvRows(text).rows.length;
          const issues: string[] = [];
          if (validation.missingColumns.length) {
            issues.push(`Missing columns: ${validation.missingColumns.join(", ")}`);
          }
          if (validation.duplicateKeys.length) {
            issues.push(`Duplicate (document_id,line_id): ${validation.duplicateKeys.slice(0, 5).join(", ")}`);
          }
          if (validation.rowIssues.length) {
            issues.push(`${validation.rowIssues.length} row-level field issues`);
          }
          reports.push({
            fileName: lineFile.name,
            fileType: "line-csv",
            rowCount: rows,
            status: issues.length ? "invalid" : "valid",
            issues,
          });
        }
      }
      if (!cancelled) {
        setPreflightReports(reports);
        setLastPrecheckAt(reports.length ? new Date().toISOString() : "");
      }
    }

    void runPreflight();
    return () => {
      cancelled = true;
    };
  }, [uploadMode, singleFiles, headerFile, lineFile]);

  React.useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/vat-rules-pack-meta");
        if (!res.ok) return;
        const body = (await res.json()) as RulesPackMeta;
        setRulesPackMeta(body);
      } catch {
      }
    })();
  }, []);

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
        topIssue: "Run layer checks to validate VAT treatment.",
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

  const filteredQueue = React.useMemo(
    () =>
      queueRows.filter((row) => {
        if (queueFilter === "blocked" && row.status !== "BLOCKED") return false;
        if (queueFilter === "degraded" && row.status !== "DEGRADED") return false;
        if (queueFilter === "low-confidence" && row.confidence !== "Low") return false;
        return true;
      }),
    [queueFilter, queueRows],
  );

  const selectedItem = React.useMemo<UiWorkbenchResult | undefined>(
    () => workQueue.find((item) => item.documentId === selectedDocId),
    [selectedDocId, workQueue],
  );

  const selectedParsed = React.useMemo(
    () => response.parsed.find((doc) => (doc.documentId ?? doc.sourceFile ?? "") === selectedDocId),
    [response.parsed, selectedDocId],
  );

  const complianceIssues = React.useMemo(
    () => selectedItem?.raw.issues.filter((issue) => issue.source === "parser" || issue.source === "schematron") ?? [],
    [selectedItem],
  );
  const consistencyIssues = React.useMemo(
    () => selectedItem?.raw.issues.filter((issue) => issue.source === "engine") ?? [],
    [selectedItem],
  );
  const supportabilityMissing = React.useMemo(
    () =>
      selectedItem?.raw.issues.filter(
        (issue) => issue.ruleId.includes("evidence") || issue.ruleId.includes("MISSING") || issue.message.toLowerCase().includes("missing"),
      ) ?? [],
    [selectedItem],
  );

  const consolidatedRows = React.useMemo<ConsolidatedSummaryRow[]>(
    () =>
      response.results.map((result) => {
        const parserIssues = result.issues.filter((issue) => issue.source === "parser");
        const complianceIssues = result.issues.filter((issue) => issue.source === "schematron");
        const consistencyIssues = result.issues.filter((issue) => issue.source === "engine");
        const supportabilityIssues = consistencyIssues.filter(
          (issue) => issue.ruleId.includes("evidence") || issue.ruleId.includes("MISSING") || issue.message.toLowerCase().includes("missing"),
        );

        const step1Parse = toStepStateFromSeverity(
          parserIssues.some((issue) => issue.severity === "critical"),
          parserIssues.length > 0,
        );
        const step2Compliance = toStepStateFromSeverity(
          complianceIssues.some((issue) => issue.severity === "critical"),
          complianceIssues.length > 0,
        );
        const step3Consistency = toStepStateFromSeverity(
          consistencyIssues.some((issue) => issue.severity === "critical"),
          consistencyIssues.length > 0,
        );
        const step4Supportability = result.pipeline?.sufficiency.status === "BLOCKED"
          ? "Fail"
          : supportabilityIssues.length > 0 || result.pipeline?.sufficiency.status === "DEGRADED"
            ? "Warn"
            : "Pass";

        const topIssue = result.issues[0]?.message ?? "No blocking issues found.";
        const actionFromTrace = result.trace.find((trace) => trace.fixAction)?.fixAction;
        const recommendedAction = actionFromTrace ?? (result.issues[0] ? "Review evidence fields and re-run validation." : "No action required.");
        const overall: StepResultState =
          step1Parse === "Fail" || step2Compliance === "Fail" || step3Consistency === "Fail" || step4Supportability === "Fail"
            ? "Fail"
            : step1Parse === "Warn" || step2Compliance === "Warn" || step3Consistency === "Warn" || step4Supportability === "Warn"
              ? "Warn"
              : "Pass";

        return {
          documentId: result.documentId,
          step1Parse,
          step2Compliance,
          step3Consistency,
          step4Supportability,
          overall,
          confidence: result.score.confidence,
          topIssue,
          recommendedAction,
        };
      }),
    [response.results],
  );

  const filteredConsolidatedRows = React.useMemo(
    () =>
      consolidatedRows.filter((row) => {
        if (summaryFilter === "failures") return row.overall === "Fail";
        if (summaryFilter === "warnings") return row.overall === "Warn";
        if (summaryFilter === "low-confidence") return row.confidence === "Low";
        return true;
      }),
    [consolidatedRows, summaryFilter],
  );

  const analysisRows = React.useMemo(
    () =>
      consolidatedRows.filter((row) => {
        if (analysisStatusFilter === "pass" && row.overall !== "Pass") return false;
        if (analysisStatusFilter === "warn" && row.overall !== "Warn") return false;
        if (analysisStatusFilter === "fail" && row.overall !== "Fail") return false;
        if (analysisSearch.trim()) {
          const q = analysisSearch.trim().toLowerCase();
          if (!row.documentId.toLowerCase().includes(q) && !row.topIssue.toLowerCase().includes(q) && !row.recommendedAction.toLowerCase().includes(q)) {
            return false;
          }
        }
        return true;
      }),
    [analysisSearch, analysisStatusFilter, consolidatedRows],
  );

  const selectedDetailedResult = React.useMemo(
    () => response.results.find((result) => result.documentId === selectedDocId) ?? response.results[0],
    [response.results, selectedDocId],
  );

  const summaryActions = React.useMemo(() => {
    const map = new Map<string, number>();
    consolidatedRows.forEach((row) => {
      map.set(row.recommendedAction, (map.get(row.recommendedAction) ?? 0) + 1);
    });
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
  }, [consolidatedRows]);

  function downloadConsolidatedCsv(rows: ConsolidatedSummaryRow[]) {
    const headers = [
      "document_id",
      "step1_parse",
      "step2_compliance",
      "step3_consistency",
      "step4_supportability",
      "overall",
      "confidence",
      "top_issue",
      "recommended_action",
    ];
    const lines = rows.map((row) =>
      [
        row.documentId,
        row.step1Parse,
        row.step2Compliance,
        row.step3Consistency,
        row.step4Supportability,
        row.overall,
        row.confidence,
        `"${row.topIssue.replace(/"/g, '""')}"`,
        `"${row.recommendedAction.replace(/"/g, '""')}"`,
      ].join(","),
    );
    downloadText([headers.join(","), ...lines].join("\n"), "vat_consolidated_diagnostics.csv");
  }

  async function runPipeline(runDetermination: boolean) {
    setLoading(true);
    setCsvDiagnostics([]);
    try {
      const form = new FormData();
      if (uploadMode === "single") {
        const diagnostics: CsvDiagnostic[] = [];
        for (const file of singleFiles) {
          if (file.name.toLowerCase().endsWith(".csv")) {
            const text = await file.text();
            const validation = validateCsvSchema(text, "combined");
            if (validation.missingColumns.length) {
              diagnostics.push({
                source: "combined",
                message: `${file.name}: missing columns -> ${validation.missingColumns.join(", ")}`,
              });
            }
            validation.rowIssues.slice(0, 10).forEach((issue) => {
              diagnostics.push({
                source: "combined",
                message: `${file.name}: row ${issue.row} [${issue.field}] ${issue.message}`,
              });
            });
            if (validation.duplicateKeys.length) {
              diagnostics.push({
                source: "combined",
                message: `${file.name}: duplicate line keys -> ${validation.duplicateKeys.slice(0, 5).join(", ")}`,
              });
            }
          }
          form.append("files", file);
        }
        if (diagnostics.length) {
          setCsvDiagnostics(diagnostics);
          throw new Error("CSV validation failed. Fix CSV diagnostics before proceeding.");
        }
      } else if (headerFile && lineFile) {
        const headerText = await headerFile.text();
        const lineText = await lineFile.text();
        const headerValidation = validateCsvSchema(headerText, "header");
        const lineValidation = validateCsvSchema(lineText, "line");
        const diagnostics: CsvDiagnostic[] = [];

        if (headerValidation.missingColumns.length) {
          diagnostics.push({
            source: "header",
            message: `${headerFile.name}: missing columns -> ${headerValidation.missingColumns.join(", ")}`,
          });
        }
        headerValidation.rowIssues.slice(0, 10).forEach((issue) => {
          diagnostics.push({
            source: "header",
            message: `${headerFile.name}: row ${issue.row} [${issue.field}] ${issue.message}`,
          });
        });
        if (headerValidation.duplicateKeys.length) {
          diagnostics.push({
            source: "header",
            message: `${headerFile.name}: duplicate document_id -> ${headerValidation.duplicateKeys.slice(0, 5).join(", ")}`,
          });
        }

        if (lineValidation.missingColumns.length) {
          diagnostics.push({
            source: "line",
            message: `${lineFile.name}: missing columns -> ${lineValidation.missingColumns.join(", ")}`,
          });
        }
        lineValidation.rowIssues.slice(0, 10).forEach((issue) => {
          diagnostics.push({
            source: "line",
            message: `${lineFile.name}: row ${issue.row} [${issue.field}] ${issue.message}`,
          });
        });
        if (lineValidation.duplicateKeys.length) {
          diagnostics.push({
            source: "line",
            message: `${lineFile.name}: duplicate (document_id,line_id) -> ${lineValidation.duplicateKeys.slice(0, 5).join(", ")}`,
          });
        }

        if (diagnostics.length) {
          setCsvDiagnostics(diagnostics);
          throw new Error("Header/line CSV validation failed. Fix CSV diagnostics before proceeding.");
        }

        const merged = mergeHeaderLineCsv(headerText, lineText);
        const mergedValidation = validateCsvSchema(merged, "combined");
        if (mergedValidation.missingColumns.length || mergedValidation.rowIssues.length || mergedValidation.duplicateKeys.length) {
          const mergedDiagnostics: CsvDiagnostic[] = [];
          if (mergedValidation.missingColumns.length) {
            mergedDiagnostics.push({
              source: "merged",
              message: `Merged CSV missing columns -> ${mergedValidation.missingColumns.join(", ")}`,
            });
          }
          mergedValidation.rowIssues.slice(0, 10).forEach((issue) => {
            mergedDiagnostics.push({
              source: "merged",
              message: `Merged row ${issue.row} [${issue.field}] ${issue.message}`,
            });
          });
          if (mergedValidation.duplicateKeys.length) {
            mergedDiagnostics.push({
              source: "merged",
              message: `Merged duplicate line keys -> ${mergedValidation.duplicateKeys.slice(0, 5).join(", ")}`,
            });
          }
          setCsvDiagnostics(mergedDiagnostics);
          throw new Error("Merged CSV validation failed. Fix CSV diagnostics before proceeding.");
        }

        form.append("files", new File([merged], "merged-header-line.csv", { type: "text/csv" }));
      }

      form.append("runDetermination", String(runDetermination));
      form.append("useSchematron", String(useSchematron));
      form.append("defaultSupplierCountry", defaultSupplierCountry);
      form.append("defaultTaxPoint", defaultTaxPoint);
      form.append("allowDegradedMode", String(allowDegradedMode));
      form.append("tolerance", tolerance);

      const res = await fetch("/api/vat-determination", { method: "POST", body: form });
      const body = (await res.json()) as VatWorkbenchResponse;
      if (!res.ok) throw new Error((body as { error?: string }).error || "Processing failed.");
      setResponse(body);
      const first = body.parsed[0]?.documentId ?? body.parsed[0]?.sourceFile ?? "";
      setSelectedDocId(first);
      if (body.parsed.length) {
        setIngestionConfirmedAt(new Date().toISOString());
      }
      setCurrentStep(runDetermination ? 2 : 1);
    } catch (error) {
      setResponse({ parsed: [], results: [], errors: [{ sourceFile: "request", error: (error as Error).message }] });
    } finally {
      setLoading(false);
    }
  }

  const canIngest = uploadMode === "single" ? singleFiles.length > 0 : !!headerFile && !!lineFile;
  const hasInvalidPreflight = preflightReports.some((report) => report.status === "invalid");
  const validCount = preflightReports.filter((report) => report.status === "valid").length;
  const invalidCount = preflightReports.filter((report) => report.status === "invalid").length;
  const receivedCount = preflightReports.filter((report) => report.status === "unknown").length;
  const totalRows = preflightReports.reduce((acc, report) => acc + report.rowCount, 0);
  const uploadState: UploadState = !preflightReports.length
    ? "idle"
    : hasInvalidPreflight
      ? "invalid"
      : validCount > 0
        ? "validated"
        : "received";

  function toggleIssuePanel(fileName: string) {
    setExpandedIssueFiles((prev) =>
      prev.includes(fileName) ? prev.filter((entry) => entry !== fileName) : [...prev, fileName],
    );
  }

  function removeUpload(fileName: string, fileType: PreflightReport["fileType"]) {
    if (fileType === "combined-csv" || fileType === "xml") {
      setSingleFiles((prev) => prev.filter((file) => file.name !== fileName));
      return;
    }
    if (fileType === "header-csv") {
      setHeaderFile(null);
      return;
    }
    if (fileType === "line-csv") {
      setLineFile(null);
    }
  }

  function downloadIssuesCsv(report: PreflightReport) {
    if (!report.issues.length) return;
    const lines = ["file,issue"];
    report.issues.forEach((issue) => {
      lines.push(`"${report.fileName.replace(/"/g, '""')}","${issue.replace(/"/g, '""')}"`);
    });
    downloadText(lines.join("\n"), `${report.fileName.replace(/\.csv$/i, "")}_issues.csv`);
  }

  const stepStatuses = React.useMemo<Record<Step, StepStatus>>(() => {
    const step0: StepStatus = !canIngest ? "Not started" : hasInvalidPreflight ? "Blocked" : response.parsed.length > 0 ? "Complete" : "Ready";
    const step1: StepStatus =
      response.parsed.length === 0 ? "Not started" : response.results.length > 0 ? "Complete" : "Ready";
    const hasResults = response.results.length > 0;
    const commonResultStatus: StepStatus = hasResults ? "Ready" : "Not started";
    return {
      0: step0,
      1: step1,
      2: hasResults && currentStep > 2 ? "Complete" : commonResultStatus,
      3: hasResults && currentStep > 3 ? "Complete" : commonResultStatus,
      4: hasResults && currentStep > 4 ? "Complete" : commonResultStatus,
      5: hasResults ? "Ready" : "Not started",
    };
  }, [canIngest, hasInvalidPreflight, response.parsed.length, response.results.length, currentStep]);

  const canGoPrev = currentStep > 0;
  const canGoNext = currentStep < 5 && (currentStep >= 2 ? response.results.length > 0 : true);

  async function handlePrimaryStepAction() {
    if (currentStep === 0) {
      await runPipeline(false);
      return;
    }
    if (currentStep === 1) {
      await runPipeline(true);
      return;
    }
    if (currentStep === 5 && response.results.length) {
      downloadJson(response.results, "vat-layered-results.json");
      return;
    }
    if (currentStep < 5 && canGoNext) {
      setCurrentStep((currentStep + 1) as Step);
    }
  }

  const primaryActionLabel =
    currentStep === 0
      ? hasInvalidPreflight
        ? "Fix file issues to continue"
        : "Preview Ingestion"
      : currentStep === 1
        ? "Confirm Upload and Run Checks"
        : currentStep === 5
          ? "Export JSON"
          : "Continue to Next Step";
  const primaryActionDisabled =
    loading ||
    (currentStep === 0 && (!canIngest || hasInvalidPreflight)) ||
    (currentStep === 1 && response.parsed.length === 0) ||
    (currentStep >= 2 && currentStep <= 4 && !canGoNext) ||
    (currentStep === 5 && !response.results.length);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">UAE VAT Determination Assurance Workbench</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Structured as 3 validation layers: PINT-AE compliance, consistency validation, and supportability scoring.
          </p>
        </div>
        {rulesPackMeta && (
          <div className="rounded-lg border bg-muted/20 px-3 py-2 text-xs">
            <p className="font-medium">{rulesPackMeta.name}</p>
            <p className="text-muted-foreground">
              v{rulesPackMeta.version} • {rulesPackMeta.jurisdiction}
            </p>
          </div>
        )}
      </div>

      <Card>
        <CardContent className="pt-4">
          <div className="grid gap-2 md:grid-cols-6">
            {STEPS.map((step) => (
              <button
                key={step.id}
                className={`rounded-lg border px-2 py-2 text-left text-xs ${currentStep === step.id ? "bg-primary text-primary-foreground" : "bg-background"}`}
                onClick={() => setCurrentStep(step.id)}
                type="button"
              >
                <p className="font-semibold">Step {step.id}</p>
                <p>{step.title}</p>
                <span
                  className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] ${
                    stepStatuses[step.id] === "Complete"
                      ? "bg-emerald-100 text-emerald-700"
                      : stepStatuses[step.id] === "Ready"
                        ? "bg-blue-100 text-blue-700"
                        : stepStatuses[step.id] === "Blocked"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-muted text-muted-foreground"
                  }`}
                >
                  {stepStatuses[step.id]}
                </span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {currentStep === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Step 0: Ingest Data</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-xl border bg-muted/20 p-3 text-sm">
              <p className="font-medium">Recommended flow</p>
              <p className="text-muted-foreground">1) Download template  2) Fill and upload  3) Preview ingestion  4) Confirm and run layer checks</p>
            </div>

            <div className="flex flex-wrap gap-2 text-sm">
              <button className={`rounded-lg border px-3 py-1.5 ${uploadMode === "single" ? "bg-primary text-primary-foreground" : ""}`} onClick={() => setUploadMode("single")}>Single file upload</button>
              <button className={`rounded-lg border px-3 py-1.5 ${uploadMode === "separate" ? "bg-primary text-primary-foreground" : ""}`} onClick={() => setUploadMode("separate")}>Separate header + line CSV</button>
            </div>

            {uploadMode === "single" ? (
              <label
                className={`block cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition hover:bg-muted/40 ${
                  uploadState === "validated"
                    ? "border-emerald-300 bg-emerald-50/50"
                    : uploadState === "invalid"
                      ? "border-rose-300 bg-rose-50/50"
                      : uploadState === "received"
                        ? "border-blue-300 bg-blue-50/40"
                        : "border-border"
                }`}
              >
                <Upload className="mx-auto mb-2 h-6 w-6 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Upload XML or combined CSV files</p>
                <p className="mt-1 text-xs text-muted-foreground">Accepted formats: .xml, combined .csv</p>
                <input className="sr-only" type="file" multiple accept=".xml,.csv,text/csv,text/xml,application/xml" onChange={(e) => setSingleFiles(Array.from(e.target.files ?? []))} />
              </label>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                <label className="block cursor-pointer rounded-xl border-2 border-dashed p-4 text-center">
                  <p className="text-sm text-muted-foreground">Upload Header CSV</p>
                  <input className="mt-2 block w-full text-xs" type="file" accept=".csv,text/csv" onChange={(e) => setHeaderFile(e.target.files?.[0] ?? null)} />
                </label>
                <label className="block cursor-pointer rounded-xl border-2 border-dashed p-4 text-center">
                  <p className="text-sm text-muted-foreground">Upload Line CSV</p>
                  <input className="mt-2 block w-full text-xs" type="file" accept=".csv,text/csv" onChange={(e) => setLineFile(e.target.files?.[0] ?? null)} />
                </label>
              </div>
            )}

            {uploadMode === "single" && !!singleFiles.length && (
              <div className="rounded-xl border p-3 text-sm">
                <p className="mb-2 font-medium">Selected files</p>
                <div className="space-y-1">
                  {singleFiles.map((file) => (
                    <p key={`${file.name}-${file.size}`} className="text-muted-foreground">
                      {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
                    </p>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button className="rounded-lg border px-3 py-1.5 text-sm" onClick={() => downloadText(buildCombinedTemplate(), "pintae_combined_template.csv")}>Download PINT-AE combined template</button>
              <button className="rounded-lg border px-3 py-1.5 text-sm" onClick={() => downloadText(buildHeaderTemplate(), "pintae_header_template.csv")}>Download PINT-AE header template</button>
              <button className="rounded-lg border px-3 py-1.5 text-sm" onClick={() => downloadText(buildLineTemplate(), "pintae_line_template.csv")}>Download PINT-AE line template</button>
              <a className="rounded-lg border px-3 py-1.5 text-sm" href="/app/sample-generator">Open sample CSV generator</a>
            </div>
            <p className="text-xs text-muted-foreground">
              Templates mirror canonical PINT-AE ingest fields used by this workbench (header + line tax facts).
            </p>

            {!!preflightReports.length && (
              <div className="rounded-xl border p-3">
                <p className="mb-2 text-sm font-medium">Upload pre-check</p>
                <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full border bg-muted/20 px-2 py-1">Files: {preflightReports.length}</span>
                  <span className="rounded-full border bg-muted/20 px-2 py-1">Rows: {totalRows}</span>
                  <span className="rounded-full border bg-emerald-50 px-2 py-1 text-emerald-700">Valid: {validCount}</span>
                  <span className="rounded-full border bg-rose-50 px-2 py-1 text-rose-700">Invalid: {invalidCount}</span>
                  <span className="rounded-full border bg-blue-50 px-2 py-1 text-blue-700">Received: {receivedCount}</span>
                  {lastPrecheckAt && (
                    <span className="rounded-full border bg-muted/20 px-2 py-1">
                      Last checked: {new Date(lastPrecheckAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>
                <div className="space-y-2">
                  {preflightReports.map((report) => (
                    <div className="rounded-lg border bg-muted/20 p-2 text-sm" key={`${report.fileName}-${report.fileType}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{report.fileName}</span>
                        <span className="rounded-full border px-2 py-0.5 text-xs">{report.fileType}</span>
                        {report.fileType !== "xml" && <span className="text-xs text-muted-foreground">{report.rowCount} rows</span>}
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs ${
                            report.status === "valid"
                              ? "bg-emerald-100 text-emerald-700"
                              : report.status === "invalid"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {report.status === "valid" ? "Schema valid" : report.status === "invalid" ? "Schema invalid" : "Schema not checked"}
                        </span>
                        <button className="rounded-md border px-2 py-0.5 text-xs" onClick={() => removeUpload(report.fileName, report.fileType)} type="button">
                          Remove
                        </button>
                        {!!report.issues.length && (
                          <>
                            <button className="rounded-md border px-2 py-0.5 text-xs" onClick={() => toggleIssuePanel(report.fileName)} type="button">
                              {expandedIssueFiles.includes(report.fileName) ? "Hide issues" : "View issues"}
                            </button>
                            <button className="rounded-md border px-2 py-0.5 text-xs" onClick={() => downloadIssuesCsv(report)} type="button">
                              Download issue report
                            </button>
                          </>
                        )}
                      </div>
                      {!!report.issues.length && expandedIssueFiles.includes(report.fileName) && (
                        <div className="mt-1 space-y-1">
                          {report.issues.slice(0, 10).map((issue) => (
                            <p className="text-xs text-rose-700" key={`${report.fileName}-${issue}`}>
                              {issue}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-xl border p-3">
              <button className="mb-2 inline-flex rounded-md border px-2 py-1 text-xs" onClick={() => setShowAdvanced((prev) => !prev)} type="button">
                {showAdvanced ? "Hide advanced options" : "Show advanced options"}
              </button>
              {showAdvanced && (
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
              )}
              {!showAdvanced && (
                <p className="text-xs text-muted-foreground">
                  Defaults & assumptions are fallback controls for missing evidence (country fallback, tax point, tolerance, and degraded-mode behavior).
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" checked={useSchematron} onChange={(e) => setUseSchematron(e.target.checked)} />
                Use PINT-AE Schematron rules
              </label>
              <button className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60" disabled={loading || !canIngest || hasInvalidPreflight} onClick={() => void runPipeline(false)}>
                {hasInvalidPreflight ? "Fix file issues to continue" : "Preview Ingestion"}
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

            {!!csvDiagnostics.length && (
              <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                <p className="text-sm font-medium text-amber-800">CSV validation diagnostics</p>
                {csvDiagnostics.map((entry, index) => (
                  <p className="text-sm text-amber-700" key={`${entry.source}-${entry.message}-${index}`}>
                    <span className="font-medium">{entry.source}: </span>
                    {entry.message}
                  </p>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {currentStep === 1 && (
        <Card>
          <CardHeader><CardTitle>Step 1: Verify Upload</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-lg border bg-muted/20 p-3 text-sm"><p className="font-medium">Documents detected</p><p className="text-2xl font-semibold">{response.parsed.length}</p></div>
              <div className="rounded-lg border bg-muted/20 p-3 text-sm"><p className="font-medium">Total lines parsed</p><p className="text-2xl font-semibold">{response.parsed.reduce((acc, doc) => acc + doc.lines.length, 0)}</p></div>
              <div className="rounded-lg border bg-muted/20 p-3 text-sm"><p className="font-medium">Parse errors</p><p className="text-2xl font-semibold">{response.errors.length}</p></div>
            </div>

            {!!ingestionConfirmedAt && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm">
                <p className="font-medium text-emerald-800">Ingestion confirmed</p>
                <p className="text-emerald-700">
                  Confirmed at {new Date(ingestionConfirmedAt).toLocaleString()} • Documents: {response.parsed.length} • Lines:{" "}
                  {response.parsed.reduce((acc, doc) => acc + doc.lines.length, 0)}
                </p>
              </div>
            )}

            <div className="overflow-auto rounded-xl border">
              <table className="w-full min-w-[700px] text-sm">
                <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="px-3 py-2">Document</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Supplier</th><th className="px-3 py-2">Buyer</th><th className="px-3 py-2">Lines</th></tr></thead>
                <tbody>
                  {response.parsed.map((doc) => {
                    const docId = doc.documentId ?? doc.sourceFile ?? "";
                    return (
                      <tr key={docId} className={`cursor-pointer border-t ${selectedDocId === docId ? "bg-muted/40" : ""}`} onClick={() => setSelectedDocId(docId)}>
                        <td className="px-3 py-2">{docId}</td><td className="px-3 py-2">{doc.documentType}</td><td className="px-3 py-2">{doc.supplierCountry ?? "-"}</td><td className="px-3 py-2">{doc.buyerCountry ?? "-"}</td><td className="px-3 py-2">{doc.lines.length}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {selectedParsed?.lines[0] && (
              <div className="rounded-xl border p-3 text-sm">
                <p className="mb-2 font-medium">Sample line preview ({selectedParsed.lines[0].lineId})</p>
                <p>Description: {selectedParsed.lines[0].description || "-"}</p>
                <p>Declared category: {selectedParsed.lines[0].declaredCategoryCode || "-"}</p>
                <p>Tax percent: {selectedParsed.lines[0].taxPercent ?? "-"}</p>
                <p>Tax amount: {selectedParsed.lines[0].taxAmount ?? "-"}</p>
              </div>
            )}

            <div className="flex gap-2">
              <button className="rounded-lg border px-3 py-2 text-sm" onClick={() => setCurrentStep(0)}>Back to ingest</button>
              <button className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60" disabled={loading || response.parsed.length === 0} onClick={() => void runPipeline(true)}>Confirm and run layer checks</button>
            </div>

            {!!csvDiagnostics.length && (
              <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                <p className="text-sm font-medium text-amber-800">CSV diagnostics (fix before confirmation)</p>
                {csvDiagnostics.map((entry, index) => (
                  <p className="text-sm text-amber-700" key={`${entry.source}-${index}`}>
                    <span className="font-medium">{entry.source}: </span>
                    {entry.message}
                  </p>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {[2, 3, 4, 5].includes(currentStep) && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><FileCode2 className="h-4 w-4" />Parsed Transactions Work Queue</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-2"><Filter className="h-4 w-4 text-muted-foreground" /><select className="rounded-md border px-2 py-1 text-sm" value={queueFilter} onChange={(e) => setQueueFilter(e.target.value as QueueFilter)}><option value="all">All</option><option value="blocked">Blocked only</option><option value="degraded">Degraded only</option><option value="low-confidence">Low confidence</option></select></div>
              <div className="overflow-auto"><table className="w-full min-w-[760px] text-sm"><thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="px-3 py-2">Document</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Confidence</th><th className="px-3 py-2">Scenario</th><th className="px-3 py-2">Top Issue</th></tr></thead><tbody>{filteredQueue.map((row) => (<tr key={row.documentId} className={`cursor-pointer border-t ${selectedDocId === row.documentId ? "bg-muted/40" : ""}`} onClick={() => setSelectedDocId(row.documentId)}><td className="px-3 py-2">{row.documentId}</td><td className="px-3 py-2">{row.status}</td><td className="px-3 py-2">{row.confidence}</td><td className="px-3 py-2">{row.scenario}</td><td className="px-3 py-2">{row.topIssue}</td></tr>))}</tbody></table></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Run Controls</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>Selected document: <span className="font-medium">{selectedDocId || "-"}</span></p>
              <p>Parsed lines: <span className="font-medium">{selectedParsed?.lines.length ?? 0}</span></p>
              <p>Determination lines: <span className="font-medium">{selectedItem?.lineResults.length ?? 0}</span></p>
              <div className="flex flex-wrap gap-2">
                <button className="rounded-lg border px-3 py-1.5 text-sm" onClick={() => setCurrentStep(1)}>Back to verify</button>
                <button className="rounded-lg border px-3 py-1.5 text-sm" onClick={() => setCurrentStep(5)} disabled={!response.results.length}>Open detailed analysis</button>
                <button className="rounded-lg border px-3 py-1.5 text-sm" onClick={() => downloadJson(response.results, "vat-layered-results.json")} disabled={!response.results.length}>Export JSON</button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {currentStep === 2 && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" />Layer 1: PINT-AE Compliance (Schematron + structure)</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {!selectedItem && <p className="text-sm text-muted-foreground">Select a transaction from the work queue.</p>}
            {selectedItem && (<><p className="text-sm text-muted-foreground">This layer checks schema/mandatory/conditional rules before VAT logic confidence is assessed.</p><div className="space-y-2">{complianceIssues.length === 0 ? (<p className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" />No compliance issues detected.</p>) : (complianceIssues.map((issue, index) => (<div key={`${issue.id}-${index}`} className="rounded-lg border bg-card p-2 text-sm"><p className="font-medium">[{issue.severity.toUpperCase()}] {issue.ruleId}</p><p className="text-muted-foreground">{issue.message}</p></div>)))}</div></>)}
          </CardContent>
        </Card>
      )}

      {currentStep === 3 && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Sigma className="h-4 w-4" />Layer 2: Consistency Validation</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {!selectedItem && <p className="text-sm text-muted-foreground">Select a transaction to view line determination.</p>}
            {selectedItem && (
              <>
                <p className="text-sm text-muted-foreground">Math checks, category/rate coherence, and contradictions are evaluated here.</p>
                {consistencyIssues.length === 0 ? (
                  <p className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" />No consistency issues detected.</p>
                ) : (
                  <div className="space-y-2">
                    {consistencyIssues.map((issue, index) => (
                      <div key={`${issue.id}-${index}`} className="rounded-lg border bg-card p-2 text-sm">
                        <p className="font-medium">[{issue.severity.toUpperCase()}] {issue.ruleId}</p>
                        <p className="text-muted-foreground">{issue.message}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-xl border">
                  <div className="border-b px-3 py-2">
                    <p className="text-sm font-medium">Line Determination</p>
                  </div>
                  {selectedItem.lineResults.length === 0 ? (
                    <p className="px-3 py-4 text-sm text-muted-foreground">No line-level determinations are available for this transaction.</p>
                  ) : (
                    <div className="overflow-auto">
                      <table className="w-full min-w-[780px] text-sm">
                        <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                          <tr>
                            <th className="px-3 py-2">Line</th>
                            <th className="px-3 py-2">Description</th>
                            <th className="px-3 py-2">Declared</th>
                            <th className="px-3 py-2">Expected</th>
                            <th className="px-3 py-2">Declared Rate</th>
                            <th className="px-3 py-2">Expected Rate</th>
                            <th className="px-3 py-2">Issues</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedItem.lineResults.map((line) => (
                            <tr className="border-t" key={line.lineId}>
                              <td className="px-3 py-2">{line.lineId}</td>
                              <td className="px-3 py-2">{line.description}</td>
                              <td className="px-3 py-2">{line.declaredCategory || "-"}</td>
                              <td className="px-3 py-2">{line.expectedCategory}</td>
                              <td className="px-3 py-2">{line.declaredVatRate}%</td>
                              <td className="px-3 py-2">{line.expectedVatRate}%</td>
                              <td className="px-3 py-2">{line.issues.length}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {currentStep === 4 && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><FileWarning className="h-4 w-4" />Layer 3: Supportability Scoring</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {!selectedItem && <p className="text-sm text-muted-foreground">Select a transaction from the work queue.</p>}
            {selectedItem && (<><p className="text-sm">Supportability confidence: <span className="font-medium">{selectedItem.confidence}</span></p>{supportabilityMissing.length === 0 ? (<p className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" />Payload appears sufficiently supported for declared treatment.</p>) : (<div className="space-y-2"><p className="text-sm font-medium">What is missing / needs client clarification:</p>{supportabilityMissing.map((issue, index) => (<div key={`${issue.id}-${index}`} className="rounded-lg border bg-card p-2 text-sm"><p className="font-medium">{issue.ruleId}</p><p className="text-muted-foreground">{issue.message}</p></div>))}</div>)}</>)}
          </CardContent>
        </Card>
      )}

      {currentStep === 5 && (
        <Card>
          <CardHeader><CardTitle>Summary</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {!selectedItem && <p className="text-sm text-muted-foreground">Select a transaction from the work queue.</p>}
            {selectedItem && (
              <>
                <div className="rounded-xl border bg-muted/20 p-3">
                  <p className="text-sm font-medium">Business verdict</p>
                  <p className="text-lg font-semibold">
                    {selectedItem.status === "OK" ? "Pass" : selectedItem.status === "DEGRADED" ? "Needs review" : "Blocked"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    This transaction is classified as <span className="font-medium">{selectedItem.scenario.replaceAll("_", " ")}</span> with{" "}
                    <span className="font-medium">{selectedItem.confidence}</span> supportability confidence.
                  </p>
                </div>

                <div className="grid gap-3 md:grid-cols-4">
                  <div className="rounded-lg border p-3 text-sm"><p className="text-muted-foreground">Overall status</p><p className="font-semibold">{selectedItem.status}</p></div>
                  <div className="rounded-lg border p-3 text-sm"><p className="text-muted-foreground">Support score</p><p className="font-semibold">{selectedItem.raw.score.total}</p></div>
                  <div className="rounded-lg border p-3 text-sm"><p className="text-muted-foreground">Confidence</p><p className="font-semibold">{selectedItem.confidence}</p></div>
                  <div className="rounded-lg border p-3 text-sm"><p className="text-muted-foreground">Likely VAT pattern</p><p className="font-semibold">{selectedItem.scenario.replaceAll("_", " ")}</p></div>
                </div>

                <div className="rounded-xl border p-3 text-sm">
                  <p className="font-medium">Top actions</p>
                  {summaryActions.length === 0 ? (
                    <p className="text-muted-foreground">No action required.</p>
                  ) : (
                    <div className="mt-2 space-y-1">
                      {summaryActions.map(([action, count]) => (
                        <p key={`${action}-${count}`} className="text-muted-foreground">
                          {action} ({count} document{count > 1 ? "s" : ""})
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border p-3 text-sm">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">Consolidated diagnostics</p>
                    <div className="flex items-center gap-2">
                      <select className="rounded-md border px-2 py-1 text-sm" value={summaryFilter} onChange={(e) => setSummaryFilter(e.target.value as "all" | "failures" | "warnings" | "low-confidence")}>
                        <option value="all">All</option>
                        <option value="failures">Failures only</option>
                        <option value="warnings">Warnings only</option>
                        <option value="low-confidence">Low confidence</option>
                      </select>
                      <button className="rounded-lg border px-3 py-1.5 text-sm" onClick={() => downloadConsolidatedCsv(filteredConsolidatedRows)} type="button" disabled={!filteredConsolidatedRows.length}>
                        Export summary CSV
                      </button>
                    </div>
                  </div>
                  <div className="overflow-auto rounded-lg border">
                    <table className="w-full min-w-[1100px] text-sm">
                      <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Document</th>
                          <th className="px-3 py-2">Step 1 Parse</th>
                          <th className="px-3 py-2">Step 2 Compliance</th>
                          <th className="px-3 py-2">Step 3 Consistency</th>
                          <th className="px-3 py-2">Step 4 Supportability</th>
                          <th className="px-3 py-2">Overall</th>
                          <th className="px-3 py-2">Confidence</th>
                          <th className="px-3 py-2">Top issue</th>
                          <th className="px-3 py-2">Recommended action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredConsolidatedRows.map((row) => (
                          <tr className="border-t" key={row.documentId}>
                            <td className="px-3 py-2">{row.documentId}</td>
                            <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs ${stateTone(row.step1Parse)}`}>{row.step1Parse}</span></td>
                            <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs ${stateTone(row.step2Compliance)}`}>{row.step2Compliance}</span></td>
                            <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs ${stateTone(row.step3Consistency)}`}>{row.step3Consistency}</span></td>
                            <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs ${stateTone(row.step4Supportability)}`}>{row.step4Supportability}</span></td>
                            <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs ${stateTone(row.overall)}`}>{row.overall}</span></td>
                            <td className="px-3 py-2">{row.confidence}</td>
                            <td className="px-3 py-2">{row.topIssue}</td>
                            <td className="px-3 py-2">{row.recommendedAction}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rounded-xl border p-3 text-sm">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">Detailed analysis</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        className="rounded-md border px-2 py-1 text-sm"
                        placeholder="Search document, issue, action"
                        value={analysisSearch}
                        onChange={(e) => setAnalysisSearch(e.target.value)}
                      />
                      <select
                        className="rounded-md border px-2 py-1 text-sm"
                        value={analysisStatusFilter}
                        onChange={(e) => setAnalysisStatusFilter(e.target.value as "all" | "pass" | "warn" | "fail")}
                      >
                        <option value="all">All outcomes</option>
                        <option value="pass">Pass only</option>
                        <option value="warn">Warn only</option>
                        <option value="fail">Fail only</option>
                      </select>
                    </div>
                  </div>

                  <div className="mb-3 flex flex-wrap gap-2">
                    <button className={`rounded-lg border px-3 py-1.5 text-sm ${analysisTab === "documents" ? "bg-primary text-primary-foreground" : ""}`} onClick={() => setAnalysisTab("documents")} type="button">Document outcomes</button>
                    <button className={`rounded-lg border px-3 py-1.5 text-sm ${analysisTab === "lines" ? "bg-primary text-primary-foreground" : ""}`} onClick={() => setAnalysisTab("lines")} type="button">Line outcomes</button>
                    <button className={`rounded-lg border px-3 py-1.5 text-sm ${analysisTab === "issues" ? "bg-primary text-primary-foreground" : ""}`} onClick={() => setAnalysisTab("issues")} type="button">Issue diagnostics</button>
                  </div>

                  {analysisTab === "documents" && (
                    <div className="overflow-auto rounded-lg border">
                      <table className="w-full min-w-[980px] text-sm">
                        <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                          <tr>
                            <th className="px-3 py-2">Document</th>
                            <th className="px-3 py-2">Overall</th>
                            <th className="px-3 py-2">Confidence</th>
                            <th className="px-3 py-2">Step 1</th>
                            <th className="px-3 py-2">Step 2</th>
                            <th className="px-3 py-2">Step 3</th>
                            <th className="px-3 py-2">Step 4</th>
                            <th className="px-3 py-2">Top issue</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analysisRows.map((row) => (
                            <tr className="cursor-pointer border-t" key={row.documentId} onClick={() => setSelectedDocId(row.documentId)}>
                              <td className="px-3 py-2">{row.documentId}</td>
                              <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs ${stateTone(row.overall)}`}>{row.overall}</span></td>
                              <td className="px-3 py-2">{row.confidence}</td>
                              <td className="px-3 py-2">{row.step1Parse}</td>
                              <td className="px-3 py-2">{row.step2Compliance}</td>
                              <td className="px-3 py-2">{row.step3Consistency}</td>
                              <td className="px-3 py-2">{row.step4Supportability}</td>
                              <td className="px-3 py-2">{row.topIssue}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {analysisTab === "lines" && (
                    <div className="space-y-2">
                      <p className="text-xs text-muted-foreground">
                        Selected document: <span className="font-medium">{selectedDetailedResult?.documentId ?? "-"}</span>
                      </p>
                      <div className="overflow-auto rounded-lg border">
                        <table className="w-full min-w-[980px] text-sm">
                          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                            <tr>
                              <th className="px-3 py-2">Line</th>
                              <th className="px-3 py-2">Description</th>
                              <th className="px-3 py-2">Declared category</th>
                              <th className="px-3 py-2">Expected category</th>
                              <th className="px-3 py-2">Declared rate</th>
                              <th className="px-3 py-2">Expected rate</th>
                              <th className="px-3 py-2">Issues</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(selectedDetailedResult?.lines ?? []).map((line) => (
                              <tr className="border-t" key={line.lineId}>
                                <td className="px-3 py-2">{line.lineId}</td>
                                <td className="px-3 py-2">{line.description || "-"}</td>
                                <td className="px-3 py-2">{line.declaredCategory || "-"}</td>
                                <td className="px-3 py-2">{line.expectedCategory}</td>
                                <td className="px-3 py-2">{line.vatRate}%</td>
                                <td className="px-3 py-2">{line.expectedCategory === "STANDARD_5" || line.expectedCategory === "REVERSE_CHARGE" ? "5%" : "0%"}</td>
                                <td className="px-3 py-2">{line.issues.length}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {analysisTab === "issues" && (
                    <div className="space-y-2">
                      <p className="text-xs text-muted-foreground">
                        Selected document: <span className="font-medium">{selectedDetailedResult?.documentId ?? "-"}</span>
                      </p>
                      <div className="overflow-auto rounded-lg border">
                        <table className="w-full min-w-[980px] text-sm">
                          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                            <tr>
                              <th className="px-3 py-2">Severity</th>
                              <th className="px-3 py-2">Source</th>
                              <th className="px-3 py-2">Rule</th>
                              <th className="px-3 py-2">Line</th>
                              <th className="px-3 py-2">Diagnostic</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(selectedDetailedResult?.issues ?? []).map((issue, index) => (
                              <tr className="border-t" key={`${issue.id}-${index}`}>
                                <td className="px-3 py-2">{issue.severity}</td>
                                <td className="px-3 py-2">{issue.source}</td>
                                <td className="px-3 py-2">{issue.ruleId}</td>
                                <td className="px-3 py-2">{issue.lineId ?? "-"}</td>
                                <td className="px-3 py-2">{issue.message}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border bg-muted/20 p-3 text-sm">
                  <p className="font-medium">Technical trace (optional)</p>
                  <div className="mt-2 max-h-48 space-y-2 overflow-auto">
                    {selectedItem.trace.map((trace, index) => (
                      <div key={`${trace.ruleId}-${index}`} className="rounded-lg border bg-card p-2 text-xs">
                        <p className="font-medium">{index + 1}. {trace.ruleId} {trace.status === "fail" ? "(fail)" : "(pass)"}</p>
                        <p className="text-muted-foreground">{trace.reason}</p>
                        {trace.fixAction && <p className="text-amber-700">Fix: {trace.fixAction}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      <div className="sticky bottom-3 z-20 rounded-xl border bg-card/95 p-3 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm">
            <p className="font-medium">Workflow Navigation</p>
            <p className="text-xs text-muted-foreground">
              Current: Step {currentStep} ({STEPS[currentStep].title}) • Status: {stepStatuses[currentStep]}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="rounded-lg border px-3 py-2 text-sm disabled:opacity-60"
              disabled={!canGoPrev}
              onClick={() => canGoPrev && setCurrentStep((currentStep - 1) as Step)}
              type="button"
            >
              Previous
            </button>
            <button
              className="rounded-lg border px-3 py-2 text-sm disabled:opacity-60"
              disabled={!canGoNext}
              onClick={() => canGoNext && setCurrentStep((currentStep + 1) as Step)}
              type="button"
            >
              Next
            </button>
            <button
              className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60"
              disabled={primaryActionDisabled}
              onClick={() => void handlePrimaryStepAction()}
              type="button"
            >
              {primaryActionLabel}
            </button>
          </div>
        </div>
      </div>

      {selectedItem && !hasLineResults(selectedItem.raw) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-700">Missing line results in adapter payload for {selectedItem.documentId}. Confirm backend response shape.</div>
      )}

      {!!diagnostics.length && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-700">
          <p className="font-medium">Diagnostics</p>
          {diagnostics.map((item) => (<p key={item}>{item}</p>))}
        </div>
      )}

      {process.env.NODE_ENV !== "production" && (
        <Card>
          <CardHeader><CardTitle>Debug Panel (dev only)</CardTitle></CardHeader>
          <CardContent className="grid gap-2 text-xs md:grid-cols-2">
            <p>selectedDocumentId: {selectedDocId || "(none)"}</p>
            <p>parsedLinesCount: {selectedParsed?.lines.length ?? 0}</p>
            <p>determinationLineResultsCount: {selectedItem?.lineResults.length ?? 0}</p>
            <p>activeFilters: {JSON.stringify({ queueFilter, currentStep, uploadMode })}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

