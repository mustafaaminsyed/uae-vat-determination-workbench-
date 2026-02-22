import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { loadValidationCatalog } from "@/src/features/vat-determination/rule-catalog";

const flow = [
  "Upload & Pre-check",
  "Parse + Normalize",
  "Stage 1: PINT-AE Compliance",
  "Stage 2: Consistency Validation",
  "Stage 3: Supportability Scoring",
  "Summary + Detailed Analysis",
];

const stages = [
  {
    id: "Stage 1",
    title: "PINT-AE Compliance",
    purpose: "Check if the uploaded payload structure and mandatory fields are valid before VAT logic is assessed.",
    checks: [
      "Document format and required UBL nodes",
      "Mandatory buyer/supplier identifiers",
      "Conditional fields required by PINT-AE rule contexts",
    ],
    outcomes: [
      "Pass: Structure is valid and core required fields are present.",
      "Warn: Payload accepted but some non-critical fields are missing.",
      "Fail: Core structural/mandatory checks failed and document is blocked.",
    ],
    fixes: [
      "Re-export source invoice from ERP using PINT-AE-aligned mapping.",
      "Populate missing mandatory party identifiers and tax fields.",
      "Re-upload after template validation pre-check passes.",
    ],
    fields: ["document_type", "supplier_country", "supplier_trn", "buyer_country", "buyer_trn", "invoice_date"],
  },
  {
    id: "Stage 2",
    title: "Consistency Validation",
    purpose: "Validate declared VAT category, tax percent, and tax amounts for internal coherence.",
    checks: [
      "Category-rate coherence (e.g., S => 5%, Z/E/O => 0%)",
      "Arithmetic consistency (tax ~= taxable * rate within tolerance)",
      "Contradictions (e.g., RCM with AE supplier or missing buyer TRN)",
    ],
    outcomes: [
      "Pass: Declarations are internally consistent.",
      "Warn: Partial contradictions or missing supporting indicators.",
      "Fail: Critical inconsistencies likely invalidate determination.",
    ],
    fixes: [
      "Correct tax category/rate at source document level.",
      "Verify tax amount math and rounding tolerance assumptions.",
      "Provide missing party or location evidence for special treatments.",
    ],
    fields: ["tax_category_code", "tax_percent", "taxable_amount", "tax_amount", "ship_to_country"],
  },
  {
    id: "Stage 3",
    title: "Supportability Scoring",
    purpose: "Assess whether available evidence is sufficient to support declared VAT treatment with confidence.",
    checks: [
      "Evidence completeness for special treatments (Z/E/O/RCM)",
      "Missing-field impact on confidence label",
      "Overall risk weighting into final support score",
    ],
    outcomes: [
      "Pass: Sufficient evidence, high confidence.",
      "Warn: Determination possible but evidence gaps remain.",
      "Fail: Supportability blocked; user clarification required.",
    ],
    fixes: [
      "Collect missing exemption/export/supporting evidence fields.",
      "Confirm ambiguous scenarios with finance/tax owner.",
      "Re-run with updated payload and compare summary diagnostics.",
    ],
    fields: ["tax_exemption_code", "ship_to_country", "buyer_trn", "supplier_country", "scenario classification drivers"],
  },
];

const glossary = [
  ["Supportability", "How well the payload evidence supports the declared VAT treatment."],
  ["Consistency", "Whether category, rate, and amounts align mathematically and logically."],
  ["Reverse charge (RCM)", "Tax treatment where recipient self-accounts VAT based on transaction context."],
  ["Out-of-scope", "Transaction indicators suggest VAT does not apply within UAE scope gates."],
  ["Confidence label", "High/Medium/Low indicator of evidence quality and contradiction risk."],
];

export default async function ValidationGuidePage() {
  const catalog = await loadValidationCatalog();

  return (
    <div className="max-w-full space-y-5 overflow-x-hidden">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Validation Guide</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Plain-language and technical walkthrough of how checks run at each stage and how to resolve issues.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Workbench Flow Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 lg:grid-cols-6">
            {flow.map((step, idx) => (
              <div className="rounded-lg border bg-muted/20 p-2 text-xs" key={step}>
                <p className="font-medium">{idx + 1}</p>
                <p className="text-muted-foreground">{step}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Coverage Snapshot</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm md:grid-cols-4">
          <div className="rounded-lg border p-3"><p className="text-muted-foreground">Total checks listed</p><p className="text-2xl font-semibold">{catalog.counts.total}</p></div>
          <div className="rounded-lg border p-3"><p className="text-muted-foreground">Core pipeline checks</p><p className="text-2xl font-semibold">{catalog.counts.pipeline}</p></div>
          <div className="rounded-lg border p-3"><p className="text-muted-foreground">Rules pack checks</p><p className="text-2xl font-semibold">{catalog.counts.rulesPack}</p></div>
          <div className="rounded-lg border p-3"><p className="text-muted-foreground">Schematron asserts</p><p className="text-2xl font-semibold">{catalog.counts.schematron}</p></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>How to use this guide</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          This page now lists the complete validation catalog loaded from engine checks, rules pack, and schematron assertions. Use it to trace what is enforced and why outcomes are produced.
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        {stages.map((stage) => (
          <Card key={stage.id}>
            <CardHeader>
              <CardTitle className="text-lg">{stage.id}: {stage.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="font-medium">Purpose</p>
                <p className="text-muted-foreground">{stage.purpose}</p>
              </div>
              <div>
                <p className="font-medium">What we check</p>
                <ul className="list-disc pl-4 text-muted-foreground">
                  {stage.checks.map((check) => (
                    <li key={check}>{check}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-medium">Possible outcomes</p>
                <ul className="list-disc pl-4 text-muted-foreground">
                  {stage.outcomes.map((outcome) => (
                    <li key={outcome}>{outcome}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-medium">Typical fixes</p>
                <ul className="list-disc pl-4 text-muted-foreground">
                  {stage.fixes.map((fix) => (
                    <li key={fix}>{fix}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-medium">Fields used</p>
                <p className="text-muted-foreground">{stage.fields.join(", ")}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Detailed Technical Validation Steps (Exhaustive Catalog)</CardTitle>
        </CardHeader>
        <CardContent className="min-w-0">
          <div className="relative w-full overflow-hidden rounded-lg border">
          <div className="max-h-[70vh] w-full overflow-auto [scrollbar-gutter:stable]">
          <table className="w-full min-w-[1400px] table-fixed text-sm">
            <colgroup>
              <col className="w-[120px]" />
              <col className="w-[180px]" />
              <col className="w-[160px]" />
              <col className="w-[130px]" />
              <col className="w-[340px]" />
              <col className="w-[240px]" />
              <col className="w-[240px]" />
            </colgroup>
            <thead className="text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="sticky top-0 z-30 border-b border-r bg-muted px-3 py-2 whitespace-nowrap md:sticky md:left-0">Source</th>
                <th className="sticky top-0 z-30 border-b border-r bg-muted px-3 py-2 whitespace-nowrap md:sticky md:left-[120px]">Stage</th>
                <th className="sticky top-0 z-30 border-b border-r bg-muted px-3 py-2 whitespace-nowrap md:sticky md:left-[300px]">Rule ID</th>
                <th className="sticky top-0 z-20 border-b bg-muted px-3 py-2 whitespace-nowrap">Severity</th>
                <th className="sticky top-0 z-20 border-b bg-muted px-3 py-2 whitespace-nowrap">Validation logic</th>
                <th className="sticky top-0 z-20 border-b bg-muted px-3 py-2 whitespace-nowrap">Pass condition</th>
                <th className="sticky top-0 z-20 border-b bg-muted px-3 py-2 whitespace-nowrap">Fail condition</th>
              </tr>
            </thead>
            <tbody>
              {catalog.allRules.map((rule) => (
                <tr className="border-t" key={`${rule.source}-${rule.ruleId}`}>
                  <td className="z-10 border-r bg-card px-3 py-2 align-top md:sticky md:left-0">{rule.source}</td>
                  <td className="z-10 border-r bg-card px-3 py-2 align-top md:sticky md:left-[120px]">{rule.stage}</td>
                  <td className="z-10 border-r bg-card px-3 py-2 font-mono text-xs align-top md:sticky md:left-[300px]">{rule.ruleId}</td>
                  <td className="px-3 py-2 align-top whitespace-nowrap">{rule.severity}</td>
                  <td className="px-3 py-2 align-top">{rule.validationLogic}</td>
                  <td className="px-3 py-2 text-emerald-700 align-top">{rule.passCondition}</td>
                  <td className="px-3 py-2 text-rose-700 align-top">{rule.failCondition}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Scoring + Confidence Method</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm md:grid-cols-3">
          <div className="rounded-lg border p-3">
            <p className="font-medium">Penalty model</p>
            <p className="text-muted-foreground">Score starts at 100. Critical: -25, Major: -10, Minor: -3. Final score is clamped between 0 and 100.</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="font-medium">Confidence bands</p>
            <p className="text-muted-foreground">High: 85-100, Medium: 60-84, Low: below 60. Confidence also reflects evidence completeness.</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="font-medium">User interpretation</p>
            <p className="text-muted-foreground">High does not replace tax judgment. It indicates the payload supports declared treatment with fewer contradictions.</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Glossary</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-2">
            {glossary.map(([term, meaning]) => (
              <div className="rounded-lg border p-3 text-sm" key={term}>
                <p className="font-medium">{term}</p>
                <p className="text-muted-foreground">{meaning}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Quick actions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Link className="rounded-lg border px-3 py-2 text-sm hover:bg-muted" href="/app/vat-determination">Open VAT Workbench</Link>
          <Link className="rounded-lg border px-3 py-2 text-sm hover:bg-muted" href="/app/sample-generator">Open Sample Generator</Link>
          <Link className="rounded-lg border px-3 py-2 text-sm hover:bg-muted" href="/app/vat-determination">Go to Step 0 Ingest</Link>
          <Link className="rounded-lg border px-3 py-2 text-sm hover:bg-muted" href="/app/vat-determination">Go to Step 5 Summary</Link>
        </CardContent>
      </Card>
    </div>
  );
}
