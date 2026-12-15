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

Replay is optional. Optional additional arguments are the four captured newest-page JSON files, one file per group, sorted by age ascending. The replay uses these observations to build a local history and test archived IDs. The first argument is a local JSON array of complete page responses for all four groups, preserving real observation times. It runs the Worker against an in-memory SQLite database using the migration and a KV stand-in. Only development and preview read the resulting .cache/server-directory.json. Do not deploy a capture. After all sampled States expire the preview offers ID lookup and manual entry. Tests generate independent fixtures.

## Production configuration

The production entry point is collector.mjs with wrangler.jsonc. StateDirectory is one SQLite-backed Durable Object. The object uses its own SQLite tables and two storage keys. Its alarm schedules collection. No separate D1, KV, Cron Trigger, paid service or browser subscription is needed. The older wrangler.example.toml describes an optional separate D1 and KV adapter and is not the production deployment.

1. Deploy the directory Worker first using `wrangler deploy --config cloudflare/server-directory/wrangler.jsonc`. Preserve its namespace, object name and migrations. The constructor applies the idempotent schema in migrations/0001_directory.sql and migrations/0002_activity.sql.
2. Bind the service robrun-server-directory (production) as SERVER_DIRECTORY in the robruntools Pages production project. Preserve the existing feedback database and other bindings. Only the fixed /list, /resolve and /history service paths are used for public features. /monitor is called by /admin/?view=servers after Access verification. Keep workers.dev and preview URLs disabled. Visitors cannot request arbitrary upstream URLs.
3. The first internal GET /list schedules an initial sync if there is no alarm. On a new namespace, verify the initial cycle through the read-only /list route before switching site traffic. A short-lived workers.dev route can be used for this initial health check. Disable public Worker access once the service binding is ready. Keep the same object when redeploying.
4. Deploy Pages with its matching Functions and shared modules. Check /api/servers/list for all four groups and a recent checkedAt. Look up a returned ID with the encoded region and number at /api/servers/lookup?id=. Verify the home lookup, /servers/, saved timer, calendar and mobile filters. Verify the canonical link, sitemap and footer credits.
5. Monitor Worker alarm failures, CPU and storage usage. Check the delayed flag in the public API. A 503 without cached data leaves the manual timer and the separate lookup available.

## Operation

- Full updates start at 00, 06, 12 and 18 UTC. Bootstrap can start mid-window. The scheduler sets the next alarm before external I/O. It collects up to five pages per batch, waits 45 seconds between batches and allows up to 30 attempts in a window. After publication the next alarm runs at the next ten-minute boundary.
- Every ten minutes read the newest 25 entries from each of the four groups, including the source's recently closed records. Only merge a successful set of four pages. Use the region, State ID and opening timestamp as the cycle key. An explicit closure ends the corresponding cycle, never a subsequent one. A last sighting is not a confirmed wipe time.
- A lookup missing from the merged list checks both cohorts by ID before the secondary lookup. Coalesce identical requests and keep a one-minute result cache. Enforce 20 MetaForge calls per rolling minute across the collector, including at most six ID requests. Limit secondary lookups to six per minute separately. Honor upstream backoff. The history endpoint only reads SQLite. Retain observations for 30 days and diagnostic events and unmatched IDs for seven days. Check /admin/?view=servers for both update times, counts, misses and failures.
- Stage pages in SQLite. Honor Retry-After, retry missing pages and restart a group when pagination shifts. Validate region, group, totals, IDs and dates. A drop of over 40% against still-active prior records blocks replacement. Investigate an extended delay before changing any guard.
- Keep current and previous snapshots in object storage. Reuse a staged SQL candidate after a failed write. Prune activity at the start of each six-hour window. Pages caches server lists and lookups for at most one minute, bounded by the next estimated expiry. Mark delays after six hours and 30 minutes for a full sync and 20 minutes for the newest entries. Remove expired States after 168 hours. Match a saved timer by region, number and cycle start.
- For a site regression roll back Pages. For a collector regression roll back the Worker while preserving the SQLite namespace. Do not delete storage or increase the request rate to recover a blocked upstream.
