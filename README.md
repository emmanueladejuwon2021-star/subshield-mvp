# SubShield

Team software subscription, seat waste, and offboarding control tower built with **React + Vite**, **Express**, and **Turso (libSQL)** — ready to deploy on **Netlify** with **zero mock data**.

## Features

- **Multi-tenant Auth & RBAC:** Real workspace signup & sign-in (`organizations` + `users`), `scrypt` password hashing, HMAC-signed JWT-style tokens, and `Admin` / `Finance` / `Viewer` roles.
- **Automated Offboarding Checklist:** Marking a team member departed creates revocation tasks for every assigned paid seat; revoking a seat logs recurring savings in the **Savings Ledger**.
- **Bulk CSV Import & Export:** Import subscriptions from CSV with duplicate detection, or export a finance CSV report in one click.
- **Renewal Alerts Center:** 30 / 14 / 7 / 1-day configurable windows, cancellation notice-period warnings, Slack/webhook dispatch, and alert delivery history.
- **Spend Snapshots & Trends:** Capture monthly spend/waste snapshots and track month-over-month spend delta.

## Deploy on Netlify (Express + Turso DB)

1. **Create a Turso database:**
   ```bash
   turso db create subshield
   turso db show subshield --url
   turso db tokens create subshield
   ```
2. **Connect this GitHub repo in Netlify.** `netlify.toml` is pre-configured to:
   - Build the frontend (`client/dist`)
   - Bundle the Express API (`netlify/functions/api.js` via `serverless-http`)
   - Proxy `/api/*` → `/.netlify/functions/api/api/:splat`
   - Serve the React Router SPA fallback (`/*` → `/index.html`)
3. **Set Environment Variables in Netlify** (Site settings → Environment variables):
   - `TURSO_DATABASE_URL` = `libsql://your-db-name-your-org.turso.io`
   - `TURSO_AUTH_TOKEN` = `<your-turso-token>` *(mark as secret)*
   - `JWT_SECRET` = `<long-random-secret>` *(mark as secret)*
4. **Deploy!** Schema tables are created automatically on the first request. Create your real workspace on the sign-in screen.

> Note: No mock or seed data is inserted. Every new workspace starts clean.

## Local Development

```bash
cp .env.example .env
npm install
npm --prefix client install
npm run dev
```

## Tests & Build

```bash
npm test
npm --prefix client run build
```
