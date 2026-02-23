"use client";

import { ArrowRight, BadgeCheck, FileCheck2, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const outcomes = [
  {
    title: "Reduce DSO",
    detail: "Prioritize collections from verified settlement truth instead of spreadsheet assumptions.",
  },
  {
    title: "Strengthen compliance",
    detail: "Keep structured evidence trails that support reviews, controls, and audit defense.",
  },
  {
    title: "Build cashflow intelligence",
    detail: "Measure realized collections against issued invoices with explainable confidence.",
  },
  {
    title: "Automate reconciliation",
    detail: "Continuously map invoice events to bank credits using deterministic checks.",
  },
];

const capabilities = [
  {
    title: "Settlement classification",
    detail: "Classify invoice status as paid, partial, unpaid, or at risk.",
    icon: FileCheck2,
  },
  {
    title: "Confidence scoring",
    detail: "Score each determination based on consistency and evidence support.",
    icon: Sparkles,
  },
  {
    title: "Collections intelligence",
    detail: "Surface top actions with severity and confidence context.",
    icon: Wallet,
  },
  {
    title: "Compliance-grade trail",
    detail: "Track all rule checks and outcomes with technical traceability.",
    icon: ShieldCheck,
  },
];

export function LandingSections() {
  return (
    <div className="space-y-20 py-16">
      <section className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Proof strip</p>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <p className="text-base text-slate-700">Built for the UAE eInvoicing mandate</p>
          <p className="text-base text-slate-700">Compatible with PINT-AE, Peppol, and UAE Open Finance</p>
          <p className="text-base text-slate-700">Designed for enterprise finance and compliance teams</p>
        </div>
      </section>

      <section>
        <h2 className="mb-6 text-4xl font-semibold tracking-tight text-slate-950">Replace spreadsheets with settlement intelligence</h2>
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="rounded-2xl border border-slate-200 bg-white">
            <CardHeader>
              <CardTitle className="text-xl text-slate-900">Traditional reconciliation</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-slate-600">
              <p>Manual reconciliation</p>
              <p>Spreadsheet tracking</p>
              <p>Delayed payment visibility</p>
              <p>Uncertain settlement status</p>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border border-slate-200 bg-slate-50">
            <CardHeader>
              <CardTitle className="text-xl text-slate-900">UAE Core Tax Intelligence Platform</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-slate-700">
              <p>Real-time settlement intelligence</p>
              <p>Automated invoice-to-payment matching</p>
              <p>Instant collections visibility</p>
              <p>Audit-grade settlement records</p>
            </CardContent>
          </Card>
        </div>
      </section>

      <section>
        <h2 className="mb-6 text-4xl font-semibold tracking-tight text-slate-950">Core capabilities</h2>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {capabilities.map((item) => (
            <Card key={item.title} className="rounded-2xl border border-slate-200 bg-white transition hover:-translate-y-1 hover:shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg text-slate-900">
                  <item.icon className="h-5 w-5 text-indigo-600" />
                  {item.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-slate-600">{item.detail}</CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-6 text-4xl font-semibold tracking-tight text-slate-950">Key outcomes</h2>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {outcomes.map((item) => (
            <Card key={item.title} className="rounded-2xl border border-slate-200 bg-white">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg text-slate-900">
                  <BadgeCheck className="h-5 w-5 text-emerald-600" />
                  {item.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-slate-600">{item.detail}</CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-gradient-to-r from-white to-slate-100 p-8">
        <h2 className="text-4xl font-semibold tracking-tight text-slate-950">Built for UAE digital infrastructure</h2>
        <div className="mt-5 flex flex-wrap gap-2">
          {["UAE eInvoicing", "PINT-AE", "Peppol", "UAE Open Finance", "ERP", "ASP"].map((item) => (
            <Badge key={item} className="rounded-full border border-slate-200 bg-white px-4 py-1 text-sm text-slate-700">
              {item}
            </Badge>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-6 text-4xl font-semibold tracking-tight text-slate-950">Target users</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {["CFO", "Finance Controllers", "Tax Teams", "Fintech Platforms"].map((role) => (
            <Card key={role} className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-base font-medium text-slate-800">
              {role}
            </Card>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-[#101935] p-10 text-center text-white">
        <h2 className="text-4xl font-semibold tracking-tight">Start building settlement intelligence</h2>
        <p className="mx-auto mt-3 max-w-2xl text-slate-300">Designed for UAE eInvoicing-enabled organizations.</p>
        <div className="mt-7 flex items-center justify-center gap-3">
          <Button className="rounded-full bg-white px-7 text-[#101935] hover:bg-slate-100">Request pilot access</Button>
          <Button variant="outline" className="rounded-full border-slate-500 bg-transparent px-7 text-white hover:bg-slate-800">
            Open App
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </section>
    </div>
  );
}
