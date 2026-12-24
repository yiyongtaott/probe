# Seeded local preview

[Project overview](../README.md)

The normal local Worker uses the developer's local D1 state, which may contain
only part of the schema or data. This isolated preview builds a separate
database with synthetic devices, activity, messages, visitors, a daily summary,
and sleep rows so the dashboard can be reviewed end to end without touching
the tracked local database.

Run these commands from `blog-wrangler/`:

```powershell
$persist = '.wrangler/preview'
npx wrangler d1 execute flandre-db --local --persist-to $persist --file tests/base-statistics.sql
npx wrangler d1 migrations apply flandre-db --local --persist-to $persist
node tests/preview-seed.mjs .wrangler/preview-seed.sql
npx wrangler d1 execute flandre-db --local --persist-to $persist --file .wrangler/preview-seed.sql
npx wrangler dev --local --port 8790 --persist-to $persist --compatibility-date 2026-06-08
```

Open `http://127.0.0.1:8790/`. The preview data is synthetic, lives only under
the selected persistence directory, and is not uploaded. The compatibility
override is needed when the installed local Wrangler runtime is older than the
production compatibility date; it does not change `wrangler.jsonc`.

The synthetic devices count as online for ten minutes after seeding; activity,
history, visitors, sleep rows, and the daily summary remain available after
that. Refresh the device timestamps when a live-looking header is needed again:

```powershell
npx wrangler d1 execute flandre-db --local --persist-to $persist --command `
  "UPDATE devices SET last_seen = CAST(strftime('%s','now') AS INTEGER) * 1000, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now');"
```

To recreate the preview, use a new persistence directory (for example
`.wrangler/preview-2`) or delete the old directory first. Re-running the seed
against the same database duplicates activity rows.
