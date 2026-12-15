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

## Image storage and Cloudflare Free limits

Keep public artwork in `frontend/src/assets/` for Vite imports or in `frontend/public/` for stable URLs such as `/images/banner.webp`. Build and deploy to publish changes. The `ASSETS` binding serves the files in `frontend/dist/` separately from the Worker script. A collection of images can exceed 64 MiB in total. [Direct static asset requests](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) are free and unlimited and use no D1 reads.

| Resource | Free limit | Project measurement on 2026-12-15 |
| --- | --- | --- |
| [Worker bundle](https://developers.cloudflare.com/workers/platform/limits/#worker-size) | 64 MiB uncompressed | 125.32 KiB |
| [Static assets](https://developers.cloudflare.com/workers/platform/limits/#static-assets) | 20,000 files per version, 25 MiB per file | 15 files totaling 383.54 KiB, largest 163.72 KiB |
| [D1 storage](https://developers.cloudflare.com/d1/platform/limits/) | 500 MB per database, 5 GB per account | 53 MB in `flandre-db` |
| [D1 reads and writes](https://developers.cloudflare.com/d1/platform/pricing/) | 5 million rows read and 100,000 rows written per account per day | 1,242,575 rows read and 19,607 rows written in `flandre-db` over the preceding 24 hours |

D1 daily quotas reset at 00:00 UTC (08:00 Beijing time). The rolling 24-hour sample above covers one database. Use the signed-in resource panel for account-wide usage since the reset.

Uploaded avatars use D1. The dashboard crops them to 128 × 128 PNGs with a 64 KB cap. D1 limits each row, string or BLOB to 2,000,000 bytes. For a future gallery with frequent uploads, consider [R2 object storage](https://developers.cloudflare.com/r2/pricing/) and keep image metadata in D1. This project has no R2 binding.

Run these checks from this directory. The build checks asset count and individual file sizes. Wrangler reports the uncompressed bundle as `Total Upload`. The last command requires Cloudflare access and reads database statistics.

```powershell
npm --prefix frontend run build
npx wrangler deploy --dry-run
npx wrangler d1 info flandre-db
```

## Configuration and deployment

The checked-in configuration names the Worker `blog`, uses compatibility date `2026-06-15` with `nodejs_compat`, and runs four jobs listed in [Daily statistics](docs/DAILY-STATISTICS.md). Bindings are `DB` (D1 database `flandre-db`), `AI` (Workers AI), `ASSETS`, and `CHAT_KV`/`DEVICE_KV` (both configured for the same KV namespace). Read actual identifiers from `wrangler.jsonc`.

Clients and frontend metadata reference [the public dashboard](https://flandretiamat.dpdns.org/). Cloudflare manages the custom domain mapping outside `wrangler.jsonc`.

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
