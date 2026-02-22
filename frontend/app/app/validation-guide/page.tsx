import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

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

export default function ValidationGuidePage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Validation Guide</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Plain-language walkthrough of how checks are run in each stage and how to resolve issues.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>How to use this guide</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Use this page to understand what each stage checks, why a document passes/warns/fails, and what to fix before re-running determination.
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
