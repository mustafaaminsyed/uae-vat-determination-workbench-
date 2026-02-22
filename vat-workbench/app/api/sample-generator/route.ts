import { NextRequest } from "next/server";
import { generateScenarioRows, toCsv } from "@/src/lib/csv-generator";

export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams;
  const rows = Number(search.get("rows") ?? "50");
  const seed = Number(search.get("seed") ?? "42");
  const format = search.get("format") ?? "json";
  const clampedRows = Math.max(1, Math.min(5000, rows));
  const generatedRows = generateScenarioRows(clampedRows, seed);

  if (format === "csv") {
    const csv = toCsv(generatedRows);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="vat-scenarios-${clampedRows}.csv"`,
      },
    });
  }

  return Response.json({
    rows: generatedRows,
    seed,
    count: clampedRows,
  });
}
