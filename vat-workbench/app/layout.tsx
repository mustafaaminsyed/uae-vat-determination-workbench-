import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "UAE VAT Determination Workbench",
  description: "Parse PINT-AE UBL XML and run deterministic VAT determination.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="mx-auto min-h-screen max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <header className="mb-6 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-soft">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                UAE VAT Tooling
              </p>
              <p className="text-lg font-semibold text-slate-900">VAT Determination Workbench</p>
            </div>
            <nav className="flex items-center gap-3 text-sm">
              <Link className="rounded-lg px-3 py-2 font-medium text-slate-700 hover:bg-slate-100" href="/">
                Workbench
              </Link>
              <Link
                className="rounded-lg px-3 py-2 font-medium text-slate-700 hover:bg-slate-100"
                href="/sample-generator"
              >
                Sample Generator
              </Link>
            </nav>
          </header>
          {children}
        </div>
      </body>
    </html>
  );
}
