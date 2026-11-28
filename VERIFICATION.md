# Mortplash 4.2.0 — 25 November 2026

- Comeback voting includes every submitted answer instead of selecting only two finalists. Other duel assignments remain unchanged.
- Special setup phases have a 15-second fallback limit instead of 30 seconds, and state who is preparing the prompt. Completed writers see submitted/required answer counts.
- Host TV control is available throughout play. TV options use an independent overlay outside the scaled mobile controller.
- Removed repeated per-vote scoring explanation from results; retained action instructions and status messages.
- Regression: six-human Comeback shows all five submitted answers, setup limit verified, TV token can be issued after start. Existing theme changes and mobile layout browser checks included.
- Backend: apply flow-repair-update.sql after lobby-theme-update.sql on fresh installs. Cloudflare ZIP is prebuilt and below 25 MB.

# Mortplash 4.1.0 — 24 November 2026

## Logos and host-owned lobby themes

- Read-only alpha audit passed all 63 shipped logo variants/viewports: 38 bilingual round/minigame/result logos, 21 themes and four brand images. Every checked viewport has fully transparent pixels and visible artwork.
- Round and result atlases edited using transparent background extraction. Preserved atlas dimensions and original sprite viewports. New images converted to compact WebP with alpha retained.
- Removed the blue gradient and orbit decoration from round intros. Portaled the intro outside the scaled controller so its scrim fills the viewport instead of forming a rectangular panel behind the logo.
- Added host-only set_theme API and lobby selector, with room locking, theme validation, realtime notification, classic reset and rejection after lobby.
- Isolated PostgreSQL tests passed ownership checks (including VIP denial and other hosts), invalid input, preserved player identity, TV sync, selected-question use and migration idempotence.
- Chromium passed actual lobby theme changes with players present, automatic player updates, reset to classic and reload. Existing word dialog, room limits, one-tap voting and controller layout checks passed (103 API calls).
- Backend migration mortplash_host_lobby_theme_selection installed and live protected-API verifier passed; all verification fixtures rolled back, no user games changed. Private function grants retained.
- Cloudflare frontend remains a manual prebuilt ZIP upload. No Cloudflare publication performed.

---

# Mortplash 4.0.1 — 24 November 2026

## Theme lobby regression fix

- Reproduced the blank/purple screen in production-build Chromium: creating a themed room without bots or players returned a null players aggregate and triggered “Cannot read properties of null (reading 'map')”.
- Normalized state array fields at the shared API boundary, covering controller and TV without a backend migration.
- Enlarged the selected theme logo in controller and TV lobbies. Kept the original Mort1 Productions artwork.
- Chromium passed all 21 theme previews; actual empty-room creation for Harry Potter, Halloween and Denmark; logo persistence after reload; first player joining; player and empty TV lobbies; 320px mobile and 1280px desktop layouts. No page errors.
- Existing browser checks passed for public suggestions, X-only word dialog, admin moderation, room quota/deletion, TV start, one-tap voting and fixed mobile rounds. 58 intercepted API calls; no production rooms changed.
- TypeScript and production build passed. ZIP validation checks archive integrity, asset references, no TypeScript/build inputs, and total size below 25 MB.
- Frontend awaits manual Cloudflare upload; no deployment performed for this fix.

---

# Mortplash 3.1 verification — 22 November 2026

## Deployment status

**Backend deployed and verified after explicit user approval. Cloudflare is not published.**

Migrations `20261122194126` (`mortplash_remix_special_rounds_shared_minigames_word_bank`)
and `20261122203443` (`mortplash_studio_global_words_room_management`) were installed on 22 November 2026. The approved SQL matched the prepared source ZIP.
The exact SQL is in `backend/remix-update.sql` and `backend/studio-update.sql`, also
in the source bundle's `supabase` directory.

The full protected-API verifier passed on the production PostgreSQL database,
including all six special rounds, moderated words, whole-word secret validation,
private answers, verified minigame rewards, immediate 300-point finish and ten-second
reveals. Its fixtures were rolled back: zero verification hosts remain. Existing active rooms remain; the studio deployment preserved the four rooms active
at its preflight check. Private API and word-table grants were checked.
Security advisors reported no WARNING or ERROR; INFO notices concern intentionally
private RLS-enabled tables without client policies. The public clients have no direct
access to these tables. The static website still requires the manual Cloudflare upload.

## Studio release checks

- 153 isolated API checks passed for the three-room cap, ownership checks, safe lobby/
  finished/expired deletion, preserved accepted words, global suggestions without joining,
  private host moderation, shared-network rate limiting and idempotent SQL.
- The studio rollback verifier also passed on the live PostgreSQL database; no test hosts
  remain and existing active games were not modified.
- Real Chromium passed public word submission from the front page, keyboard Escape/focus
  handling, 320/390/1280px layouts, global host moderation, UI quota/deletion controls,
  Mortbot labels and scoped TV start.
- Thirty-eight illustrated logo/language combinations passed aspect-ratio and clipped-
  viewport checks on 320px phones and 1280px desktop intros. Full-word text is baked into
  the approved artwork; neighbouring atlas sprites cannot leak into the logo viewport.
- Twelve-player writing, all five minigame races and a twelve-way tie fit 1920×1080 TV.
- Supplied music passed pre-game entry and lobby playback after a gesture, quiet writing,
  result music without the fanfare, final-only non-looping fanfare and silence afterwards.
- The native Cast feature was deliberately dropped. Existing TV links remain available.

## Checks completed

- TypeScript `tsc --noEmit` and production Vite build passed.
- New engine: over 2,500 protected API checks in isolated PostgreSQL/PGlite, including
  all six special rounds, a 12-human all-against-all round, two different favourite
  votes, privacy, own-contribution voting restrictions, shared partner scores,
  comeback setup/shortlist/fallback, three-answer finale, and complete games with
  3, 5 and 11 humans plus automatic Mort-family bots.
- Suggestions: player submission without host access, category/language validation,
  duplicate/rate limits, private host moderation, bulk approval/import, persistent
  owner isolation and round-level word snapshots. Single-word smuggling is checked
  on the server with case-insensitive whole-word matching; substrings do not pass.
- Shared minigame: identical game/seed across devices, five-game rotation before
  reshuffling, no adjacent repeat, five-second prelude then 45-second active limit,
  server-calculated 10/20/30-point rewards, streaks, phase/identity/round/game/step/
  timing/rate/cap checks, immediate first-to-300 finish, ten-second result hold,
  and automatic transition back to questions.
- Real Chromium phone/TV integration passed for player suggestions and host approval,
  TV start, private writing, removal of waiting minigames, all five playable shared
  minigames with real isolated-server rewards, result podium and 320px layout.
  Input timestamps follow the displayed frame to keep precision scoring fair when
  rendering is delayed.
- Real Chromium at 1920×1080 passed twelve-player writing, all five minigame race
  layouts and a twelve-way tie with long answers. In extreme multi-way ties the TV
  shows compact answer previews; phones retain full answer details.
- Real Chromium also passed all six special-round phone interfaces: two-vote selection
  reset, visible missing-word reminder, partner setup, comeback shortlist, reversed
  question reveal, triple-finale fields and the old-server creation guard.
- Actual MP3 decoding passed for the two existing question tracks, new lobby loop
  and one-shot winner recording. Verified quiet writing and result music,
  gesture gating, host/TV defaults, player opt-in, no poll restart/overlap,
  fanfare only on final game completion, no intermediate fanfare, no replay on
  mute/resume, track reuse, visibility handling,
  download failure/retry and 320px sound controls.
- Legacy v3 compatibility: over 11,800 API checks across 32 full rounds and 3–12
  humans passed **with the new migration installed locally**, including five-round
  games, existing private tasks/voting, old waiting bonuses, bots, VIP/TV control,
  triple finales and ten-second reveals. Old active rooms retain the v3 router.
- The full rollback-only production-verification SQL passed both locally and on
  production through the protected gateway; all verification fixtures were rolled back.
- New tables are private, RLS-enabled and revoked from public/anon/authenticated.
  New functions use a fixed empty search path and invoker privileges. Public clients
  do not receive service-role keys, host sessions, other players' secrets or pending words.
- SQL can be applied repeatedly without duplicate objects or loss of game data.

## Cloudflare archive checks

`python3 scripts/package-draft.py` checks every release archive before writing it:

- Root `index.html`, `/host` and `/screen` entry files exist.
- Compiled CSS/JS, all four MP3s, eight local subset WOFF fonts and notices,
  logo-face atlas, transparent main logo, three transparent title atlases, three
  illustrated studio backgrounds, SVG favicon and response headers are included.
- HTML/CSS/JS local asset references resolve inside the archive.
- No TypeScript/TSX, SQL, source directories, package manifests, node_modules,
  Wrangler files, source maps, nested ZIPs, GIF backgrounds or WAV files in the
  upload. No Cloudflare build process is required.
- Total upload ZIP and every individual asset are below 25,000,000 bytes.
- Both archives pass CRC checks. The source bundle's `Cloudflare-upload.zip`
  is byte-for-byte identical to `Mortplash-Cloudflare.zip`.
- The source bundle contains all editable application code, assets, baseline and
  additive SQL, test suites, preparation scripts and lockfile; no dependencies
  directory or private QA screenshots are packaged.

Exact final byte counts and SHA-256 are generated in `ARCHIVE-CHECK.json` inside
the source bundle. The updated static upload remains comfortably below 25 MB. The final archive report
contains the exact byte count and SHA-256.

3.1.1: test-controller.mjs verifies immediate session-list hiding, final-screen grace period, expired-final deletion and persistent approved words reused by a new game. Controller browser coverage includes 390×844, 320×568, 844×390 and 390×400 viewport bounds.

3.3: test-royal-intro.mjs checks 320px/PC/TV dimensions, 100 particles, stage sequencing, image loading, auto finish, skip and session/direct-room bypass.

3.4: local DB catalog check includes 200 extra ChatGPT entries; browser integration verifies Escape cannot close word dialog and X can. Intro browser test verifies replay after refresh.

3.5: intro browser test counts exactly one royal-arrive animation at mobile width, including a viewport-height change, verifies one logo SVG and stable final opacity, and retains music-handoff/skip/session checks.

4.0: test-themes.mjs verifies 21 catalogs ×20 unique prompts per language, 42 themed games, persisted selection and rejected invalid IDs. Studio browser test verifies Denmark picker/logo, one-tap voting makes one request, and no confirmation button remains.

## 4.4.0 — Character builder

Replaced the ten face sprites with transparent layered SVG characters. Eight choices each for eyes, noses, mouths and hair, plus six skin tones (24,576 combinations). Includes black frames with opaque white lenses, brown moustache, and black moustache with connected goatee. Parts combine freely for feminine and masculine characters. Shared renderer covers controllers, lobby, TV, scores and results. Reduced-motion preference disables blinking.

Validation: TypeScript and production build pass. Exhaustive numeric encoding round-trip; database tests cover invalid IDs, new joins, own-avatar edits, legacy IDs, TV sync, host rejection and in-game edit lock. Browser test covers 320/390/1280 widths without horizontal overflow, selection, join, persistence across reload, editing and TV rendering. Live database verification uses rollback-only fixtures. No new database privileges or tables. Existing 0–9 values remain supported.

Rollback: GitHub branch backup/4.3.2-before-character-builder retains the previous deployed source and built site. The additive avatar range can remain in place when rolling back the frontend; no player data is deleted. Feature branch feature/4.4.0-character-builder records this implementation. The earlier layout, host-default TV and result-music requests are still pending and are outside this release.

## 4.4.1 — Illustrated character layers and intro handoff

The approved illustrated atlas is packed into 40 alpha WebP parts, replacing the simple SVG drawings. Eight head bases extend the numeric encoding to 32,768 combinations; old IDs retain their encoding. A single SVG group owns the subtle sway so every feature stays aligned, with reduced-motion support. Source atlas and deterministic crop/encoding script are retained under scripts/; only small encoded parts ship in site/.

Intro audio crossfades into the supplied lobby track during the final three seconds, retaining one lobby audio element and its playhead through navigation. Skip uses a shorter fade. Mute/music-off cancels the transition. Existing writing, results and final fanfare tracks are unchanged.

Checks: TypeScript/build; exhaustive encoding and backend authorization/TV/legacy tests; 320/390/1280 browser flow, all 40 image loads, one animation rig and reduced-motion disable; timed intro regression and complementary crossfade volume/persistence/mute tests. Live verification uses rolled-back fixtures. Database column widening preserves the existing avatar broadcast trigger and permissions. Previous deployment is preserved at backup/4.4.0-before-illustrated-figures. Broader layout/host-default-TV/result-music requests remain pending.

## 4.4.2 — Classic Mort1 picker and 18-second intro

Restored the pre-builder Mort1 portraits and accessible ten-choice radio picker. The original face atlas and its CSS cropping are unchanged. The builder stylesheet is no longer imported. Existing encoded player IDs map deterministically to classic portraits for matching phone/TV display without changing room data; saved local preferences normalize to the classic 0–9 range.

The intro starts with sound on, attempts playback without a gesture, and retains the sound button/hint for blocked browser autoplay. The 18-second timeline includes a fade from 15.5 seconds; the fade finishes before the scene closes. Skip, manual mute, lobby music opt-out and one lobby playhead are preserved. A completed fade is not restarted at scene cleanup.

Validation: TypeScript/build; local browser checks for ten sprite positions, 320/390/1280 widths, compact picker height, selection/join/edit/reload, saved builder preferences, legacy-room preservation and shared 1920px TV rendering. Audio tests cover natural timing, automatic unmuted startup, gradual natural/skip fades, mute, music opt-out, blocked autoplay and session replay guard. Existing backend is retained without a production migration.
