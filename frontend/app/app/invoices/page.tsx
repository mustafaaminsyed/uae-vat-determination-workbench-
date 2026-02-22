"use client";

import * as React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const rows = [
  { id: "INV-2026-001", customer: "Al Noor Trading", amount: "AED 58,000", status: "PAID", confidence: 96, paid: "2026-02-14", due: "2026-02-20" },
  { id: "INV-2026-013", customer: "Gulf Retail Group", amount: "AED 19,450", status: "PARTIAL", confidence: 81, paid: "2026-02-16", due: "2026-02-19" },
  { id: "INV-2026-044", customer: "Mina Logistics", amount: "AED 92,100", status: "UNPAID", confidence: 74, paid: "-", due: "2026-02-18" },
];

export default function InvoicesPage() {
  const [selected, setSelected] = React.useState<(typeof rows)[number] | null>(null);
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">Invoices</h1>
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <input className="rounded-xl border bg-card px-3 py-2 text-sm" placeholder="Status" />
          <input className="rounded-xl border bg-card px-3 py-2 text-sm" placeholder="Customer" />
          <input className="rounded-xl border bg-card px-3 py-2 text-sm" type="date" />
          <input className="rounded-xl border bg-card px-3 py-2 text-sm" placeholder="Min confidence %" />
        </div>
      </Card>
      <Card className="overflow-hidden">
        <table className="w-full">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr>
              {["Invoice ID", "Customer", "Amount", "Status", "Confidence %", "Paid Date", "Due Date"].map((h) => (
                <th key={h} className="px-4 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="cursor-pointer border-t hover:bg-muted/60" onClick={() => setSelected(r)}>
                <td className="px-4 py-3 text-sm font-medium">{r.id}</td>
                <td className="px-4 py-3 text-sm">{r.customer}</td>
                <td className="px-4 py-3 text-sm">{r.amount}</td>
                <td className="px-4 py-3 text-sm">
                  <Badge className={r.status === "PAID" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : r.status === "PARTIAL" ? "border-amber-200 bg-amber-50 text-amber-700" : "border-rose-200 bg-rose-50 text-rose-700"}>
                    {r.status}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-sm">{r.confidence}</td>
                <td className="px-4 py-3 text-sm">{r.paid}</td>
                <td className="px-4 py-3 text-sm">{r.due}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <aside className={`fixed right-0 top-0 z-50 h-screen w-full max-w-md border-l bg-card p-5 transition ${selected ? "translate-x-0" : "translate-x-full"}`}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Invoice Detail</h2>
          <Button variant="outline" onClick={() => setSelected(null)}>Close</Button>
        </div>
        <pre className="overflow-auto rounded-xl border bg-muted p-3 text-xs">{JSON.stringify(selected, null, 2)}</pre>
      </aside>
    </div>
  );
}
