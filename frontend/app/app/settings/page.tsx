import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function SettingsPage() {
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
      <Card className="max-w-xl">
        <CardHeader><CardTitle>Environment Settings</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <label className="block text-sm">
            API Base URL
            <input className="mt-1 w-full rounded-xl border p-2 text-sm" defaultValue="http://localhost:8000" />
          </label>
          <label className="block text-sm">
            Default Confidence Threshold
            <input className="mt-1 w-full rounded-xl border p-2 text-sm" defaultValue="80" />
          </label>
          <Button>Save Settings</Button>
        </CardContent>
      </Card>
    </div>
  );
}
