import { BarChart3, FileText, ShieldCheck, Siren, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const modules = [
  { icon: FileText, name: "Settlement Intelligence" },
  { icon: ShieldCheck, name: "VAT Signals" },
  { icon: Wallet, name: "Compliance Controls" },
  { icon: Siren, name: "Risk Alerts" },
];

export function AppPreviewMock() {
  return (
    <div className="relative">
      <div className="absolute -inset-4 rounded-3xl bg-gradient-to-br from-cyan-300/25 to-indigo-400/20 blur-2xl" />
      <Card className="relative overflow-hidden">
        <div className="grid grid-cols-[76px_1fr]">
          <div className="border-r bg-muted/40 p-3">
            {["Dashboard", "Invoices", "Upload", "Matching"].map((n, i) => (
              <div key={n} className={`mb-2 rounded-lg px-2 py-1.5 text-[11px] ${i === 0 ? "bg-card" : "text-muted-foreground"}`}>
                {n}
              </div>
            ))}
          </div>
          <div className="p-4">
            <div className="mb-4 flex items-start justify-between rounded-xl border bg-card p-4">
              <div>
                <p className="text-xs text-muted-foreground">Collected AED</p>
                <p className="text-2xl font-semibold">12.4M</p>
              </div>
              <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">+8.2% MTD</Badge>
            </div>
            <div className="mb-4 rounded-xl border p-3">
              <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                <BarChart3 className="h-3.5 w-3.5" /> Settlement Trend
              </div>
              <svg viewBox="0 0 300 90" className="h-20 w-full">
                <path d="M0 62 C25 30, 48 66, 74 50 C100 34, 130 68, 150 46 C170 24, 198 56, 220 40 C245 22, 274 37, 300 20" fill="none" stroke="currentColor" strokeWidth="2" className="text-cyan-500" />
              </svg>
            </div>
            <div className="rounded-xl border p-3">
              <p className="mb-2 text-xs text-muted-foreground">My Modules</p>
              <div className="space-y-2">
                {modules.map((m) => (
                  <div key={m.name} className="flex items-center gap-2 rounded-lg bg-muted/50 px-2 py-1.5 text-sm">
                    <m.icon className="h-4 w-4 text-cyan-600" /> {m.name}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
