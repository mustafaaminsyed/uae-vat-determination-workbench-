"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AppPreviewMock } from "@/components/app-preview-mock";
import { LogoMark } from "@/components/logo-mark";

export function Hero() {
  return (
    <section className="hero-band border-b">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-6 py-16 lg:grid-cols-2 lg:py-20">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }} className="space-y-6">
          <div className="max-w-fit rounded-2xl border bg-card p-3 shadow-soft">
            <LogoMark size="lg" linked={false} />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">ACCOUNTS RECEIVABLE + SETTLEMENT INTELLIGENCE</p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-[56px]">
            Settlement Intelligence for the UAE Digital Economy
          </h1>
          <p className="max-w-2xl text-lg text-muted-foreground">
            Automatically determine which invoices are paid, unpaid, or at risk — with audit-grade confidence.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/app/dashboard"><Button>Open App</Button></Link>
            <Button variant="outline">Book a demo</Button>
            <Link href="/app/vat-determination"><Button variant="outline">VAT Determination</Button></Link>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge className="bg-card">PINT-AE + Peppol ready</Badge>
            <Badge className="bg-card">Open Finance compatible</Badge>
            <Badge className="bg-card">Audit-grade matching</Badge>
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.1 }}>
          <AppPreviewMock />
        </motion.div>
      </div>
    </section>
  );
}
