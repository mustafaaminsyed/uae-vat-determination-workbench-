import type {
  ConfidenceLabel,
  Issue,
  UiLineResult,
  UiWorkbenchResult,
  VatWorkbenchResponse,
  VatWorkbenchResult,
} from "@/src/features/vat-determination/types";

function lineConfidence(issues: Issue[]): ConfidenceLabel {
  const critical = issues.filter((issue) => issue.severity === "critical").length;
  const major = issues.filter((issue) => issue.severity === "major").length;
  if (critical > 0) return "Low";
  if (major > 0) return "Medium";
  return "High";
}

export function hasLineResults(result: VatWorkbenchResult): boolean {
  return Array.isArray(result.lines);
}

export function adaptLineResults(result: VatWorkbenchResult): UiLineResult[] {
  if (!hasLineResults(result)) return [];
  return result.lines.map((line) => ({
    lineId: line.lineId,
    description: line.description || "No description",
    declaredVatRate: line.vatRate,
    expectedVatRate: line.expectedCategory === "STANDARD_5" || line.expectedCategory === "REVERSE_CHARGE" ? 5 : 0,
    issues: line.issues,
    confidence: lineConfidence(line.issues),
    declaredCategory: line.declaredCategory,
    expectedCategory: line.expectedCategory,
  }));
}

export function adaptWorkbenchResponse(response: VatWorkbenchResponse): { items: UiWorkbenchResult[]; diagnostics: string[] } {
  const diagnostics: string[] = [];
  const items = response.results.map((result) => {
    if (!hasLineResults(result)) {
      diagnostics.push(`Missing line results for ${result.documentId}`);
    }
    const lineResults = adaptLineResults(result);
    const status = result.pipeline?.sufficiency.status ?? "DEGRADED";
    return {
      sourceFile: result.sourceFile,
      documentId: result.documentId,
      status,
      scenario: result.pipeline?.classification.scenario ?? "UNKNOWN_SCENARIO",
      confidence: result.score.confidence,
      topIssue: result.issues[0]?.message ?? "No issues",
      lineResults,
      header: result.header,
      trace: result.trace,
      raw: result,
    };
  });
  return { items, diagnostics };
}
