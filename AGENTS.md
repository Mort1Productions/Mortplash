# Mortplash – Development Rules

- Preserve existing functionality unless explicitly instructed otherwise.
- Identify the root cause of bugs before implementing fixes.
- Avoid temporary workarounds and unnecessary complexity.
- Always consider both mobile and TV layouts.
- Maintain Norwegian and English language support.
- Protect existing Supabase data.
- Never interfere with other games sharing the database.
- Keep audio transitions smooth.
- Avoid unnecessary network requests.
- Test for regressions before deployment.
- Maintain version numbers and a changelog.
- Never claim that a test passed unless it was actually executed.
- Keep stable versions recoverable through Git.
- Report unresolved issues and limitations.

## Active avatar set

- The original eighteen poo characters plus ten new characters are active (28 total), each with a slow three-frame idle sprite. Respect reduced motion and hidden-tab pause. Show eight random choices and pin saved selection.
- Keep all colleague/Mort1 face files intact in `public/avatars/colleagues/` and `public/avatars/memes/`. Their original catalogs are retained in `src/face-avatar-catalog.ts` and `src/face-avatar-files.ts` for switching back.
- Never delete or overwrite retained faces when changing the active set. Map old IDs for display without rewriting database data.

## Retained Mort1 face art direction

- The original eight Mort1 cartoons in `public/avatars/memes/` are the authoritative Mortplash avatar style. Use these actual images as visual references for every new person and expression.
- Match their bold dark outlines, simplified warm shading, exaggerated cartoon proportions, expressive features and chunky illustrated hair. Keep each colleague recognisable within this shared style.
- Avoid realistic skin/pore texture, individually rendered hairs and photorealistic facial proportions. Earlier detailed colleague drafts and `docs/avatar-art.md` v5.6.3 describe a superseded direction, not the canonical style.
- Vary the meme expressions between people; some overlap is welcome. Different memes must still share the same Mort1 cartoon rendering style.
- Deliver small, transparent 256×256 WebP floating heads. Preserve complete hair, ears and chin; each open eye has exactly one iris and pupil.
- Preserve the original Mort1 drawings and existing avatar IDs. Do not treat an expression preference as permission to change the established art style.

## Hosting and request budgets

- Keep Cloudflare hosting asset-only on Free; serve images/audio/graphics as static assets, with no Worker proxy for gameplay and no run_worker_first catch-all.
- Use Supabase Realtime invalidations for player and TV updates; fetch authorised state, never broadcast private answers or credentials. Keep a slow watchdog, disconnected fallback, hidden-tab pause and prompt deadline refreshes. Minigames use authenticated compact reads, a short TV-prioritised server lease, two-second driver checks, score invalidations and five-second follower fallback. Preserve authoritative scoring and timely bot progression.
- Coalesce broadcast bursts and prevent overlapping state reads. Back off on failures; do not add high-frequency background polling.
- Preserve release sources/assets in GitHub; Cloudflare deployment retention is not a backup. Record version/changelog and verify recovery before replacing stable releases.
- Keep logging limited; never log credentials, player tokens or private answers. Static-asset hosting has no gameplay Worker to instrument; Supabase API failures require Supabase logs.
- Check Cloudflare request analytics and Supabase Edge Function usage separately before proposing a paid plan. Do not add API polling just to monitor usage.

## Theme and menu content

- Keep question banks in `src/themes.json` and `src/content-additions-610.json`; browser navigation imports only `theme-metadata.json` to avoid downloading all questions. Maintain paired Norwegian/English ordering.
- New prompts must append without overwriting existing or user-edited data; migrations must be repeatable. Theme selection and reusable question pools prioritize per-host unseen then least-recently-shown content; paired translations share a normalized English key, and only actual presented questions enter private history. Never overwrite user-selected valid themes. Retain the legacy question ordering for recovery.
- Keep shiny menu motion local and restrained during gameplay; support reduced motion and hidden-tab pause.

## Deploy command
When the owner says Deploy, implement all approved outstanding changes, run available checks, merge and publish, verify the live version, and explicitly report any remaining blockers. A commit or pull request alone is not deployment.

## Presentation language
All interface labels, menus, instructions, results, error messages, artwork and announcer cues must remain English regardless of question language. Norwegian and English content selection remains independent. Retain legacy Norwegian translations and artwork for future use. Test both question languages on TV and mobile.

Use the English illustrated theme editions throughout the interface, including the roulette. Keep the original Norwegian atlases on the server for recovery. Do not substitute text-only theme cards. Question language remains independent.

## Gameshow audio and presentation
- Only the host/TV plays gameplay audio. Keep background music running through writing, voting, shortlisting and results. Crossfade when changing tracks; respect sound preferences and hidden-tab behavior.
- Keep a single shared audio context across host navigation. Announcements use retained recordings, play once per event and duck background music; the fanfare is reserved for a completed game.
- Round announcements use a completely opaque background with English round artwork. Do not shorten player answering time to accommodate a TV interstitial.
- Coin reward audio must be once per results transition, not once per player/particle. Bound particle counts and respect reduced motion.
- **Audio synchronization is mandatory.** Every sound file, sound effect, announcer cue and music transition must match the corresponding visible gameplay event on the host/TV. Derive audio, animations, score count-ups and scene changes from a shared presentation timeline and event identity, not unrelated timers. Coin sounds must coincide with visible coin arrivals and score increments; never play reward audio during the answer reveal. Respect clip durations, prevent stale, duplicated or overlapping cues, and handle late state updates, refreshes, reconnects, background tabs and disabled sound without replaying obsolete events. Test synchronization whenever gameplay timing, graphics, audio assets or presentation changes; report actual browser/audio testing separately from automated timing checks. Do not add network polling to synchronize audio.

- Audio reliability: all gameplay soundtrack scenes go through the persistent soundtrack controller. Keep the outgoing track until the incoming play promise succeeds, time out pending playback, ignore stale async completions, and exercise rejection, stalling, rapid transitions and one-shot fanfare in deterministic tests. The opt-in audioDebug panel is local-only and must not expose credentials.

- Theme artwork: use generated illustrated assets for new theme logos, matching the glossy gameshow style; keep original atlases. Do not use flat programmatic replacements.
- Mobile: readable text takes priority over forcing everything into one viewport. Keep background fixed; allow internal vertical scrolling as needed, reset scroll on scene identity changes (not state polling), and avoid overlapping player/result viewport locks.

## Game modes
- New games have three rounds. Classic and Quiz share room codes, authentication, avatars, bots, audio, premium rules and lobby settings, but scoring and all-time records are isolated.
- Quiz uses only static bilingual server-side content; never send the correct key, explanation or other players' current answer/score before reveal. Server clocks determine speed points. Do not include private/internal themes in the Quiz roulette. Reuse broadcasts, deadline reads and existing hosting; no per-second network timers or AI generation during a game.
- Apply backend/quiz-update.sql then backend/quiz-seed.sql before the 7.0.0 frontend deployment. Verify backend/test-quiz-live.sql and Classic regressions; preserve existing rooms.

## Host access and private content
- Only authenticated Mort1 may host Classic or access internal/custom themes and word administration. Every other host is Quiz-only, including guest. Enforce server-side; reject legacy create routes and never trust client identities. Classic remains visible with a padlock but disabled. Default to Quiz unless the server grants Classic. Never commit passwords or password hashes. Test mode and theme switching, word access and authorized Quiz and Mort1 Classic creation.

## PUBLIC / PRIVATE classification
- PRIVATE by default: all new custom questions, words, answers, internal jokes, personal references, user suggestions, identifiable colleague portraits and sensitive artwork. Preserve private material; never automatically publish it.
- PUBLIC: reviewed general Quiz content, approved shared branding and generic poo avatars. Quiz must select only explicitly public database questions, including numerical questions; editing approved content resets approval. Existing public Quiz bank is a compatibility snapshot, not a blanket approval of future additions.
- Mort1 is the sole private-content host. Private assets must not be published as static public files or embedded in public JS. Preserve their originals in private storage/source control. Do not rely on CSS, hidden menus or unlisted URLs as access control.
- Never commit credentials or user-specific content to a public repository. Public assets may be inspected without playing. Review source, build output and deployment access before public release. Full content review and public repository visibility must be checked separately.

## Visual-first UI philosophy
- Explain nothing unless necessary for the player to understand or act. Prefer recognizable symbols, illustrations, animation and clear visual states over explanatory text. Remove redundant headings, subtitles, descriptions, status labels and instructions; keep only essential words, questions, choices, errors and safety/permission information.
- Use accessible names for icon controls, keyboard/focus support and short hints only when an icon alone is ambiguous. Never hide essential gameplay information or rely on color alone.
- The game-mode menu uses three visual cards: Classic (large, unmistakable padlock when restricted), Quiz, and an unavailable future mode marked with a prominent question mark. No extra descriptions, no invented name or release date; the future mode cannot be selected by anyone. Desktop/TV should use screen space; mobile adapts without unnecessary scrolling.

## Equal priority: mobile, desktop and TV
- Mobile and desktop are equally important supported experiences, not primary and secondary versions. Design responsive layouts for each screen and input type; desktop must not look like a narrow mobile app, and mobile must not be a squeezed desktop layout. TV is a distinct shared gameshow display, readable at a distance.
- Keep gameplay functionality, permissions, scoring, question content and essential information consistent across devices. Adapt layout, typography, spacing, control placement and presentation density, not game rules. Support touch, mouse and keyboard; use comfortable touch targets (aim for at least 44 CSS px), visible focus and safe-area insets.
- Use available space intelligently; avoid tiny controls, clipped content, horizontal scrolling, accidental document scrolling and overlap. Preserve readable text; permit intentional internal scrolling when content is long. Account for mobile browser toolbars, dynamic viewport, onscreen keyboard, rotation, resizing and browser zoom. Keep important actions reachable.
- Every UI change must be verified on representative phone widths (320, 390 and 430 CSS px), desktop (1280x720 and 1920x1080) and TV where relevant, including long text, both question languages, 1–12 participants, restricted/owner accounts and keyboard/input states where applicable. Test real Chromium and mobile WebKit when available; distinguish emulation from physical iOS/Android checks. Report any untested cases; do not claim device verification that did not happen.
- Fix cross-device regressions before release. No layout change may solve one platform by breaking another. Keep animation and network overhead low; respect reduced motion.

## Mortplash design manifesto
- Show, don't tell. Every screen matters. Less is more. Game, not website. Every action matters. Keep the flow. Easy to learn. Controlled chaos. Consistency is king. Performance first.
- Privacy by default; quality over quantity; no regressions; fair gameplay across devices; audio-visual harmony. Provide immediate feedback, keep ordinary gameplay calm and readable, reserve spectacle for milestones. Avoid needless waits, manual transitions and redundant confirmation prompts, without compromising important actions or security.
- Simple to play. Spectacular to watch. Fun to master.

## Calm motion
- Keep the background illustration and palette stable during a round. Change palette at round boundaries; reserve major scene changes for lobby and final celebration. Do not cycle colors by question number.
- Reuse existing artwork and three-frame avatar sprites. Only small whole-avatar wobbles in the lobby and jumps when coins arrive or the game is won; no replacement sprites, new facial frames, or distracting movement during questions. Derive reward motion from the shared coin-arrival timeline. No extra network requests or server timers.
- Use at most eight quiet game-specific lobby decorations (four on phones); pause decorative motion in hidden tabs and respect reduced motion. The approved transparent Mort1 Productions WebP must retain its exact artwork and alpha; keep the original studio logo as recovery fallback. Use subtle entrance, float, glint and sparkle, without changing intro audio timing.

## Animated textures
- Give Classic, Quiz and the unavailable mystery tile distinct seamless CSS/SVG patterns behind fixed icons and labels. Use the same low-cost visual vocabulary on primary actions, Quiz choices, Classic votes and wagers. Keep locked/disabled controls legible and preserve gameplay state colours. Give all equivalent answer options the same motion treatment; never hint at the correct answer. No external texture requests, videos, new sprites, animation libraries or server processing. Respect reduced motion and hidden tabs. Keep gameplay backgrounds stable and TV answer reveal static.

## Vibrant motion and artwork transfer
- Prefer vivid purple Classic, rich gold Quiz, muted charcoal/purple mystery; MC answers blue/purple/orange/gold, true green and false red. Keep readable text, equal motion across equivalent answers, clear locked/chosen/correct/wrong states. Make motion apparent at rest on both phone and PC, not only on hover. Read-only TV answer tiles animate while the question is active, then settle on reveal. Keep secondary controls quieter but consistent.
- Use :where for low-specificity shared texture defaults; test computed pattern, opacity and transform in a real browser, not just source string checks. Respect hidden tabs and reduced-motion preferences. Do not override accessibility settings.
- Preserve exact approved artwork; verify the binary Git blob SHA matches the local optimized image and check the alpha channel. When direct binary transfer is unavailable, use an authorized text transport with base64, verify the decoded blob checksum, and never silently substitute artwork. Delete only temporary transfer files created for the task.

## Player identity and answer reveal
- Assign a stable vivid personal colour from the existing unique room slot (12 slots), shared across personal action buttons, lobby avatars and score accents. Never infer it from score, avatar or nickname, never use it to identify an unrevealed Classic answer, and never replace Quiz option palette or correct/wrong states with player colours. Preserve avatar art, answer layouts, reward and audio timing. Correct Quiz answer must stand out through contrast, a large accessible checkmark and a short local animation; dim incorrect choices and stop their moving textures. Keep reduced-motion and hidden-tab behavior.

## Main menu and Classic vote palette
- Host action must look inviting and as polished as Play; use its own vibrant purple treatment and a host-screen icon, not a padlock. Keep real access restrictions on restricted game modes. Classic choices use distinct blue, purple, orange and gold by displayed answer position, consistently on TV/mobile, including special votes. Never bind an unrevealed answer colour to its author. Preserve identical texture treatment and selected/own/disabled feedback.

## Administration and capacity
- Never embed the full Game controller in an admin panel; no game sync, bot driver, gameplay actions or additional soundtrack. Reuse existing server authorization for room and content management. Cloudflare analytics route must check the Mort1 session on the server; no tokens in source/client/logs, no broad Worker-first routing, no fake zero for missing analytics; cache for ten minutes and stop polling when hidden or closed. Cloudflare static assets and Supabase gameplay remain independent. Keep correct Quiz answer checker animation active until reward transition; incorrect answers static; respect reduced motion, hidden tabs and existing audio clock.

- Admin UI must reuse the actual Words dialog, tab, form and row styling instead of creating a separate dashboard aesthetic. Keep content inline and lazy-mounted; keep admin access, capacity cache and room ownership restrictions unchanged.

- Royal intro is main-menu-only once per browser-tab session. Host/player/admin/TV routes never trigger it; preserve gameplay cues and mute. Keep dashboard runtime variables across GitHub deployments with keep_vars; never expose binding values. Verify authenticated capacity after credential restoration.

- Mortplash is an extravagant, vibrant gameshow: more spectacle is welcome where it celebrates players. Replace solid avatar colour tiles with floating, rotating coloured lightbursts; preserve the exact avatar portraits, use the established slot colours, pulse on synchronized rewards and go gold for the final winners. No new asset requests, no anonymous-vote identity leaks, no hidden-tab or reduced-motion animation. Keep names and controls readable even at 12 players.

## 7.6.0 content expansion release gate
- Follow docs/qa-content-expansion-760.md. Treat round-two-only Classic theme selection as a state-machine change, not a cosmetic move. Preserve existing opening, minigames, scoring, finale, access restrictions, active room compatibility and synced audio. Update legacy fixtures and test with current schema; do not report tests passed without execution. Verify all required content, privacy, Excel round-trip, wagering, reconnect and browser cases before publishing. Never silently delete omitted import rows. No production deployment without explicit Deploy and verified required checks.


## Smart TV compatibility
- Keep /tv as a Smart TV-optimized alias of the existing host/TV routes, not a duplicate game, backend, auth model or question catalog. Preserve /host, /play, /screen and existing scoped share links; maintain /tv throughout room navigation. Detect native Smart TV browsers without changing normal desktop/mobile behavior.
- Prefer local capability checks/fallbacks to global browser polyfills or fragile user-agent-specific logic. No unavailable crypto API may throw during module startup; retain strong randomness for device secrets and credentials, and fall back to full state reads if the optional minigame lease ID cannot be created. Preserve realtime, timing, permissions and scoring.
- Keep an independent, minimal startup failure/reload screen even when the app bundle cannot execute. Never expose raw errors, room secrets, credentials or request bodies. No new game polling or diagnostics requests. Leave synchronized reward/answer/audio animations intact; only reduce decorative background effects on TV. Keep remote focus visible and leave text entry/native activation alone.
- Target and regression-test recent LG webOS (Chromium 120 generation) and comparable Samsung Tizen/Smart TV browsers; check a near-version real Chromium plus current Chromium, old/missing browser APIs, /tv and old routes, phone/PC widths, permissions, scoped TV token and reload. Keep browser emulation separate from actual physical TV testing; support older TVs on a best-effort basis and never claim device certification without testing.

## Opt-in Kids mode and display options
- Kids is a server-authoritative, per-room lobby option, OFF by default. Never convert existing rooms or change standard questions, custom words, modifiers, access rules, scoring, animations or records. Existing host permissions (Mort1-only Classic, other hosts Quiz-only) apply equally. Freeze Kids mode at start; reject legacy clients for Kids rooms rather than falling back to normal content.
- Maintain separate bilingual, reviewed Kids pools. Never use adult/private/custom prompts, standard bot answer pools, unapproved themes or a normal question as a fallback. Keep Kids history and normal highscores separate; exclude Kids from the standard all-time list while retaining scoreboards, rewards and virtual-coin scoring inside the room. Use child-friendly timers and choose only reviewed minigames; do not change normal timing. Basic server filtering of names and free text is best-effort, not a guarantee; adult supervision remains important. No external moderation network calls or child accounts.
- Display mode is a local preference (Automatic / Standard / Smart TV), never a new game rule. Keep the /tv shortcut and automatic TV detection; explicit preferences override detection. No extra network requests or changes to game transitions.
- For capacity diagnostics use Cloudflare's documented GraphQL Time! variables; bind secrets server-side, cache ten minutes, distinguish missing configuration/permissions/query failures from real zero usage, use compatible request timeouts. Never assume an unverified token is configured or invent account usage. Continue showing separate Mortplash room/estimated Realtime capacity.

## Lobby control refinement and release names
- Retain the large Classic, Quiz and mystery mode cards. Use compact EN/NO language controls and a clearly selected accessible Kids switch. Keep the owning host's language choice authoritative, while read-only screens show the setting. Group device-only audio/display options; remove Words shortcuts from lobbies/host menus, retaining the private admin word bank and all data.
- Sound effects and music default ON on the host/TV only; distinguish enabled but browser-locked from explicit mute, remember device preferences and unlock on an ordinary user gesture. Changing music must not override a deliberate master mute. Do not change event timelines or replay obsolete cues.
- Production releases are plain major.minor.patch; reserve preview suffixes for unpublished test builds.

## Room joining, Family Friendly and anticipation
- Keep the game-mode cards large. Group language and Family Friendly in a single horizontal settings bar; keep the server's Kids mode data and access semantics unchanged. Admin and Options are compact controls, with 44px icon targets on small phones.
- Generate the room QR locally from the public origin and /play?room=CODE only. Never include screen/host/player credentials. Use opaque cream, dark plum and four quiet modules; validate actual QR decoding and direct join prefill. Retain manual code.
- New supported rooms get a 2-second server-authoritative anticipation beat for Quiz writing/guessing/wagers and Classic writing/voting. Arm the full original input duration after prompt preparation; reject early submissions on the server, keep bot wake and speed scoring based on the same deadline-minus-duration clock, never restart countdown on reconnect. Keep existing rooms, minigames, content and results rules intact; let new input windows take priority over a stale local result hold.
- Fullscreen is a local, gesture-triggered preference on main menu, host options and player views. Check browser capabilities and fullscreenchange/exit; never fake fullscreen or force orientation/zoom. Provide a concise help state where unsupported, including iPhone Safari. Keep gameplay controls reachable.

## Unified lobby and sound handoff
- Display the public room code exactly once, beside the QR, with the player count, roster and compact bot controls in a single room card. Keep avatar identities, labels, QR prefill, large mode cards, and both languages. Owner-only bot adjustments reuse the existing server action and capacity limits; read-only screen links and players never gain bot control. Validate zero and twelve participants, 44px touch targets and long names.
- Never pause the outgoing soundtrack before the incoming play has succeeded, including fixed-volume iOS-style browsers. Preserve its own gain while the incoming track loads; use a temporary lobby loop if it reaches the end and an immediate handoff (not an unsupported fade) on fixed-volume platforms. Verify delayed/rejected playback and real media progression separately from physical-device sound.

## Learn – private family practice
- Learn opens inline with Classic and Quiz. Only Mort1 may view enabled featured profiles or play. Verify host authorization on every action. No child login or direct public profile access. Never publish actual profile data or credentials.
- Keep settings per profile, with five difficulty steps and at least one of maths, Norwegian to English and English to Norwegian. Preserve server-authoritative questions, progress, permanent avatar unlocks and five coins per correct answer (derived from the lifetime correct count; never reset progress or unlocks). Norwegian learner labels are allowed. No speed bonus or deductions.
- Keep Options and Admin together. Use the custom illustrated flag assets and accessible control names across platforms.

- Learn uses the Quiz answer texture and an education-themed lobby animation. A single short, local five-coin sequence follows a correct answer; scope the canvas to the open Learn dialog so it is visible above the browser top layer. No changes to multiplayer scoring, reward timing, or privacy.

- Keep game creation title-free; retain capacity next to the host identity. Lobby tints are purple for Classic, gold for Quiz and green for Learn; do not tint active multiplayer rounds. Learn advances automatically after correct rewards or a readable wrong-answer reveal, pauses when hidden or collecting/selecting avatars, and never duplicates a question advance. All five slider settings use distinct reviewed Bokmål/English word pools in both directions.

- Learn is for Norwegian second-grade practice: count, compare, number bonds, add/subtract, patterns, odd/even, place value, clocks and shapes; multiplication/division only when enabled at high levels. Familiar everyday English words and short phrases only; picture prompts and on-demand local pronunciation recordings. Never reveal an English translation in the voice payload before answering Norwegian-to-English. Schedule exact missed exercises independently per profile, level and direction, with spaced review after correct answers. Keep the private history inaccessible to clients and preserve lifetime correct counts and avatars. Offer optional 10-question sessions without speed pressure, streak penalties or leaderboard; readable feedback and session celebrations.

## Learn reading and selectable practice (8.1)
- Leave Classic and Quiz game rules untouched. Learn remains Mort1-only, with individual profile settings and preserved progress, five coins per correct answer and avatar unlocks. No child password prompt and no recorded/synthesized voice; retain synchronized coin feedback.
- Use the locally bundled Microsoft Fluent Flat reading SVGs only for recognizable, concrete vocabulary, retain the upstream MIT license and verified provenance manifest, and avoid external asset requests. Lowest difficulty focuses on short familiar Bokmål words; harder bands introduce longer words and short phrases.
- Keep the three creation panels equal in height at each responsive width; reserve a common options area, keep the mode tiles and room list stationary, and use secondary dialogs for detailed exercise/modifier settings. Crossfade lobby tint/decorations in 800 ms, respect reduced motion and pause hidden animations.

## Cinematic end credits (8.2)
- Classic and Quiz share a humorous Mort1-only credit roll after the final winner and scores; no auto-roll for aborted or reopened finished rooms. Always make skip reachable from the first frame, also during the score hold; Escape/TV remote activation must dismiss instantly. Keep player scores available, never force the roll on player phones, and offer a persistent host-device Options switch. Learn remains unchanged.
- Credits are local presentation, not a new game phase: no added polling, scoring or game mutations. The sole host display plays a dedicated original track through the persistent soundtrack controller; fade or stop on skip, mute, exit, completion and hidden-tab changes; never restart the old fanfare after credits. Use a single transform animation, pause while hidden and use a static scrollable alternative under reduced motion.

- The credits are a compact purple-and-gold Mortplash celebration, not restrained film typography. Use two-column department cards on desktop/TV, a readable single column on phones, a 78-second roll and a bold Mortcoin/confetti finale. Reuse the existing Mortcoin SVG and logos; bound particle counts and pause every animation when hidden or reduced. Keep skip accessible throughout.

## Quiz Host & Play (8.3)
- Owner-only opt-in in the Quiz lobby, compact beside Start game. Join through the ordinary player action with a separate local participant token scoped to host username and room. Never reuse or overwrite an unrelated /play token, disclose private selection to other displays, or bypass timing, capacity, modifiers or scoring. Verify ownership before using the personal snapshot, keep one room sync and fall back to the existing screen view when not participating. Preserve all normal modes, read-only TV links, host controls, live results and credits.
- After joining, retain the real player seat for this Quiz room and prevent local mode switching to Classic; the avatar can still be changed in the lobby. Reconnect on reload with the stored token; no new backend actions, migrations, scoring or polling.
