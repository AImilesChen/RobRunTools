# State directory

The scheduled Worker is the only component that reads MetaForge's paginated [ROB RUN server directory](https://metaforge.app/api-access/rob-run). Keep [the required credit](https://metaforge.app/api-access) visible on the home and server pages. The public API uses a named user agent and no key. Check the current terms before commercial deployment. A missing ID can separately use the existing credited ROB RUN Status lookup. The directory works without player submissions.

## Local checks

Run from the project root with Node 24.

```powershell
node --test "scripts/*.test.mjs"
node scripts/server-directory-local.mjs .cache/directory-input-dec14.json
npm run build
python scripts/check-public-links.py dist
node scripts/preview-servers.mjs 4422
```

Replay is optional. It accepts a local JSON array of complete page responses for all four groups, preserving real observation times. It runs the Worker against an in-memory SQLite database using the migration and a KV stand-in. Only development and preview read the resulting .cache/server-directory.json. Do not deploy a capture. After all sampled States expire the preview offers ID lookup and manual entry. Tests generate independent fixtures.

## Production configuration

The production entry point is collector.mjs with wrangler.jsonc. StateDirectory is one SQLite-backed Durable Object. The object uses its own SQLite tables and two storage keys. Its alarm schedules collection. No separate D1, KV, Cron Trigger, paid service or browser subscription is needed. The older wrangler.example.toml describes an optional separate D1 and KV adapter and is not the production deployment.

1. Deploy the directory Worker first using `wrangler deploy --config cloudflare/server-directory/wrangler.jsonc`. Preserve its namespace, object name and migrations. The constructor applies the idempotent schema in migrations/0001_directory.sql.
2. Bind the service robrun-server-directory (production) as SERVER_DIRECTORY in the robruntools Pages production project. Preserve the existing feedback database and other bindings. The server API reads only the fixed /list path through the binding. Visitors cannot request arbitrary upstream URLs.
3. The first internal GET /list schedules an initial sync if there is no alarm. On a new namespace, verify the initial cycle through the read-only /list route before switching site traffic. A short-lived workers.dev route can be used for this initial health check. Disable public Worker access once the service binding is ready. Keep the same object when redeploying.
4. Deploy Pages with its matching Functions and shared modules. Check /api/servers/list for all four groups and a recent checkedAt. Look up a returned ID with the encoded region and number at /api/servers/lookup?id=. Verify the home lookup, /servers/, saved timer, calendar and mobile filters. Verify the canonical link, sitemap and footer credits.
5. Monitor Worker alarm failures, CPU and storage usage. Check the delayed flag in the public API. A 503 without cached data leaves the manual timer and the separate lookup available.

## Operation

- Automatic updates start at 00, 06, 12 and 18 UTC. Bootstrap can start mid-window. The scheduler sets the next alarm before external I/O. It collects up to five pages per batch, waits 45 seconds between batches and allows up to 30 attempts in a window. Successful publication moves the alarm to the next six-hour boundary.
- Stage pages in SQLite. Honor Retry-After, retry missing pages and restart a group when pagination shifts. Validate region, group, totals, IDs and dates. A drop of over 40% against still-active prior records blocks replacement. Investigate an extended delay before changing any guard.
- Keep current and previous snapshots in object storage. Reuse a staged SQL candidate after a failed write. Prune SQL history older than 30 days after publication. Pages caches responses for at most five minutes, bounded by the next estimated expiry. Mark delays after six hours and 30 minutes. Remove expired States after 168 hours. Match a saved timer by region, number and cycle start.
- For a site regression roll back Pages. For a collector regression roll back the Worker while preserving the SQLite namespace. Do not delete storage or increase the request rate to recover a blocked upstream.
