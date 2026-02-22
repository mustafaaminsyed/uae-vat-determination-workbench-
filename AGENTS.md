# AGENTS.md

## Scope
- Applies to the whole repository.
- Prefer additive, non-breaking changes. Do not refactor unrelated areas.

## Stack
- Frontend: Next.js 14 (App Router), React 18, TypeScript (strict), Tailwind CSS, shadcn/ui, lucide-react.
- VAT engine/tests: TypeScript + Vitest.
- Existing backend utilities may include Python/FastAPI; do not assume they are the primary runtime.

## Commands
- Frontend workspace: `cd frontend`
- Dev server: `npm.cmd run dev` (equivalent to `npm run dev`)
- Tests: `npm.cmd run test` (equivalent to `npm test`)
- Lint gate: `npm.cmd run build` (lint script may be unavailable; use build/type-check as equivalent)

## Conventions
- TypeScript strict mode required for all new TS code.
- No breaking changes to existing routes, APIs, or UI flows unless explicitly requested.
- Add/maintain unit tests for VAT engine/adapter/parser/scoring logic with every behavior change.
- Handle malformed inputs gracefully; never crash the page for parse/validation errors.
- Keep secrets/sensitive data out of logs.

## Paths
- Keep VAT feature code under: `frontend/src/features/vat/`
- If touching legacy VAT paths (e.g., `frontend/src/features/vat-determination/`), preserve compatibility and migrate incrementally.

## Review Output (required)
- Always provide a PR-style summary:
  - Files changed (added/updated/deleted)
  - What changed and why
  - How to test (exact commands + routes to verify)
  - Any risks or follow-ups
