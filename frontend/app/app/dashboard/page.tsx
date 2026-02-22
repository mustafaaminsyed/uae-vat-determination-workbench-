import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function DashboardPage() {
  const kpis = [
    ["Total Invoices", "4,892"],
    ["Collected", "AED 12.4M"],
    ["Outstanding", "AED 3.1M"],
    ["Match Rate", "92%"],
    ["Avg Confidence", "87%"],
  ];
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {kpis.map(([k, v]) => (
          <Card key={k}>
            <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">{k}</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold">{v}</p></CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
