# Hosting and request budgets – 5.7.0

Mortplash stays on Cloudflare Free. Cloudflare serves static assets; gameplay calls go directly to Supabase. A paid Cloudflare plan does not increase Supabase Edge Function allowance.

## Update policy

Player and TV clients use the same public `mortplash:CODE` broadcast channel. Events are empty invalidations, not answers or tokens. Each client fetches its own authorised state. While connected, a 30-second watchdog catches missed events. Without Realtime, checks run every 5 seconds. Failures back off to 30 seconds. Hidden tabs make no background reads; becoming visible/online refreshes state. Bursts are coalesced, with a trailing refresh for updates received during an in-flight request.

Question deadlines and result reveal deadlines refresh explicitly. Minigames retain 2-second checks because existing bot progression is computed by server state reads. Finished screens check once per minute. These timers replace repeated network reads, not local countdown animation.

The scheduled-read reduction outside minigames is approximately 96% for a player (1.2 seconds to 30) and 93% for TV (2 seconds to 30); broadcasts, actions, reconnects and deadlines add real traffic. This is a timer comparison, not measured billing savings.

## Monitoring

- Cloudflare: Workers & Pages → mortplash → Metrics. Review daily Worker invocations/errors separately from asset traffic. Do not introduce a Worker proxy or run_worker_first just for logging.
- Supabase: Mort1 project → Usage → Edge Function invocations, Realtime messages/connections and egress. Use the billing-period Usage view for quota totals. Logs are diagnostic evidence, not a billing meter.
- The read-only log inspection on 2026-12-05 exposed PostgreSQL and pooler logs, but no Edge Function log source. Monthly invocation totals therefore remain unverified.
- Wrangler enables observability with invocation logs off. There is currently no Worker script: this does not collect browser/Supabase errors. If a Worker is introduced, use error logs without private answers, credentials, tokens or request bodies.

## Static assets and recovery

Fingerprint-named JS/CSS has one-year immutable caching. HTML routes revalidate and version.json is no-store. Keep media served as assets. No live database/schema changes are required for this release.

GitHub keeps complete source and built `site/` assets. The previous stable application is commit `95945a3fc4514b8eb0b4da490029ba59f96a9fb1` (5.6.4). To recover, check out that commit in a separate worktree, verify its version/assets, and publish its site and Wrangler configuration. Do not rely on Cloudflare retaining old deployment versions indefinitely. Preserve newer data; recovery of frontend files is not a database rollback.

Verified documentation:
- https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- https://developers.cloudflare.com/workers/observability/logs/workers-logs/
- https://supabase.com/docs/reference/javascript/subscribe

## Verification

Executed TypeScript checking, production build, deterministic room-sync tests, and the unified host/player browser suite. The old `test-party-browser.mjs` could not exercise the release: its first assertion still expects a ten-avatar entry picker at `/`, which is now the two-card menu. It failed before gameplay; this is recorded rather than counted as a passed test. Current TV/result fixtures and isolated bot/highscore database tests are used for the affected flow instead.

The current TV/result suite and isolated bot/highscore database suite passed. A browser-level Realtime stub checks quiet connected periods, broadcast coalescing and disconnected fallback. Result-reveal timers are scoped to the results phase, preventing stale reveal metadata from causing unrelated reads.
