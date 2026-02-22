"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CsvScenarioRow } from "@/src/features/vat-determination";

export default function SampleGeneratorPage() {
  const [rows, setRows] = React.useState<CsvScenarioRow[]>([]);
  const [count, setCount] = React.useState(60);
  const [seed, setSeed] = React.useState(42);
  const [loading, setLoading] = React.useState(false);

  async function generate() {
    setLoading(true);
    try {
      const res = await fetch(`/api/sample-generator?rows=${count}&seed=${seed}`);
      const body = (await res.json()) as { rows: CsvScenarioRow[] };
      setRows(body.rows);
    } finally {
      setLoading(false);
    }
  }

  async function downloadCsv() {
    const res = await fetch(`/api/sample-generator?rows=${count}&seed=${seed}&format=csv`);
    const csv = await res.text();
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vat-scenarios-${count}-seed-${seed}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">Sample CSV Generator</h1>
      <Card>
        <CardHeader>
          <CardTitle>Generate positive and negative VAT scenarios</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <label className="text-sm">
              <span className="mb-1 block font-medium">Rows</span>
              <input
                type="number"
                className="w-full rounded-lg border px-3 py-2"
                value={count}
                min={1}
                max={5000}
                onChange={(e) => setCount(Number(e.target.value))}
              />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">Seed</span>
              <input type="number" className="w-full rounded-lg border px-3 py-2" value={seed} onChange={(e) => setSeed(Number(e.target.value))} />
            </label>
            <div className="flex items-end gap-2">
              <button className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60" onClick={() => void generate()} disabled={loading}>
                Generate N rows
              </button>
              <button className="rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-60" onClick={() => void downloadCsv()} disabled={!rows.length}>
                Download CSV
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Preview ({rows.length} rows)</CardTitle>
        </CardHeader>
        <CardContent className="overflow-auto">
          <table className="min-w-[980px] text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Document</th>
                <th className="px-3 py-2">Scenario</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Rate</th>
                <th className="px-3 py-2">Expected</th>
                <th className="px-3 py-2">Outcome</th>
                <th className="px-3 py-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 200).map((entry) => (
                <tr className="border-t" key={entry.document_id}>
                  <td className="px-3 py-2">{entry.document_id}</td>
                  <td className="px-3 py-2">{entry.scenario_tag}</td>
                  <td className="px-3 py-2">{entry.tax_category_code}</td>
                  <td className="px-3 py-2">{entry.tax_percent}%</td>
                  <td className="px-3 py-2">{entry.expected_treatment}</td>
                  <td className="px-3 py-2">{entry.expected_outcome}</td>
                  <td className="px-3 py-2">{entry.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
