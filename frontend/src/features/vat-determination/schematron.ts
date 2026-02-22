import fs from "node:fs/promises";
import path from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import xpath from "xpath";
import type { DocumentType, Issue } from "@/src/features/vat-determination/types";

const NS = {
  sch: "http://purl.oclc.org/dsdl/schematron",
  cbc: "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2",
  cac: "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2",
};
const select = xpath.useNamespaces(NS);

function schematronPath(resourceRoot: string, docType: DocumentType) {
  const folder = docType === "invoice" ? "trn-invoice" : "trn-creditnote";
  return [
    path.join(resourceRoot, folder, "schematron", "PINT-jurisdiction-aligned-rules.sch"),
    path.join(resourceRoot, folder, "schematron", "PINT-UBL-validation-preprocessed.sch"),
  ];
}

export async function runSchematronValidations(
  xmlText: string,
  documentType: DocumentType,
  resourceRoot: string
): Promise<Issue[]> {
  const issues: Issue[] = [];
  const xmlDoc: any = new DOMParser().parseFromString(xmlText, "text/xml");

  for (const schPath of schematronPath(resourceRoot, documentType)) {
    try {
      const schText = await fs.readFile(schPath, "utf8");
      const schDoc: any = new DOMParser().parseFromString(schText, "text/xml");
      const ruleNodes = select("//*[local-name()='rule']", schDoc) as any[];

      for (const ruleNode of ruleNodes) {
        const contextExpr = ruleNode.nodeType === 1 ? (ruleNode as Element).getAttribute("context") : null;
        if (!contextExpr) continue;
        let contextNodes: any[] = [];
        try {
          contextNodes = select(contextExpr, xmlDoc) as any[];
        } catch {
          continue;
        }
        if (!contextNodes.length) continue;
        const assertNodes = select("./*[local-name()='assert']", ruleNode) as any[];
        for (const assertNode of assertNodes) {
          const assertExpr = assertNode.nodeType === 1 ? (assertNode as Element).getAttribute("test") : null;
          const ruleId = (assertNode as Element).getAttribute("id") || "schematron.assert";
          if (!assertExpr) continue;
          for (const ctx of contextNodes) {
            let pass = true;
            try {
              pass = Boolean(select(`boolean(${assertExpr})`, ctx, true));
            } catch {
              continue;
            }
            if (!pass) {
              const msg = String(select("string(.)", assertNode, true) ?? "").trim() || "Schematron rule failed.";
              issues.push({
                id: `schematron-${ruleId}-${issues.length + 1}`,
                severity: "major",
                ruleId,
                message: msg,
                source: "schematron",
              });
            }
          }
        }
      }
    } catch {
      issues.push({
        id: `schematron-unavailable-${path.basename(schPath)}`,
        severity: "minor",
        ruleId: "schematron.unavailable",
        message: `Schematron file unavailable: ${path.basename(schPath)}`,
        source: "schematron",
      });
    }
  }

  return issues;
}
