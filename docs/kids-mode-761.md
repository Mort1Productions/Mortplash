# Kids mode and display options — 7.6.0-preview.3 candidate

This is a staging candidate, not an assertion of production deployment.

- One opt-in host switch for a room, default OFF. Both Classic and Quiz with existing host permissions; only the owning host may change in a lobby. TV share links and regular player routes display the room setting but cannot change it. New clients wait for server capability before showing the create-room toggle.
- 86 original bilingual Classic prompts (32 general, 14 each Gaming/Superheroes/School, 12 finale). 69 paired Quiz questions (16 general, 28 themed, 20 true/false, 5 numeric); the last four true/false questions form the harder Kids final challenge pool. No normal prompt fallback. Kids rows are private and use distinct category prefixes; only the Kids scheduler can select them. Review and expand this starter pool separately.
- Classic uses the same writing, voting, scoring, mini and three-answer finale engine, selecting only regular duels/finale and the sofa cat/milk breaks. No custom-word or special-round injection. Writing is 105 seconds / 135 seconds finale; Quiz is 30 seconds / 20 seconds true-or-false. In-game coin/score logic and all six Quiz modifiers remain. Kids results don't enter normal global records and won't reveal adult leaderboard nicknames.
- A basic bilingual, normalized profanity/contact-link filter rejects common inappropriate names and submitted answers. It cannot catch every phrase, nickname or evasion; adult supervision is necessary. No additional network or AI moderation services.
- Display preference is device-local and survives refresh, Automatic by default, Standard to explicitly disable TV optimization, Smart TV to explicitly enable. /tv stays a shortcut in Automatic. Neither changes actual game rules.
- Cloudflare usage: documented GraphQL variable types (accountTag string!, timestamps Time!), narrow authorization, safe configuration/query/permission diagnostics, no artificial zero, ten-minute cache, compatible fetch timeout. Actual quota still requires a server-only read-only Account Analytics token and correct account ID in runtime bindings. Cloudflare dashboard sign-in and live analytics verification are outstanding; no token is included in the repo. The existing server capacity panel remains independent.

## Sources for more challenging quiz facts

- NASA Venus facts — https://science.nasa.gov/venus/venus-facts/ (rotation and year)
- NASA Uranus facts — https://science.nasa.gov/uranus/facts/ (rings)
- NASA Neptune facts — https://science.nasa.gov/neptune/neptune-facts/ (rings)
- NOAA Fisheries — https://www.fisheries.noaa.gov/national/outreach-and-education/fun-facts-about-shocking-sharks (cartilaginous skeletons)
- US National Weather Service — https://www.weather.gov/ffc/swaw_ltg (lightning temperature)
- Cloudflare Workers GraphQL example — https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/observability/
- Cloudflare static asset billing — https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- Cloudflare Free limits — https://developers.cloudflare.com/workers/platform/limits/

## Before publishing
1. User must explicitly approve Deploy; preserve active rooms and backup existing schema/functions. No other game schemas or credentials are modified.
2. Inspect actual current Supabase functions and migration anchors. Run the additive transaction in an isolated fixture, validate idempotency, permissions and existing bank preservation. Rehearse with current live definitions locally. Apply the reviewed private seed-inclusive migration saved in the owner’s private release checkpoint only after owner approval, before frontend release. The public `backend/kids-mode-761.sql` is schema-only, and local tests use synthetic rows; never insert those test rows into production. Verify server capability and counts; do not expose Kids question content on the normal public paths.
3. Run `npm run test:kids`, `npm run test:content-expansion`, `npm run test:sync`, `MORTPLASH_KIDS_TEST=1 npm run test:smart-tv` with older/new Chromium, and `npm run test:tv`. Confirm physical LG, mobile WebKit and real Cloudflare analytics separately if access is available.
4. Cloudflare runtime: check account ID (32 hex characters), and `CF_ANALYTICS_TOKEN` (Account Analytics Read access scoped to the Mort1 account). Use `CF_ANALYTICS_ACCOUNT_ID` runtime variable, token as secret. Do not share token in chat or commit it. keep_vars retains existing dashboard configuration.
5. Merge the verified candidate, let Cloudflare build, verify version.json and live URLs. If rolling back, retain the additive Kids data until all Kids rooms finish; don't remove tables or switch an in-progress Kids room to standard content. Restore the prior frontend and restrict new Kids room creation if necessary.

## Candidate verification
Executed in isolation: current-schema migration twice, same migration against fetched live function definitions (not live data), original quiz bank equality, existing active room remains standard, unauthorized/legacy/invalid mode rejection, friendly-name filter, standard-to-Kids gate, 12-player distinct Classic prompt allocation, complete Classic with human + bots in both languages and both approved minigames, 15-question Quiz in both languages with six modifiers and standard Quiz regression, no Kids highscore insert. TypeScript, content-expansion build, audio timing and room-sync tests passed. Chromium 158.0.8127.0 and 119.0.6045.0 isolated browser tests passed at 320/390/430/1280/1920 widths; included explicit preferences surviving reload, Kids toggle synchronized to the server, restricted host, TV alias scoped token, player reconnect, failure fallback and a mocked capacity request showing 1,234 of 100,000. Neither Cloudflare real account analytics nor physical TV/WebKit was verified.
