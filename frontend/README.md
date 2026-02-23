# UAE Core Tax Intelligence Platform Frontend

Next.js 14 App Router marketing + app shell UI for:

- `UAE Core Tax Intelligence Platform`
- Tagline: `AI-Driven Embedded Compliance`

## Stack

- Next.js 14 + TypeScript
- Tailwind CSS
- shadcn-style UI primitives
- lucide-react
- framer-motion
- next-themes

## Routes

Public:

- `/`
- `/platform`
- `/use-cases`
- `/resources`
- `/privacy`
- `/terms`
- `/signin`

App:

- `/app/dashboard`
- `/app/invoices`
- `/app/upload`
- `/app/matching`
- `/app/settings`

## Run

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

Stable local boot (prevents stale CSS/chunk mismatches):

```bash
cd frontend
npm run start:stable
```

This command clears `.next-runtime`, rebuilds, and starts production mode on port `3000`.
It uses an isolated runtime dist directory (`.next-runtime`) so normal `npm run build`
operations do not invalidate currently served CSS/JS hashes.

If you see an unstyled page:

1. Stop server
2. Run `npm run start:stable`
3. Hard refresh browser (`Ctrl+F5`)

## Logo

The UI loads logo from:

- `/public/tctip-logo.png` (preferred)
- falls back to `/public/tctip-logo.svg`

To use your provided logo exactly, place it at:

`frontend/public/tctip-logo.png`

For the landing-page bridge visual, place your image at:

`frontend/public/tctip-bridge.png`
