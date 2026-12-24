# SubShield MVP

Team software subscription, seat waste, and offboarding control tower for small and mid-size businesses.

## What's New in MVP v2.0

- **Multi-tenant workspaces & Auth:** Sign up or sign in with isolated organizations (`organizations` + `users`), scrypt password hashing, HMAC-signed JWT-style tokens, and role-based access (`Admin`, `Finance`, `Viewer`).
- **Automated Offboarding Checklist:** Marking a team member departed automatically creates revocation tasks for every assigned paid seat; revoking a seat logs recurring savings directly into the **Savings Ledger**.
- **Bulk CSV Import & Finance Export:** Paste/import subscriptions from CSV with automatic duplicate detection and validation, or export a full spend & waste CSV report in one click.
- **Renewal Risk & Notice Periods:** 7 / 14 / 30-day renewal filters, notice-window cutoff warnings, owner emails, and direct vendor billing/cancellation links.
- **Budget & Department Insights:** Track monthly budget utilization, spend by category, assigned seat spend by department, and annualized reclaimed savings.
- **Tests & CI:** Unit and API integration tests via `node --test` plus a GitHub Actions workflow (`.github/workflows/ci.yml`).

## Demo Account

- **Email:** `demo@northstar.studio`
- **Password:** `subshield123`

Or click **Explore Demo Workspace** on the sign-in screen (also works offline / on GitHub Pages via the built-in browser store).

## Local Development

```bash
npm install
npm --prefix client install
npm run dev
```

## Testing & Build

```bash
npm test
npm --prefix client run build
```

## Environment Variables

- `TURSO_DATABASE_URL` — libSQL / Turso database URL (defaults to `file:api/local.db`)
- `TURSO_AUTH_TOKEN` — optional Turso auth token
- `JWT_SECRET` — secret used to sign auth tokens (set a strong random value in production)
- `VITE_API_URL` — optional API base URL for the frontend client
