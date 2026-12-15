# Probe Worker and Dashboard

Cloudflare Worker API and Vue 3 dashboard for cross-device activity monitoring, chat, history, visitor statistics, and AI summaries. Reports arrive from the [Windows reporter](../c/README.md) and [Flutter Probe client](../flutter/README.md).

## Layout

| Path | Responsibility |
| --- | --- |
| `worker.js` | Re-exports the Worker implementation. |
| `src/worker-core.js` | API handlers, route dispatch, D1 access, session merging, and scheduled cleanup. |
| `src/statistics.js` | Daily settlement, historical corrections, backfill and chart queries. |
| `frontend/src/` | Vue components and composables for the [dashboard](docs/DASHBOARD.md#presentation). |
| `frontend/art/` | Reproducible pixel landscapes and device sprites. |
| `frontend/tests/` | Static asset limits and browser tests. |
| `frontend/dist/` | Generated dashboard assets served by the `ASSETS` binding. |
| `frontend/public/` | Static assets, including robots.txt and sitemap.xml. |
| `migrations/` | D1 schema migrations. |
| `wrangler.jsonc` | Worker name, bindings, asset configuration, and four Cron schedules. |

## Local development

Run from this directory. Install Node.js/npm and make Wrangler available through `npx`.

```powershell
Push-Location frontend
npm ci
npm run build
Pop-Location
npx wrangler dev
```

For hot reload, keep Wrangler running on port 8787 and run `npm run dev` in `frontend/` in a second terminal. Vite proxies `/api` to Wrangler. Build `frontend/dist/` before starting Wrangler with the asset binding.

A fresh local D1 database needs the base schema. The repository includes `flandre-db.sql`, a data export rather than a schema-only fixture; inspect it before importing locally. Apply subsequent migrations according to that database's existing schema. See the [development guide](docs/DEVELOPMENT.md) for storage and migration details.

## Configuration and deployment

The checked-in configuration names the Worker `blog`, uses compatibility date `2026-06-15` with `nodejs_compat`, and runs four jobs listed in [Daily statistics](docs/DAILY-STATISTICS.md). Bindings are `DB` (D1 database `flandre-db`), `AI` (Workers AI), `ASSETS`, and `CHAT_KV`/`DEVICE_KV` (both configured for the same KV namespace). Read actual identifiers from `wrangler.jsonc`.

Clients and frontend metadata reference `https://flandretiamat.dpdns.org`. The file does not declare a custom route; deployed domain mappings and account state must be checked separately when needed. No live deployment state was verified during this documentation refactor.

For this release, confirm D1 migrations through `0009_visitor_visit.sql` have been applied before publishing. Build the dashboard and deploy the Worker with existing variables preserved.

```powershell
Push-Location frontend
npm run build
Pop-Location
npx wrangler deploy --keep-vars
```

Deployment and D1 migration are separate operations. A normal frontend change does not require a remote migration or data reset.

## Further reading

- [API, storage, validation, and troubleshooting](docs/DEVELOPMENT.md)
- [Dashboard analytics, presence, and deployment configuration](docs/DASHBOARD.md)
- [SEO maintenance](seo.md)
- [Workspace directory](../要求/README.md)
