# UAE VAT Determination & Scoring

This feature provides deterministic VAT treatment checks for UAE Invoice/CreditNote XML documents.

## Scope

1. Parse PINT-AE UBL XML into a canonical `TaxFactModel`.
2. Determine expected VAT treatment by line and header:
   - Standard 5%
   - Zero 0%
   - Exempt
   - Out-of-scope
   - Reverse charge
3. Validate declared treatment against configured logic gates.
4. Compute compliance score (0-100) with explanation trace.

## Rules Implemented

- `S`: percent must be 5, arithmetic check (`taxable * 0.05 ~= taxAmount`)
- `Z`: percent must be 0, requires export/non-UAE indicators
- `E`: percent must be 0, requires exemption code
- `AE` (reverse charge): non-UAE supplier + buyer TRN required
- `O`: percent must be 0, requires outside-UAE place-of-supply indicators
- Free trade zone hints are treated as ambiguity warnings (`needs evidence`)

If facts are ambiguous, the engine emits warning issues rather than forcing hard conclusions.

## Scoring

- Start at `100`.
- Deductions:
  - `-25` per critical issue
  - `-10` per major issue
  - `-3` per minor issue
- Clamped to `[0, 100]`.
- Confidence:
  - High: `>= 85`
  - Medium: `60-84`
  - Low: `< 60`

Breakdown fields:

- classification correctness
- data completeness
- arithmetic consistency
- schematron compliance

## Mappings

Canonical field extraction uses mapping files:

- `mappings/pintae_ubl_invoice.json`
- `mappings/pintae_ubl_creditnote.json`

Add new XPaths there to extend parsing without changing core logic.

## Schematron Toggle

When enabled, schematron files under extracted PINT resources are loaded and assert checks are evaluated.
Failures are added to issues and score impact.

## Tests

Run:

```bash
npm run test
```

Test fixtures use local sample XMLs from:

`../resources/pint-ae/trn-invoice/example`
