import fs from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";

function stripJsonComments(input: string): string {
  return input
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

export async function GET() {
  try {
    const filePath = path.resolve(process.cwd(), "..", "UAE_PINT_RULES_PACK.txt");
    const raw = await fs.readFile(filePath, "utf8");
    const cleaned = stripJsonComments(raw);
    const parsed = JSON.parse(cleaned) as {
      meta?: { name?: string; version?: string; jurisdiction?: string };
    };
    return Response.json({
      name: parsed.meta?.name ?? "UAE PINT Rules Pack",
      version: parsed.meta?.version ?? "unknown",
      jurisdiction: parsed.meta?.jurisdiction ?? "AE",
    });
  } catch {
    return Response.json(
      { name: "UAE PINT Rules Pack", version: "unavailable", jurisdiction: "AE" },
      { status: 200 },
    );
  }
}
