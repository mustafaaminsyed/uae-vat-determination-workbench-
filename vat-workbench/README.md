# VAT Workbench (Standalone)

Standalone Next.js app for UAE PINT-AE VAT determination and test harness generation.

## Run

```bash
cd vat-workbench
npm install
npm run dev
```

Open `http://localhost:3000`.

## Test

```bash
npm run test
```

## Routes

- `/` VAT Determination Workbench
- `/sample-generator` Deterministic positive/negative CSV generator
- `/api/vat-determine` XML parse + determination endpoint
- `/api/sample-generator` JSON/CSV dataset endpoint

## Determination Rules (Deterministic Gates)

- `S`: VAT percent must be `5`; tax amount should match taxable amount x 5%.
- `Z`: VAT percent must be `0`; requires non-AE ship-to indicator.
- `E`: VAT percent must be `0`; exemption code required.
- `AE` (RCM): supplier must be non-AE and buyer TRN required; 5% reference rate.
- `O`: VAT percent must be `0`; requires outside-UAE indicator.

Ambiguous facts are flagged as issues instead of asserted as definitive failures.

## Scoring

- Start score at 100
- `-25` per critical issue
- `-10` per major issue
- `-3` per minor issue
- Clamp `0-100`
- Confidence:
  - `High >= 85`
  - `Medium 60-84`
  - `Low < 60`

## Schematron Toggle

The UI/API exposes a Schematron toggle and stores the flag in outputs. This standalone build keeps the execution path isolated as future enhancement (`schematron.executed = false`) to avoid introducing heavy XSLT runtime coupling.
