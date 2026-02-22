import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function MatchingPage() {
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">Matching Engine</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Run Matching</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <input className="w-full rounded-xl border p-2 text-sm" type="date" />
            <input className="w-full rounded-xl border p-2 text-sm" type="date" />
            <Button>Run matching now</Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Logs + Settings</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>2026-02-21T03:45:11Z - Match run completed (1,482 invoices).</p>
            <p>2026-02-21T03:32:01Z - Rule weights updated by admin.</p>
            <p>2026-02-21T03:10:40Z - Transaction ingestion completed.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
