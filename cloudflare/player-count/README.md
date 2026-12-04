# ROB RUN Steam player history

The Astro page uses the existing `/api/servers/overview` endpoint for its latest reading and the Pages Function at `/api/player-count/history?range=24h` for recorded history. The read endpoint also accepts `7d` and `30d`. It returns UTC buckets, daily coverage and peaks from the original samples. An empty database returns HTTP 200 and empty history. A missing binding or database error returns HTTP 503.

## Release setup

1. Create the `robrun-player-history` D1 database in the site's Cloudflare account. Copy `wrangler.example.toml` to a local Wrangler config in this directory and insert the database ID.
2. Apply the checked-in migration. Run `wrangler d1 migrations apply robrun-player-history --remote --config wrangler.toml` in this directory after verifying the target database.
3. Deploy the collector Worker with that same configuration. The UTC trigger runs every ten minutes and reads Steam App 4262460 once per run. The slot is the primary key. A failed or late job leaves a gap.
4. Bind the same database as `PLAYER_HISTORY` in the Cloudflare Pages project and redeploy Pages. Use an isolated binding for staging and a separate database when testing scheduled writes.
5. Verify real rows, API output, and the Pages preview before promoting it. The planned public launch point is after 24 hours of sampling. 7-day and 30-day ranges show only the actual coverage. The demo dataset lives outside production source.

Run `node --test scripts/player-history.test.mjs` at the project root with Node.js 22.13 or newer. It exercises the real migration and SQL with an in-memory database and synthetic Steam responses.
