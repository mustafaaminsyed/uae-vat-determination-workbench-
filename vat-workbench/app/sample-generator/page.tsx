"use client";

import { useState } from "react";
import type { CsvScenarioRow } from "@/src/lib/types";

export default function SampleGeneratorPage() {
  const [rows, setRows] = useState<CsvScenarioRow[]>([]);
  const [count, setCount] = useState(50);
  const [seed, setSeed] = useState(42);
  const [loading, setLoading] = useState(false);

  async function generate() {
    setLoading(true);
    const response = await fetch(`/api/sample-generator?rows=${count}&seed=${seed}`);
    const body = (await response.json()) as { rows: CsvScenarioRow[] };
    setRows(body.rows);
    setLoading(false);
  }

  async function downloadCsv() {
    const response = await fetch(`/api/sample-generator?rows=${count}&seed=${seed}&format=csv`);
    const csv = await response.text();
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `vat-samples-${count}-seed-${seed}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="space-y-6">
      <section className="card p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Test Harness</p>
        <h1 className="text-3xl font-semibold text-slate-900">Sample CSV Generator</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Generates deterministic positive and negative VAT determination scenarios for STANDARD, ZERO, EXEMPT, RCM, and OUT-OF-SCOPE gates.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <label className="text-sm">
            <span className="mb-1 block font-medium text-slate-700">Rows</span>
            <input
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              min={1}
              max={5000}
              onChange={(e) => setCount(Number(e.target.value))}
              type="number"
              value={count}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-slate-700">Seed</span>
            <input className="w-full rounded-lg border border-slate-300 px-3 py-2" onChange={(e) => setSeed(Number(e.target.value))} type="number" value={seed} />
          </label>
          <div className="flex items-end gap-2">
            <button className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={loading} onClick={() => void generate()}>
              Generate N rows
            </button>
            <button className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-60" disabled={rows.length === 0} onClick={() => void downloadCsv()}>
              Download CSV
            </button>
          </div>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-semibold text-slate-900">Preview ({rows.length} rows)</h2>
        <div className="mt-3 overflow-auto">
          <table className="min-w-[1100px] text-left text-xs">
            <thead className="text-slate-500">
              <tr>
                <th className="px-2 py-2">Doc ID</th>
                <th className="px-2 py-2">Scenario</th>
                <th className="px-2 py-2">Category</th>
                <th className="px-2 py-2">Rate</th>
                <th className="px-2 py-2">Tax Amount</th>
                <th className="px-2 py-2">Expected</th>
                <th className="px-2 py-2">Outcome</th>
                <th className="px-2 py-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 150).map((row) => (
                <tr className="border-t border-slate-100" key={row.document_id}>
                  <td className="px-2 py-2 font-medium">{row.document_id}</td>
                  <td className="px-2 py-2">{row.scenario_tag}</td>
                  <td className="px-2 py-2">{row.tax_category_code}</td>
                  <td className="px-2 py-2">{row.tax_percent}%</td>
                  <td className="px-2 py-2">{row.tax_amount}</td>
                  <td className="px-2 py-2">{row.expected_treatment}</td>
                  <td className="px-2 py-2">{row.expected_outcome}</td>
                  <td className="px-2 py-2">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
