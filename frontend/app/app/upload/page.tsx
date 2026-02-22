import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function UploadPage() {
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">Upload</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Invoice Upload</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <input type="file" className="w-full rounded-xl border p-2 text-sm" />
            <Button>Upload Invoice File</Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Bank Upload</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <input type="file" className="w-full rounded-xl border p-2 text-sm" />
            <Button>Upload Bank File</Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
