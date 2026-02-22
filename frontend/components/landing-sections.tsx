"use client";

import * as React from "react";
import { AlertTriangle, ArrowDownToLine, ArrowRight, ArrowRightLeft, BadgeCheck, CheckCircle2, FileDigit, FileSearch, ShieldCheck, Sparkles } from "lucide-react";
import { AppPreviewMock } from "@/components/app-preview-mock";
import { LogoMark } from "@/components/logo-mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const outcomes = [
  ["Reduce DSO", "Prioritize collection actions based on verified settlement truth, not assumptions."],
  ["Strengthen compliance", "Maintain evidentiary matching records for tax, audit, and controls teams."],
  ["Build cashflow intelligence", "Track realized collections vs issued invoices with high confidence."],
  ["Automate reconciliation", "Replace manual spreadsheet reconciliation with a continuous rules engine."],
];

const modules = [
  ["Settlement Intelligence", FileSearch],
  ["VAT Signals", FileDigit],
  ["Compliance Controls", ShieldCheck],
  ["Risk Alerts", Sparkles],
];

const roleViews = {
  CFO: {
    title: "Cash conversion confidence for finance leadership",
    text: "Track realized collections and outstanding exposure in one settlement truth layer.",
  },
  "Finance Controller": {
    title: "Operational control over receivables execution",
    text: "See which invoices are blocked, partial, or settled with supporting evidence.",
  },
  "Tax Team": {
    title: "Audit-ready payment traceability",
    text: "Link eInvoice events to bank credits with consistent, reviewable match rationale.",
  },
  "Fintech Platform": {
    title: "Embedded settlement intelligence as a product primitive",
    text: "Expose payment truth and risk signals inside financing, collections, or treasury workflows.",
  },
} as const;

const trailSteps = [
  {
    label: "Invoice imported",
    detail: "Invoice INV-2026-118 ingested from PINT-AE feed.",
    state: "complete",
  },
  {
    label: "Bank credit detected",
    detail: "Credit TXN-98811 received from UAE Open Finance stream.",
    state: "complete",
  },
  {
    label: "Matching evaluation",
    detail: "Amount, reference token, and counterparty checks executed.",
    state: "active",
  },
  {
    label: "Settlement decision",
    detail: "Result published: PAID with 92% confidence and reason trail.",
    state: "pending",
  },
];

export function LandingSections() {
  const [role, setRole] = React.useState<keyof typeof roleViews>("CFO");
  const [activeStep, setActiveStep] = React.useState(2);

  return (
    <div className="space-y-20 py-14">
      <section className="space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Proof strip</p>
          <h2 className="text-3xl font-semibold tracking-tight">Measured settlement signal, not static invoicing reports</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            ["Live Match Rate", "92.4%", "+3.1 pts QoQ", "Reference: pilot sample, trailing 90 days"],
            ["Average Confidence", "87%", "Across last 30 days", "Reference: matched invoice cohort"],
            ["Recovered Cash", "AED 12.4M", "Matched collections", "Reference: bank-confirmed settlements"],
            ["DSO Improvement", "-6.8 days", "After automation rollout", "Reference: implementation baseline comparison"],
          ].map(([k, v, m, s]) => (
            <Card key={k} className="rounded-xl p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{k}</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight">{v}</p>
              <p className="mt-1 text-xs text-muted-foreground">{m}</p>
              <p className="mt-1 text-[11px] text-muted-foreground/80">{s}</p>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <Card className="rounded-xl p-5">
          <p className="text-sm text-muted-foreground">Built for the UAE eInvoicing mandate</p>
          <p className="mt-2 text-sm text-muted-foreground">Compatible with PINT-AE, Peppol, and UAE Open Finance</p>
          <p className="mt-2 text-sm text-muted-foreground">Designed for enterprise finance and compliance teams</p>
        </Card>
      </section>

      <section>
        <Card className="overflow-hidden rounded-2xl">
          <div className="border-b bg-muted/30 px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Infrastructure Bridge</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">Bridging e-Invoicing and Open Finance</h2>
          </div>
          <picture>
            <source srcSet="/tctip-bridge.png" type="image/png" />
            <img
              src="/tctip-bridge.svg"
              alt="UAE Core Tax Intelligence Platform bridging invoice data and bank data through compliance"
              className="h-auto w-full"
            />
          </picture>
        </Card>
      </section>

      <section>
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">Replace spreadsheets with settlement intelligence</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="rounded-xl p-5">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Traditional operations</p>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>Manual reconciliation</li>
              <li>Spreadsheet tracking</li>
              <li>Delayed payment visibility</li>
              <li>Uncertain settlement status</li>
            </ul>
          </Card>
          <Card className="rounded-xl p-5">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">TCTIP platform</p>
            <ul className="space-y-2 text-sm">
              <li>Real-time settlement intelligence</li>
              <li>Automated invoice-to-payment matching</li>
              <li>Instant collections visibility</li>
              <li>Audit-grade settlement records</li>
            </ul>
          </Card>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button>Request pilot access</Button>
          <p className="text-sm text-muted-foreground">30-minute solution mapping call for your invoicing and banking landscape.</p>
        </div>
      </section>

      <section className="grid items-stretch gap-4 lg:grid-cols-2">
        <Card className="rounded-xl p-5 lg:p-6">
          <div className="space-y-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">SETTLEMENT BLIND SPOT</p>

            <div className="grid gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center">
              <div className="rounded-xl border bg-card px-4 py-3 text-sm font-medium shadow-soft">Invoice Issued</div>
              <div className="hidden text-muted-foreground md:block">-&gt;</div>
              <div className="rounded-xl border bg-card px-4 py-3 text-sm font-medium shadow-soft">Bank Payment Received</div>
              <div className="hidden text-muted-foreground md:block">-&gt;</div>
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 shadow-soft">
                <span className="inline-flex items-center gap-2"><AlertTriangle className="h-4 w-4" /> Settlement Status: UNKNOWN</span>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <Card className="rounded-xl p-4 shadow-soft">
                <p className="text-xl font-semibold">30–40%</p>
                <p className="mt-1 text-xs text-muted-foreground">AR team time spent reconciling</p>
              </Card>
              <Card className="rounded-xl p-4 shadow-soft">
                <p className="text-xl font-semibold">No real-time visibility</p>
                <p className="mt-1 text-xs text-muted-foreground">Payment status uncertainty</p>
              </Card>
              <Card className="rounded-xl p-4 shadow-soft">
                <p className="text-xl font-semibold">Increased DSO</p>
                <p className="mt-1 text-xs text-muted-foreground">Delayed cash collection</p>
              </Card>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 shadow-soft">
              <div className="grid gap-2 text-sm font-medium text-emerald-800 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center">
                <span className="rounded-lg border border-emerald-200 bg-white px-3 py-2">Invoice</span>
                <span className="hidden md:block">-&gt;</span>
                <span className="rounded-lg border border-emerald-200 bg-white px-3 py-2">Bank Payment</span>
                <span className="hidden md:block">-&gt;</span>
                <span className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2">
                  Matched <CheckCircle2 className="h-4 w-4" />
                </span>
              </div>
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader>
            <div className="mb-2">
              <LogoMark size="lg" linked={false} />
            </div>
            <CardTitle className="text-2xl">Solution</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            TCTIP delivers AI-driven embedded compliance by matching invoices to bank credits and publishing paid, unpaid, and at-risk status with confidence and evidence.
            <div className="rounded-2xl border bg-muted/30 p-3">
              <AppPreviewMock />
            </div>
          </CardContent>
        </Card>
      </section>

      <section>
        <Card className="overflow-hidden rounded-2xl">
          <div className="grid gap-0 lg:grid-cols-2">
            <div className="border-r bg-card p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Invoice-Payment Disconnect</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">Why settlement breaks between invoice and cash</h2>
              <p className="mt-3 text-sm text-muted-foreground">
                Even when invoices are compliant, payment references and bank narratives are often inconsistent. This creates a disconnect that delays collections action and obscures true cash realization.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                <li>Invoice IDs are missing or partial in payment references</li>
                <li>One payment may settle multiple invoices (or partial amounts)</li>
                <li>Without match confidence, status remains operationally uncertain</li>
              </ul>
            </div>
            <div className="bg-muted/20 p-4">
              <picture>
                <source srcSet="/invoice-disonnect.png" type="image/png" />
                <source srcSet="/invoice-disconnect.png" type="image/png" />
                <img
                  src="/invoice-disconnect.png"
                  alt="Invoice to bank data disconnect visual"
                  className="h-auto w-full rounded-xl border bg-white shadow-soft"
                />
              </picture>
            </div>
          </div>
        </Card>
      </section>

      <section>
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">Core capabilities</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            ["Settlement classification", "Classify invoices into paid, partial, unpaid, and at-risk states."],
            ["Confidence scoring", "Score every settlement decision with explainable confidence metrics."],
            ["Collections intelligence", "Prioritize actions by payment certainty and aging risk exposure."],
            ["Compliance-grade audit trail", "Preserve full match evidence for controls, tax, and audits."],
          ].map(([t, d]) => (
            <Card key={t}>
              <CardHeader><CardTitle className="text-lg">{t}</CardTitle></CardHeader>
              <CardContent className="text-sm text-muted-foreground">{d}</CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="rounded-xl p-5">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Who this helps most</p>
          <div className="mb-4 flex flex-wrap gap-2">
            {(Object.keys(roleViews) as Array<keyof typeof roleViews>).map((r) => (
              <Button
                key={r}
                variant={role === r ? "default" : "outline"}
                onClick={() => setRole(r)}
              >
                {r}
              </Button>
            ))}
          </div>
          <div className="rounded-xl border bg-muted/30 p-4">
            <h3 className="text-lg font-semibold">{roleViews[role].title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{roleViews[role].text}</p>
          </div>
        </Card>

        <Card className="rounded-xl p-5">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Sample settlement trail</p>
          <div className="space-y-2">
            {trailSteps.map((s, idx) => (
              <button
                key={s.label}
                onClick={() => setActiveStep(idx)}
                className={`w-full rounded-xl border p-3 text-left transition ${
                  idx === activeStep ? "border-cyan-300 bg-cyan-50" : "bg-card hover:bg-muted/40"
                }`}
              >
                <p className="text-sm font-medium">{idx + 1}. {s.label}</p>
                <p className="mt-1 text-xs text-muted-foreground">{s.detail}</p>
              </button>
            ))}
          </div>
        </Card>
      </section>

      <section>
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">Key Outcomes</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {outcomes.map(([title, text]) => (
            <Card key={title}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <BadgeCheck className="h-5 w-5 text-cyan-600" /> {title}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">{text}</CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">How it Works</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader><CardTitle className="text-lg">1. Upload PINT-AE invoices</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">Import XML and ERP invoice streams into a normalized settlement ledger.</CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-lg">2. Ingest bank credits</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">Bring in Open Finance transactions or CSV bank exports continuously.</CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-lg">3. Get settlement truth</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">Receive payment status + confidence scores with full matching traceability.</CardContent>
          </Card>
        </div>
        <div className="mt-4 hidden items-center justify-center gap-4 text-muted-foreground md:flex">
          <ArrowDownToLine className="h-4 w-4" />
          <ArrowRight className="h-4 w-4" />
          <ArrowRightLeft className="h-4 w-4" />
        </div>
      </section>

      <section>
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">Ecosystem compatibility</h2>
        <div className="flex flex-wrap gap-2">
          {["UAE eInvoicing", "PINT-AE", "Peppol", "UAE Open Finance", "ERP", "ASP"].map((x) => (
            <Badge key={x} className="bg-card px-3 py-1 text-sm">{x}</Badge>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">Platform Modules</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {modules.map(([name, Icon]) => (
            <Card key={name as string}>
              <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Icon className="h-5 w-5 text-cyan-600" />{name as string}</CardTitle></CardHeader>
              <CardContent className="text-sm text-muted-foreground">Enterprise-grade module designed for cross-functional finance and tax operations.</CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">Target users</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {["CFO", "Finance Controllers", "Tax Teams", "Fintech platforms"].map((u) => (
            <Card key={u} className="rounded-xl p-5 text-center text-sm font-medium">{u}</Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">Traditional Reconciliation vs Platform</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="rounded-xl p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Time to insight</p>
            <p className="mt-2 text-sm text-muted-foreground">Traditional: weekly/manual reconciliation</p>
            <p className="mt-1 text-sm font-medium">TCTIP: near real-time settlement visibility</p>
          </Card>
          <Card className="rounded-xl p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Decision confidence</p>
            <p className="mt-2 text-sm text-muted-foreground">Traditional: uncertain status interpretation</p>
            <p className="mt-1 text-sm font-medium">TCTIP: explainable confidence scoring per invoice</p>
          </Card>
          <Card className="rounded-xl p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Audit readiness</p>
            <p className="mt-2 text-sm text-muted-foreground">Traditional: weak evidence trail in spreadsheets</p>
            <p className="mt-1 text-sm font-medium">TCTIP: compliance-grade match evidence and reasoning</p>
          </Card>
        </div>
      </section>

      <section className="rounded-2xl border bg-card p-8 text-center shadow-soft">
        <h2 className="text-3xl font-semibold tracking-tight">Start building settlement intelligence</h2>
        <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">Designed for UAE eInvoicing-enabled organizations</p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button>Request pilot access</Button>
        </div>
      </section>
    </div>
  );
}
