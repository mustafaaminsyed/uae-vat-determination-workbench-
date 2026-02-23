"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AppPreviewMock } from "@/components/app-preview-mock";

function FloatingCard({ title, value, subtitle, className }: { title: string; value: string; subtitle: string; className: string }) {
  return (
    <Card className={`absolute rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xl backdrop-blur ${className}`}>
      <p className="text-xs uppercase tracking-wide text-slate-500">{title}</p>
      <p className="mt-1 text-xl font-semibold text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
    </Card>
  );
}

export function Hero() {
  return (
    <section className="hero-band border-b border-slate-200">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-6 py-16 lg:grid-cols-2 lg:py-24">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="space-y-7"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
            ACCOUNTS RECEIVABLE + SETTLEMENT INTELLIGENCE
          </p>
          <h1 className="text-5xl font-semibold leading-[1.02] tracking-tight text-slate-950 lg:text-[58px]">
            Settlement Intelligence for the UAE Digital Economy
          </h1>
          <p className="max-w-2xl text-2xl leading-relaxed text-slate-600">
            Automatically determine which invoices are paid, unpaid, or at risk - with audit-grade confidence.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/app/dashboard"><Button className="rounded-full bg-[#101935] px-7 py-6 text-base hover:bg-[#162140]">Open App</Button></Link>
            <Button variant="outline" className="rounded-full border-slate-300 px-7 py-6 text-base">Book a demo</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">PINT-AE + Peppol ready</Badge>
            <Badge className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">Open Finance compatible</Badge>
            <Badge className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">Audit-grade matching</Badge>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="relative"
        >
          <div className="relative rounded-[28px] border border-slate-200 bg-white p-4 shadow-[0_30px_90px_-35px_rgba(15,23,42,0.45)]">
            <AppPreviewMock />
            <FloatingCard title="Match Rate" value="92.4%" subtitle="Live settlement accuracy" className="-left-8 -top-8 hidden w-56 lg:block" />
            <FloatingCard title="Outstanding" value="AED 3.1M" subtitle="Needs action this week" className="-bottom-10 right-0 hidden w-56 lg:block" />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
