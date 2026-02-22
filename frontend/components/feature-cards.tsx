import { ArrowRightLeft, Banknote, BadgeCheck, FileCheck2, Shield, TrendingDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function FeatureCards() {
  return (
    <div className="space-y-14 py-14">
      <section>
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">What it does</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="transition hover:-translate-y-1">
            <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><FileCheck2 className="h-5 w-5 text-cyan-600" />Invoice</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">Captures invoice issuance from PINT-AE, Peppol, and ERP records.</CardContent>
          </Card>
          <Card className="transition hover:-translate-y-1">
            <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Banknote className="h-5 w-5 text-cyan-600" />Payment</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">Ingests bank credits via Open Finance feeds or CSV statements.</CardContent>
          </Card>
          <Card className="transition hover:-translate-y-1">
            <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><ArrowRightLeft className="h-5 w-5 text-cyan-600" />Truth</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">Produces settlement truth with confidence scores and reasons.</CardContent>
          </Card>
        </div>
      </section>
      <section>
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">Core Outcomes</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><TrendingDown className="h-5 w-5 text-cyan-600" />Reduce DSO</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">Prioritize collection actions by verified settlement gaps, not guesswork.</CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><BadgeCheck className="h-5 w-5 text-cyan-600" />Cashflow visibility</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">Live paid/unpaid classification provides reliable receivables signal.</CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Shield className="h-5 w-5 text-cyan-600" />Compliance + audit trail</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">Every status carries matching evidence for tax, finance, and audit review.</CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
