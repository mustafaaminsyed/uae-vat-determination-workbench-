import { DatabaseZap, FileUp, Landmark } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function HowItWorks() {
  return (
    <div className="space-y-14 pb-16">
      <section>
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">How it works</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><FileUp className="h-5 w-5 text-cyan-600" />1. Upload PINT-AE invoices</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">Import XML batches or ERP exports into a unified invoice ledger.</CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Landmark className="h-5 w-5 text-cyan-600" />2. Ingest bank credits</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">Connect Open Finance feeds or upload CSV credit statements.</CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><DatabaseZap className="h-5 w-5 text-cyan-600" />3. Get settlement truth</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground">Receive paid, partial, and unpaid status with confidence scoring.</CardContent>
          </Card>
        </div>
      </section>
      <section>
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">Built for UAE</h2>
        <div className="flex flex-wrap gap-2">
          {["UAE eInvoicing", "PINT-AE", "Peppol", "Open Finance", "ERP integrations"].map((x) => (
            <Badge key={x} className="bg-card px-3 py-1 text-sm">{x}</Badge>
          ))}
        </div>
      </section>
    </div>
  );
}
