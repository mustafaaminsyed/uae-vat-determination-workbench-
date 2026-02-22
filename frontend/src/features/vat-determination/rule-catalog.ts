import fs from "node:fs/promises";
import path from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import xpath from "xpath";

export interface CatalogRule {
  source: "pipeline" | "rules-pack" | "schematron";
  stage: string;
  ruleId: string;
  severity: string;
  validationLogic: string;
  passCondition: string;
  failCondition: string;
  scope?: string;
}

interface RulesPackRule {
  id: string;
  scope?: string;
  severity?: string;
  message?: string;
  suggestedFix?: string;
  validate?: Record<string, unknown>;
}

const CORE_PIPELINE_RULES: CatalogRule[] = [
  {
    source: "pipeline",
    stage: "Parse + Normalize",
    ruleId: "parser.xml",
    severity: "critical",
    validationLogic: "Parse XML safely and produce canonical TaxFactModel structure.",
    passCondition: "XML parsed successfully.",
    failCondition: "Malformed XML or parse failure.",
  },
  {
    source: "pipeline",
    stage: "Parse + Normalize",
    ruleId: "parser.required",
    severity: "major",
    validationLogic: "Required header facts should be present (supplier/buyer country, invoice date).",
    passCondition: "Required header facts present.",
    failCondition: "Required field missing.",
  },
  {
    source: "pipeline",
    stage: "Parse + Normalize",
    ruleId: "parser.lines",
    severity: "critical",
    validationLogic: "At least one line should be available for VAT determination.",
    passCondition: "One or more lines parsed.",
    failCondition: "No taxable lines detected.",
  },
  {
    source: "pipeline",
    stage: "Sufficiency Check",
    ruleId: "pipeline.sufficiency",
    severity: "critical/major",
    validationLogic: "Classify payload sufficiency as OK, DEGRADED, or BLOCKED based on missing critical facts.",
    passCondition: "No critical blockers.",
    failCondition: "Critical facts missing; determination blocked.",
  },
  {
    source: "pipeline",
    stage: "Consistency",
    ruleId: "vat.s.percent",
    severity: "critical",
    validationLogic: "If category S, declared percent must be 5.",
    passCondition: "Category S with 5%.",
    failCondition: "Category S with non-5%.",
  },
  {
    source: "pipeline",
    stage: "Consistency",
    ruleId: "vat.s.arithmetic",
    severity: "critical",
    validationLogic: "If category S, tax amount should match taxable * 5% within tolerance.",
    passCondition: "Arithmetic coherent.",
    failCondition: "Arithmetic mismatch.",
  },
  {
    source: "pipeline",
    stage: "Consistency",
    ruleId: "vat.s.arithmetic.missing",
    severity: "minor",
    validationLogic: "If S line tax amount absent, arithmetic validation is downgraded.",
    passCondition: "Line tax amount present.",
    failCondition: "Line tax amount missing.",
  },
  {
    source: "pipeline",
    stage: "Consistency",
    ruleId: "vat.freezone.needs-evidence",
    severity: "minor",
    validationLogic: "Free zone hints require stronger place-of-supply evidence review.",
    passCondition: "No free zone ambiguity.",
    failCondition: "Free zone context detected without explicit support.",
  },
  {
    source: "pipeline",
    stage: "Consistency",
    ruleId: "vat.z.percent",
    severity: "major",
    validationLogic: "If category Z, declared percent should be 0.",
    passCondition: "Category Z with 0%.",
    failCondition: "Category Z with non-zero percent.",
  },
  {
    source: "pipeline",
    stage: "Consistency",
    ruleId: "vat.z.evidence",
    severity: "major",
    validationLogic: "If category Z, export/non-AE indicator should be present.",
    passCondition: "Zero-rated evidence present.",
    failCondition: "Missing export/non-AE evidence.",
  },
  {
    source: "pipeline",
    stage: "Consistency",
    ruleId: "vat.e.percent",
    severity: "major",
    validationLogic: "If category E, declared percent should be 0.",
    passCondition: "Category E with 0%.",
    failCondition: "Category E with non-zero percent.",
  },
  {
    source: "pipeline",
    stage: "Consistency",
    ruleId: "vat.e.exemption-code",
    severity: "major",
    validationLogic: "If category E, exemption code should be present.",
    passCondition: "Exemption code present.",
    failCondition: "Exemption code missing.",
  },
  {
    source: "pipeline",
    stage: "Consistency",
    ruleId: "vat.rcm.supplier-country",
    severity: "critical",
    validationLogic: "If RCM category, supplier should be non-AE.",
    passCondition: "Supplier non-AE for RCM.",
    failCondition: "Supplier AE contradiction for RCM.",
  },
  {
    source: "pipeline",
    stage: "Consistency",
    ruleId: "vat.rcm.buyer-trn",
    severity: "critical",
    validationLogic: "If RCM category, buyer TRN should be present.",
    passCondition: "Buyer TRN present.",
    failCondition: "Buyer TRN missing.",
  },
  {
    source: "pipeline",
    stage: "Consistency",
    ruleId: "vat.rcm.self-accounted",
    severity: "info",
    validationLogic: "RCM treatment is assessed as self-accounted 5% context.",
    passCondition: "RCM line assessed.",
    failCondition: "N/A",
  },
  {
    source: "pipeline",
    stage: "Consistency",
    ruleId: "vat.o.percent",
    severity: "major",
    validationLogic: "If category O, declared percent should be 0.",
    passCondition: "Category O with 0%.",
    failCondition: "Category O with non-zero percent.",
  },
  {
    source: "pipeline",
    stage: "Consistency",
    ruleId: "vat.o.evidence",
    severity: "major",
    validationLogic: "If category O, outside-UAE indicator should be present.",
    passCondition: "Outside-UAE indicator present.",
    failCondition: "Missing outside-UAE indicator.",
  },
  {
    source: "pipeline",
    stage: "Supportability",
    ruleId: "score.model",
    severity: "critical/major/minor",
    validationLogic: "Score starts at 100 with penalties by severity and confidence derived from final score.",
    passCondition: "High score with no critical contradictions.",
    failCondition: "Low score from contradictions/missing evidence.",
  },
];

function stripComments(input: string): string {
  return input
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

function tryJsonParse<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function toStageFromId(ruleId: string): string {
  if (ruleId.startsWith("GEN") || ruleId.startsWith("parser.")) return "Parse + Normalize";
  if (ruleId.startsWith("S-") || ruleId.startsWith("Z-") || ruleId.startsWith("E-") || ruleId.startsWith("O-") || ruleId.startsWith("AE-") || ruleId.startsWith("N-")) {
    return "Consistency";
  }
  return "Supportability";
}

async function loadRulesPackRules(repoRoot: string): Promise<CatalogRule[]> {
  const rulesPackPath = path.join(repoRoot, "UAE_PINT_RULES_PACK.txt");
  try {
    const raw = await fs.readFile(rulesPackPath, "utf8");
    const parsed = tryJsonParse<{ rules?: RulesPackRule[] }>(stripComments(raw));
    if (!parsed?.rules?.length) return [];
    return parsed.rules.map((rule) => ({
      source: "rules-pack",
      stage: toStageFromId(rule.id),
      ruleId: rule.id,
      severity: String(rule.severity ?? "unknown").toLowerCase(),
      validationLogic: `validate.op=${String(rule.validate?.op ?? "unknown")}`,
      passCondition: "Validation condition satisfied.",
      failCondition: rule.message ?? "Rule condition failed.",
      scope: rule.scope,
    }));
  } catch {
    return [];
  }
}

function schematronFiles(resourceRoot: string): string[] {
  return [
    path.join(resourceRoot, "trn-invoice", "schematron", "PINT-jurisdiction-aligned-rules.sch"),
    path.join(resourceRoot, "trn-invoice", "schematron", "PINT-UBL-validation-preprocessed.sch"),
    path.join(resourceRoot, "trn-creditnote", "schematron", "PINT-jurisdiction-aligned-rules.sch"),
    path.join(resourceRoot, "trn-creditnote", "schematron", "PINT-UBL-validation-preprocessed.sch"),
  ];
}

const select = xpath.useNamespaces({ sch: "http://purl.oclc.org/dsdl/schematron" });

async function loadSchematronRules(resourceRoot: string): Promise<CatalogRule[]> {
  const rules: CatalogRule[] = [];
  for (const filePath of schematronFiles(resourceRoot)) {
    try {
      const text = await fs.readFile(filePath, "utf8");
      const doc: any = new DOMParser().parseFromString(text, "text/xml");
      const assertNodes = select("//*[local-name()='assert']", doc) as any[];
      assertNodes.forEach((node, idx) => {
        const id = node?.getAttribute?.("id") || `schematron.assert.${idx + 1}`;
        const test = node?.getAttribute?.("test") || "assert-test";
        const message = String(node?.textContent ?? "").trim().replace(/\s+/g, " ");
        rules.push({
          source: "schematron",
          stage: "Stage 1: PINT-AE Compliance",
          ruleId: id,
          severity: "major",
          validationLogic: `assert test: ${test}`,
          passCondition: "Assert condition evaluates true.",
          failCondition: message || "Schematron assertion failed.",
        });
      });
    } catch {
      continue;
    }
  }

  const unique = new Map<string, CatalogRule>();
  rules.forEach((rule) => {
    const key = `${rule.source}:${rule.ruleId}`;
    if (!unique.has(key)) unique.set(key, rule);
  });
  return Array.from(unique.values());
}

export interface ValidationCatalog {
  allRules: CatalogRule[];
  counts: {
    total: number;
    pipeline: number;
    rulesPack: number;
    schematron: number;
  };
}

export async function loadValidationCatalog(): Promise<ValidationCatalog> {
  const repoRoot = path.resolve(process.cwd(), "..");
  const resourceRoot = path.join(repoRoot, "resources", "pint-ae");

  const [rulesPackRules, schematronRules] = await Promise.all([
    loadRulesPackRules(repoRoot),
    loadSchematronRules(resourceRoot),
  ]);

  const allRules = [...CORE_PIPELINE_RULES, ...rulesPackRules, ...schematronRules];
  return {
    allRules,
    counts: {
      total: allRules.length,
      pipeline: CORE_PIPELINE_RULES.length,
      rulesPack: rulesPackRules.length,
      schematron: schematronRules.length,
    },
  };
}
