import { NextRequest } from "next/server";
import { generateScenarioRows, toCsv } from "@/src/features/vat-determination";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const rows = Math.max(1, Math.min(5000, Number(request.nextUrl.searchParams.get("rows") ?? "50")));
  const seed = Number(request.nextUrl.searchParams.get("seed") ?? "42");
  const format = request.nextUrl.searchParams.get("format") ?? "json";
  const data = generateScenarioRows(rows, seed);

  if (format === "csv") {
    return new Response(toCsv(data), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename=\"vat-scenarios-${rows}.csv\"`,
      },
    });
  }

  return Response.json({ rows: data, seed, count: rows });
}
