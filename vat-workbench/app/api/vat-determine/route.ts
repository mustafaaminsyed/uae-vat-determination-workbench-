import { determineDocument } from "@/src/lib/vat-engine";
import { parsePintAeXml } from "@/src/lib/xml-parser";
import type { ParseError, TaxFactModel, VatApiResponse } from "@/src/lib/types";

export async function POST(request: Request) {
  const formData = await request.formData();
  const files = formData.getAll("files").filter((entry): entry is File => entry instanceof File);
  const runDetermination = formData.get("runDetermination") === "true";
  const runSchematron = formData.get("runSchematron") !== "false";

  const parsed: TaxFactModel[] = [];
  const errors: ParseError[] = [];

  for (const file of files) {
    try {
      const xml = await file.text();
      const facts = parsePintAeXml(file.name, xml);
      parsed.push(facts);
    } catch (error) {
      errors.push({
        sourceFile: file.name,
        error: error instanceof Error ? error.message : "Unknown parsing error.",
      });
    }
  }

  const results = runDetermination ? parsed.map((item) => determineDocument(item, runSchematron)) : [];

  const response: VatApiResponse = {
    parsed,
    results,
    errors,
  };

  return Response.json(response);
}
