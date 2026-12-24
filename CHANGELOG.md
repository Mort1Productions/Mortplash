# Changelog

## 8.3.1 – Merry Mortmas
- Optional Christmas film on the main menu and at /mortmas/ with English and Norwegian subtitles. No movie requests on game routes.

## 8.3.0 – Host & Play
- Opt-in Quiz lobby button next to Start game; choose a name and avatar, join as an ordinary player and answer directly on the host screen, including guesses, doubles and wagers.
- One existing room sync, no new API actions or schema changes. Keep separate participant credentials per host/room, prevent accidental use of ordinary player tokens, and restore the participant on reload. Public displays and Classic/Learn remain unchanged.

## 8.2.1 – More is Mort
- Compact, purple-and-gold Mortplash credits with two-column departments on large displays, dense readable mobile cards, falling Mortcoins, and an extravagant gold logo, coin and confetti finale.
- Shorten the roll to 78 seconds, preserve the final score hold, immediate skip, existing soundtrack and optional credits. Reduced-motion/static and low-cost Smart TV variants; no game-state or Learn changes.

## 8.2.0 – Acknowledging Mort1
- Shared Classic/Quiz cinematic end credits: 363 humorous roles, a different selection each game, rare absurd credits, existing Mort1 artwork and an original locally generated music loop.
- Keep the final scores visible for 12 seconds before the roll; always-available skip, Escape/remote activation, optional device preference, no forced roll on player phones or old/aborted rooms. Reduced motion uses scrollable static credits.
- The final host display offers Play again (new-room setup) and optional View credits; players keep their final results. No backend changes, no new polling, no changes to Learn, scoring or room/player data.

## 8.1.0 – Illustrated reading and stable game menus
- Norwegian reading with 179 local, MIT-licensed Microsoft Fluent Flat illustrations, picture/word matching, initial letters and short phrases.
- Maths, Norwegian and English subject controls with detailed per-profile exercise filters and existing difficulty/session settings. Voice playback removed; coin feedback retained.
- Consistent Classic, Quiz and Learn creation-panel geometry, secondary options dialogs, and 800 ms lavender/gold/green backdrop crossfade with reduced-motion support.
- Apply backend/learn-810.sql before deployment. Existing scores, avatars, history and multiplayer gameplay remain unchanged.

## 8.0.0 – Second-grade Learn
- Private per-exercise spaced review, independent for each profile and direction. Five age-appropriate word/phrase bands with optional locally generated English pronunciation.
- Visual questions for quantities, clocks, shapes, number bonds and place value; grade-two mental arithmetic, patterns, parity, plus explicitly optional advanced multiplication/division.
- Readable explanations after mistakes, next-avatar progress, optional 10-question sessions with a finish/continue celebration. Keep all existing progress and five-coin awards, and all multiplayer modes unchanged. Apply backend/learn-800.sql before publishing.

## 7.9.2
- Remove the redundant create-game heading and keep the room quota alongside host identity. Add a warm gold Quiz lobby tint.
- Learn advances automatically after its faster coin animation or a brief wrong-answer reveal; avatar selection remains explicit. Five distinct vocabulary bands with 150 word pairs total support either translation direction. Apply backend/learn-792.sql before release.

## 7.9.1
- Learn awards 5 coins per correct answer instead of 750; previous correct counts and unlocked avatars are preserved.
- Match Quiz answer animation, add a dedicated green learning lobby, and render the synchronized coin flight above the Learn dialog.

## 7.9.0 – Inline Learn menu (2026-12-19)

- Select a featured profile in the host menu, with its current avatar, Mortcoins and progress. Only the owner can load or play profiles. Retire child logins and route old links to the host menu.
- Save five difficulty steps and any mix of maths and both translation directions on Play. Apply backend/learn-790.sql and privately mark the desired profiles featured.

## 7.8.0 – Learn and language controls (2026-12-19)

- Save age levels 5–9 and Maths or Norwegian-to-English practice per Learn profile. Apply backend/learn-780.sql after 770 before publishing.
- Give 750 Mortcoins per correct answer including prior progress, shared across subjects. Keep permanent avatar milestones. Show mistakes, correct answers and practice missed words again.
- Add illustrated language flags, simplify Family Friendly and animate the Learn card and background.

## 7.7.0 – Mortplash Learn (2026-12-19)

- Third mode, reserved for Mort1, with separately enrolled private player profiles and independent Norwegian grade-two maths practice.
- Correct answers build permanent progress and unlock existing avatars; adaptive difficulty, retry practice and a celebratory reveal.
- Private server-side passwords, scoped sessions, parent-managed access, and idempotent answer submission.
- Group Options and Admin in one toolbar on create-game and TV lobby screens; replace emoji flags with a language icon and EN/NO labels, and render a consistent vector Family Friendly icon.
- Includes the 7.6.4 Quiz reward-card layout correction. No changes to Classic or Quiz scoring, rooms or content.

## 7.6.4 – reward layout hotfix (included in 7.7.0)

- Centre one- and two-player Quiz reward boards on browser/TV and centre the unpaired last card for odd groups.
- Give player names their own flexible line, let cards grow to fit badges and long names, and keep scores inside compact phone cards.
- Add Chromium geometry checks for 1–12 players at eight screen sizes. No changes to game rules, audio, scoring or timing.

## 7.6.3 – 2026-12-19

- Consolidate the public code, scan-to-join QR, roster and player count into one adaptive room card. Keep large mode cards and existing settings.
- Restore authenticated owner-only add/remove Mortbots in the TV lobby, using the existing server capacity and permissions.
- Preserve the outgoing lobby track while playback buffers or is rejected, retain the old recording across its end if needed, and switch immediately on fixed-volume browsers after playback starts. Keep crossfades where supported and avoid the second track’s measured leading silence.
- No backend, content, scoring or game-clock changes.

## 7.6.2 – 2026-12-19

- Unified horizontal language / Family Friendly lobby settings, compact Admin, and a locally generated high-contrast room QR code.
- Two-second server-timed anticipation for new Quiz questions, numerical guesses, final wagers and Classic writing/voting. Full answer windows and scoring remain intact; existing games and minigames retain their timing.
- Animated gold-ring phone countdown and synchronized TV unlock cue.
- Fullscreen controls for main menu, host and player screens wherever browser support permits, with an honest iOS/browser fallback.

## 7.6.1 – 2026-12-19

- Restore plain numeric version names for production. Reserve preview suffixes for unpublished tests.
- Keep large Classic, Quiz and mystery cards. Compact bilingual question-language selectors and polished native accessible Kids switch on host/TV, with ownership enforcement and persistent room preferences. Group local sound, music and display controls under Options. Remove the Words shortcut from host menus; retain private admin word bank and all existing data.
- Sound and music default on; distinguish browser-locked audio from explicit mute and remember separate music preferences without overriding the master mute. Preserve player silence, cue timing, media controller and all game rules. No database changes.

## 7.6.0-preview.3 – 2026-12-19

- Add a per-device Automatic / Standard / Smart TV display setting while retaining the normal URL and /tv shortcut.
- Add optional, server-authoritative Kids mode, off by default, with 86 original bilingual Classic prompts and 69 Quiz questions, isolated theme/word/bot pools, child-friendly time limits, safe minigame rotation, and basic server-side nickname/answer filtering. Normal mode content, scoring, permission rules and global records remain unchanged.
- Fix Cloudflare analytics query timestamp types and older-browser request timeouts; distinguish setup, account/permission and query errors without fabricating usage. Runtime analytics credentials still require verification.
- Isolated current-schema and observed live-function migration rehearsals, full Kids Classic (both languages), Quiz modifier flows (both languages plus standard), TypeScript, content-expansion, build and room-sync checks passed; see docs/kids-mode-761.md. Published to production on 2026-12-19; reviewed Kids seed remains private.

## 7.6.0-preview.2 – 2026-12-18

- Add /tv as a Smart TV entry to the same host, login, room and display flow. Preserve existing host/player URLs, scoped TV tokens, access rules and server-side logic. Detect native TV browsers, skip the decorative main-page intro there, preserve timing-critical effects and add visible spatial keyboard focus.
- Prevent eager startup failure when randomUUID is unavailable, use secure getRandomValues or omit the optional minigame delta lease when no strong random source is available. Accommodate legacy media query listeners and media play return values. Target older Chromium syntax and keep a plain HTML startup failure/reload interface.
- No database changes, new content publication, new gameplay polling, account changes or new art. Passed typecheck, build, preview DB/content, deterministic audio, room-sync, 12-player TV results, Smart TV browser checks in Chromium 119 and 158, and intro browser checks in Chromium 119. Legacy host/music browser suite has an identical outdated-label failure on the deployed baseline; existing 7.6.0 technical-preview limitations and physical LG/Tizen/WebKit checks remain outstanding.

## 7.6.0-preview.1 – 2026-12-16

- Technical preview of the private Question Bank, editable Excel exchange, explicit publication/withdrawal, public word-submission retirement and Classic round-two theme selection.
- Preserve all existing live Quiz questions and Classic prompts. The expanded candidate collection remains private and unapproved; no draft questions are activated. Final Gamble uses reviewed harder questions only when eligible records are available, otherwise retains the existing scheduled True/False question.
- Isolated automated database, TypeScript, audio timing, UI source checks and build passed before version update. Production migrations rehearsed in a rolled-back transaction. Full device/browser verification and final content review remain outstanding.

## 7.5.11 – 2026-12-16

- Extravagant floating avatars: vivid rotating player-colour lightbursts, soft halo, shadow, synchronized reward pulse and golden final-winner celebration. Original avatar portraits, animations, premium badges and anonymous voting retained. Pause lightburst motion in hidden tabs and respect reduced motion. No new assets or gameplay requests.
- Restore the original spoken Mortplash logo cue: mark successful playback rather than attempts, use the shared gesture-unlocked audio context, retry during the visible reveal and unlock with mobile touch interactions. Sound defaults on; explicit mute and browser autoplay rules respected.
- Prevent rapid Mortbot sound stacking, stale phase cues and overlapping music tracks on devices without writable media volume. Keep desktop fades, original music, announcements and scoring. Reduce mobile reward oscillator load and soften interruption envelopes; prioritize result music.
- Reset the mobile viewport when the answer reveal transitions to the reward scene.
- Executed isolated deterministic cue-gate and soundtrack tests against committed source logic (rapid four-bot events, fixed-volume media exclusivity, desktop fade/mute). Avatar styling and synchronized pulse source checks passed. Full project build, physical iOS/Android playback and Cloudflare publication need separate verification.

## 7.5.10 – 2026-12-16

- Replaced 85 word-bank records (72 accepted, 13 dismissed), 100 bilingual private-theme prompts, two bilingual Classic prompts and internal bot/fallback content with general-purpose humour. No reduction in game content.
- Preserved all minigames, graphics, accounts, highscores, and the eggplant premium trigger with its existing five-percent bonus.
- Applied and verified live database migration: 336 accepted words, 50 theme prompts per language, 384 Quiz questions; old targeted rows and fallback references absent. Privacy, host access, capacity and Quiz modifier regression tests passed. Older full-flow test fixtures require updated host permissions; full device/browser checks and Cloudflare publishing verification remain outstanding.

## 7.5.9 – 2026-12-15

- Live backend: global 10-room admission limit, one reserved Mort1 slot, existing 3-room per-host limit and transaction-level admission lock. No interruption of ongoing games on admission failure.
- Mort1-only server capacity API, active room overview, estimated Realtime connections, warnings and explicit inactive-room cleanup after 15 minutes. Rollback-only production integration test passed; fixtures removed.
- Frontend source: server capacity panel alongside Cloudflare usage, manual refresh and Supabase usage dashboard link. Actual Supabase account usage and 50–100 simultaneous client load test still pending. Frontend build/device and deployment verification pending.

## 7.5.8 – 2026-12-14

- Royal intro only on main menu, once per browser-tab session; direct host, player, TV and admin routes bypass it. Fade intro to quiet menu; normal host controls retain existing game music. Respect mute and blocked autoplay.
- Preserve dashboard-managed runtime variables with Wrangler keep_vars. Mort1-only capacity error identifies missing binding names, not values. Restoring existing missing credentials requires Cloudflare dashboard; live usage remains unverified.
- Updated intro route/source and missing-binding tests. Browser regression tests updated but not yet run.

## 7.5.7 – 2026-12-14

- Admin Controls reuses the actual Words dialog shell, gold tabs, typography, form inputs, compact rows and close control; removes the competing purple dashboard and legacy dialog overrides.
- Overview, Rooms and privileged Content tabs; existing Words functionality is rendered inline, only when opened, without a nested dialog. Capacity mounted only on Overview; existing cache and authorization unchanged. Direct room link opens Rooms. Norwegian/English labels retained.
- No database, Worker, gameplay or sound changes. Automated shared-style and isolation checks; authenticated browser/device verification pending.

## 7.5.6 – 2026-12-14

- Dedicated admin panel replaces embedded game controller: room list, authorized end/delete actions, existing word/prompt moderation, account and room-list statistics; no duplicate room sync or game audio.
- Add Mort1-only Cloudflare capacity panel and narrow protected analytics route with daily reset and cache. Live analytics credentials still required. Static assets and gameplay unchanged.
- Continuous bright green checkerboard correct-answer reveal, stronger glow, bounce; wrong answers remain static. Existing timing preserved.
- User/Premium write management and full Quiz catalog editing remain pending a safe API. Third game remains placeholder. Automated authorization and visual-scope tests added; full browser tests pending.

## 7.5.5 – 2026-12-14 (unreleased)

- Restyle Host a game as a vivid purple card with a monitor icon, readable text, animated diamond pattern and matching Play card depth.
- Give Classic voting separate blue, purple, orange and gold answer-position colours, consistent on TV and player screens; preserve anonymous authors and personal player colours separately.
- No gameplay, audio, database or network changes. Automated palette and menu checks added; browser and physical device checks pending.

## 7.5.4 – 2026-12-14

- Quiz correct-answer reveal: luminous green highlight, large checkmark, short bounce/shine; dim and stop textures on incorrect choices, distinguish a player's incorrect selection. Preserve reward/audio timing and answer layout.
- Twelve stable player colours from the existing unique room slot. Personal action buttons, lobby avatar backplates and scoreboard accents match the player. Keep Quiz option colours independent and Classic voting anonymous.
- No database changes, extra gameplay requests or avatar artwork changes. Automated colour and reveal checks added; physical device testing pending.

## 7.5.3 – 2026-12-14

- Fix specificity conflict that overrode game-specific texture settings. Brighter and faster seamless motion, with visible Classic speech bubbles, Quiz Mortcoins and mystery stripes. Extend textures to secondary actions and lobby controls. Remove old competing sheen layers. Keep reduced-motion support.
- Apply agreed quiz palette (blue, purple, orange, gold; green/red True/False), preserve answer reveal colours and lock semantics. Animate read-only TV answer choices during active questions, settle at reveal.
- Increase visibility of pre-game and lobby decorations without affecting gameplay backgrounds.
- Add verified approved transparent non-wizard D20 studio logo and preserve the original fallback. Existing avatars and audio timing untouched.
- Chromium fixture: desktop and 390px mobile animated control transform changes verified, plus hidden-tab and reduced-motion behavior. Full app/physical device testing pending.

## 7.5.2 – 2026-12-14

- Nintendo-inspired seamlessly moving Classic, Quiz and mystery card textures. Preserve the Classic lock and disabled mystery card.
- Reuse small embedded SVG texture tiles for primary actions, Quiz answer buttons, True/False, Classic voting and wagers. Preserve reveal colours and reduced-motion support.
- More visible game-specific lobby background decorations, also on the main menu and selected game creation screen.
- Approved transparent studio artwork remains pending binary transfer; existing original logo remains active fallback. Existing avatar art and reward timing unchanged.

## 7.5.1 – 2026-12-14

- Stable background palette and stage illustration through each round; final celebration retains its own scene.
- Low-opacity game-specific lobby decoration, using existing Mortcoin and icon artwork; four on mobile and eight on wider screens.
- Existing avatar sprites unchanged; gentle lobby wobble, first-coin synchronized small reward hop and two final winner hops. No extra server calls.
- Add subtle studio logo float, glint and sparkle. The approved transparent replacement is not yet in GitHub; the original logo remains the active fallback. Preview build is online; physical device and audio-visual browser verification remain pending.

## 7.5.0 – 2026-12-14

- Visual-first three-card game menu: prominent gold lock for restricted Classic, Quiz, and a question-mark placeholder disabled for everyone. No redundant round descriptions.
- Expand desktop host creation to 860px, enlarge logo and game tiles, place language and bots side by side; keep compact phone layout. Remove public front-page Word Bank control; authenticated Mort1 retains access.
- Record the approved design philosophy and equal-priority mobile, desktop and TV testing requirements.

- Stage PUBLIC/PRIVATE content classification: new and edited Quiz questions default to private, and the public Quiz selector only uses approved questions. Preserve the existing 384-question bank as an explicit compatibility snapshot. Migration applied and rollback-only privacy checks passed on 2026-12-14.
- Exclude retained colleague and inactive face/avatar assets from future public builds; source originals preserved. Verify the remaining mixed artwork atlases and repository visibility before treating material as confidential.

- Mort1 alone can host Classic or access private themes and word administration. All other hosts are Quiz-only, enforced by the authenticated database gateway, including rejection of legacy creation routes.
- Classic remains visible with a padlock and is disabled for restricted hosts in creation, controller and TV lobbies. Default to Quiz until Classic is explicitly authorized.
- Add Wrangler's required previews configuration; keep asset-only deployment.
- Preserve private content; no credentials are committed. Cloudflare preview build passed the show-polish and Quiz UI suites; manual cross-device browser verification remains pending.

## 7.4.3 – 2026-12-13

- Preserve the full-width Quiz gameplay header introduced in 7.4.2, including centred category and question information.
- Fix desktop theme roulette label alignment: use the actual cabinet plaque bounds, size the text with cabinet width, and constrain the stage to available viewport height. Preserve the mobile roulette, artwork, reveal animation and sound timing.

## 7.4.2 – 2026-12-13

- Replace the Quiz TV gameplay lobby-style status strip with a full-width, responsive header. Logo left, centred category and question progress, round and menu on the right. Move room code, player count and language into the host menu.
- Keep one countdown during answering or wagering and one question/category label. Label the last question FINAL QUESTION, including Final Gamble. Preserve lobby, Classic, phone controls, reveal/reward timing and audio.
- Add regression checks for header contexts, compact screen controls, private wager stage and reward transition.

## 7.4.1 – 2026-12-13

- Fix Closest Wins bot estimates by converting the calculation to PostgreSQL numeric before rounding; prevent a database error that could stall the entire question.
- Bots schedule answers in approximately 1.2–6 seconds and independently lock Final Gamble wagers in approximately 1–4 seconds. Use matching server wake calculations for both phases; preserve existing synchronization and player deadlines.
- Regression test four complete games with 1, 3, 11 and 12 bots, English and Norwegian, including 405 bot answers, 27 numerical guesses and 27 wagers. All six modifier tests also pass. Apply backend/quiz-bots-741.sql after the 7.4.0 migration.

## 7.4.0 – 2026-12-13

- Six optional Quiz modifiers: Double or Nothing, Mystery Question, Closest Wins, Answer Streaks, Underdog and Final Gamble. Enable/disable each in the lobby; new clients default to all six, existing rooms remain compatible.
- Server validates one double per player, uses a nonnegative balance floor, pays 2x mystery, 100/250 streak milestones, 500 underdog bonus when at least 1,000 behind, 300/200/100 closest prizes with shared tied ranks, and a private 15-second wager window before question 15 (maximum 30%; normal correct-answer points plus wager; missed or wrong answer loses wager).
- Keep three rounds and 15 questions. Numeric guesses replace one themed question; add twelve bilingual numeric prompts with unseen-first rotation. No target or other guesses/wagers before reveal.
- TV and phone special banners, numeric input, wager controls, signed score count-ups. Existing reward timeline drives coins; loss-only results use a descending cue at score settlement, not a coin shower. Streak milestones are passive and may stack; special question types and double do not overlap.
- Rollback-only protected API regression tests for all six modifiers and original modes; UI/phase-audio assertions in Cloudflare build. Apply backend/quiz-modifiers-740.sql before publishing.

## 7.3.0 – 2026-12-13

- Desktop/TV Quiz uses the entire stage, with larger questions, choices, countdown, logo, scores and avatars.
- Split Quiz results on every device: answer-only reveal followed by a dedicated five-second coin leaderboard. Remove explanatory countdown text on the answer reveal.
- Host sound and group coin animation share a reward phase boundary and the same irregular arrival schedule; two-column ranking movement animates on both axes. Preserve music, zero-point silence and scoring.
- Add 132 sourced bilingual Quiz questions (52 general, 60 themed, 20 true/false), for 372 total. Store reference links and explanations privately. GeoNames factual reference data is CC BY 4.0; OpenTDB bulk retrieval was unavailable. See backend/quiz-verified-730.sql.
- Verify 372 distinct normalized stems, valid option counts, Quiz API/scoring/privacy, and add split-reveal regression checks. No new API requests or services during gameplay.

## 7.2.3 – 2026-12-13

- Persistent per-host question history in private Supabase storage. Quiz selects unseen questions first, then least recently shown, avoids reservations in other active Quiz rooms and records only the question entering the writing phase.
- Quiz theme rotation prioritizes unseen and oldest themes, excluding internal theme t19. Classic theme draws retain previous cooldown information and respect selected lobby themes.
- Classic prioritizes unused standard/finale prompts, translated theme questions and custom word-bank prompts; records actual presented reusable prompts rather than overwritten defaults. Reverse reveals are recorded at voting. Player-created special-round material is not treated as a fixed question pool.
- Normalized English question keys identify exact duplicate Quiz and themed stems across language variants; no semantic similarity model or network calls. Audited 240 Quiz stems: all distinct after normalization.
- Rollback-only tests verify unseen-first, LRU, language pairing, early exit, theme rotation, private grants and existing Quiz/Classic functionality. Apply backend/question-rotation-723.sql before release.

## 7.2.2 – 2026-12-13

- Remove baked-in purple backgrounds from the approved General Knowledge and True or False illustrations. Preserve their original artwork with genuine WebP alpha and crop excess transparent margins.
- Remove the old radial edge mask and let the player backdrop show through; keep intentional full-screen stage backgrounds.
- Audit active brand, round, result, minigame and theme atlas headers for alpha. Preserve existing transparent assets.
- Add a build regression check for the two quiz assets' alpha flag. No gameplay, database or audio changes.

## 7.2.1 – 2026-12-13

- Retry coin reward audio only within its visible presentation; avoid cancelling active sounds on ordinary state updates; acknowledge late rewards and play a final shower for positive gains.
- Add 30 independently source-checked English/Norwegian questions (10 general, 10 true/false, 10 themed). Preserve the original 210 questions.
- Store evidence URLs and OpenTDB attribution for adapted questions. See backend/quiz-verified-721.sql and /quiz/credits.txt.
- No new dependencies or services; no external API calls during gameplay.

## 7.2.0 – 2026-12-13

- Replace Quiz intro mockups with the two approved illustrated WebP logos; preserve original assets.
- Use a different existing gameplay track each round, with 1.5-second crossfades and persistent playback across questions; keep minigame and winner tracks.
- Delay compact host reward audio until the reward scene is visible. Share irregular coin landing timing between visuals, count-up and audio; vary trajectories, pitch and volume.
- Redesign leaderboard score cards with larger avatars, points, animated position changes and compact layouts for larger groups.
- Add automated asset, reward timing and soundtrack tests. No new services, database changes or audio files.

## 7.1.0 – 2026-12-13

- Adopt a logo-inspired purple, gold, orange, magenta and turquoise UI palette across shared menus and gameplay; retain themed artwork.
- Split mobile Classic and Quiz results into answer/winner reveal and Mortcoin reward screens, using the existing ten-second reveal clock; compact host screens show group awards.
- Fix mobile winner overflow, reduce winner presentation and redundant metadata, format score numbers with thousands separators.
- Move End game into the host menu, simplify quiz question counters and mobile spacing.
- Mask the original Mort1 head, improve the cap shading and General Knowledge intro typography; retain previous assets.
- Extend quiz rendering checks. No database or hosting changes.

## 7.0.1 – 2026-12-13

- Preserve Quiz prompts in the web gateway and frontend; leave Classic question handling unchanged.
- Default new games to English questions; keep Norwegian available.
- General Knowledge intro reuses the original Mortplash logo face with an illustrated general’s hat; retain prior artwork.
- Add quiz prompt rendering assertions. No schema changes or runtime dependencies.

## 7.0.0 – 2026-12-13

- Replace five-round selection with Classic and Quiz; newly created games have three rounds. Existing rooms are preserved.
- Quiz: five general knowledge, five random public-theme and five true/false questions, timed server-validated answers, speed bonus, premium scoring, varied bots and separate all-time highscores.
- Share existing lobby, room codes, music, coin animations and theme roulette. Add a compressed illustrated General Mort1 intro.
- Initial bilingual bank: 50 general, six per 20 public themes, 40 true/false (210 unique entries). The larger planned bank and full content verification remain outstanding.
- Protect answer keys until reveal; no new Worker, database project, service or runtime dependency.
- Rollback-only integration tests passed for Quiz lifecycle, permissions, scoring, bots and Classic regression; add UI checks to production build.

## 6.8.2 – 2026-12-13

- Replace 13 flat English theme badges with generated illustrated artwork; preserve all original theme atlases.
- Increase coin reward and explosion gain, improve quieter rewards, and duck music briefly during explosions without interrupting announcer ducking.
- Let long mobile questions and answers scroll inside one viewport, reset scroll and stale input focus on scene changes, and preserve scrolling during ordinary state updates.
- Reset document scrolling on host/TV transitions as well. Add deterministic artwork, ducking and scroll transition regression checks.

## 6.8.1 – 2026-12-13

- Consolidate gameplay soundtrack playback across screens, preload reusable media, preserve the previous track until replacement playback starts, and recover timed-out or rejected playback.
- Detect frozen playback, retry on host gestures and preserve one-shot final fanfare behavior.
- Bound announcement playback and retry failed current announcements; add opt-in local audio diagnostics (`audioDebug=1`).
- Extend deterministic release tests for stalled and rejected playback, superseded transitions and fanfare completion. No gameplay, database or artwork changes.

## 6.8.0 – 2026-12-13

- Keep background music during voting, shortlisting and question results, crossfade round/minigame transitions, and recover interrupted playback.
- Share the unlocked host audio context across navigation, restore round-number and type announcements, duck music, and preserve mute preferences.
- Use fully opaque round title interstitials and English illustrated theme editions while retaining original art.
- Add rotating coin showers during intros, theme reveal and finale, and one metallic reward burst cue before the results transition.
- Add deterministic presentation and audio checks to the build.

## 6.7.1 – 2026-12-12

- Fix the blank purple player screen during room loading by removing an obsolete reference to the removed language switch.
- Preserve premium nickname activation, avatar badges and server-side scoring.


## 6.7.0 – 2026-12-12

- Hidden premium activation during joining: clean display name, gold identity badge and avatar accent.
- Award a server-authoritative 5% bonus rounded per question and completed minigame; preserve the raw 300-point minigame finish threshold and record adjusted highscores.
- Verify premium joining, all six special rounds and the 315-point reward for a perfect minigame with rollback-only API tests.

## 6.6.1 – 2026-12-12

- Explode awarded score numbers into outward-spinning coins in the final second of question, round and minigame result reveals; retain total scores.
- Use one stable reveal deadline for countdown, transition and effects.
- Align locked mobile backgrounds with the visible game viewport, contain the canvas overlay, and avoid restoring obsolete scroll offsets between phases.

## 6.6.0 – 2026-12-12

- Smooth two-sided gold coin rotation with M and star, rendered in a shared viewport canvas.
- Remove redundant Mortcoins labels from results, leaderboard and highscores.
- Preserve existing score timing, sound and reduced-motion support.

## 6.5.1 – 2026-12-12

- Restore all original illustrated theme logos, including Norwegian lettering.
- Move flying Mortcoins into a viewport overlay to avoid clipping by result panels; add per-player award destinations.

## 6.5.0 – 2026-12-12

- Introduce Mortcoins as a visual representation of existing points, with gold vector artwork, flying coins, stepped score counters and metallic award sounds.
- Add coins to results, leaderboards, highscores and minigame scores. Reduce effects on mobile and respect reduced motion.
- Verify all 21 theme IDs, paired question banks, artwork coordinates and calculated reel stops.

## 6.4.0 – 2026-12-12

- Make interface language consistently English on all devices, including stored language preferences.
- Remove interface language selection while retaining Norwegian and English question and word-bank choices.
- Fix round labels, minigame and special-round instructions, and red milk lettering.
- Preserve original Norwegian translations and artwork.

## 6.3.1 – 2026-12-12

- Reduce announcer frequency: no spoken voting, question results, ties or timeout cues. Retain major-event announcements and all recordings.
- Softer varied everyday effects and score celebrations scaled by award size.

## 6.3.0 – 2026-12-12

- Activate recorded Retro Gameshow A announcements on TV, with non-overlapping playback and music ducking.
- Use English round/result artwork and English theme names independently of question language; keep original assets.
- Includes 6.2.1 score celebration effects. Round Three audio is not included in this asset transfer.

## Unreleased

No unreleased changes.

## 6.2.1 – 2026-12-12

- Add synchronized TV score reward effects with bass impacts, ascending arcade chimes, brass-style landing stings and bouncing, glowing score numbers. Preserve ten-second result presentation and skip victory fanfare on aborted games.

## 6.2.0 – 2026-12-12

- Add TV gameshow cues for round introductions, voting, reveals, minigames, joins, progress and countdowns. Retain original music and final fanfare. Recorded announcer clips are not included yet.
- Deploy the freshly built client rather than the historical prebuilt site directory.

## 6.1.2 – 2026-12-07

- Allow the owner to cancel in every active phase, including locked results, with immediate stopped presentation and explicit abort exclusion from highscores. Add an owner-only stop control above the opening/theme draw.
- Return the next pending bot batch time and schedule a single status read even with healthy Realtime; preserve coalescing, hidden-tab pause, backoff and minigame leases. Bot answer/vote batches emit one empty invalidation only when rows change.
- Bound API connection/body waits to 15 seconds without automatic mutation retries. Maintain Norwegian/English timeout feedback.
- Update controller/studio fixtures for current inactivity/start rules; add phase cancellation, timeout/recovery and real-time healthy-channel bot regression tests.

## 6.1.1 – 2026-12-07

- Explicitly clip each theme atlas image to its own artwork bounds so neighbouring logos cannot leak into the reel or other wide logo slots. Increase local reel clock updates to 30 Hz and pause them when hidden. Hide frozen confetti under reduced motion.
- Extend glossy panels, animated primary-button highlights and selected/focused controls to standalone host login, room creation and recent rooms; retain readable input colours and reduced-motion support.
- Reviewed round-logo consistency. Illustration redesigns and cleaning tiny atlas-edge fragments remain suggestions; existing artwork is preserved.

## 6.1.0 – 2026-12-07

- Added glossy menu cards with gold edges, staggered light sweeps, subtle beams, press feedback and animated dropdowns. Preserved centred logo, mobile/TV layouts, reduced motion and hidden-tab pause.
- Added ten animated poo avatars (dragon, knight, doctor, detective, DJ, octopus, samurai, clown, rockstar, snowman), bringing the bank to 28. Eight unique random choices retain saved selection; all previous art is preserved.
- Added 30 paired Norwegian/English prompts to each of 21 themes and 30 classic prompts: 660 new question pairs. Existing theme questions and moderated user content remain intact.
- Removed the 20-question selection limit. Room-seeded theme ordering makes the full pool reachable, avoids repeats in a cycle and keeps translations aligned.
- Split browser theme metadata from the full question bank, reducing the main JavaScript download despite the extra content.

## 5.9.0 – 2026-12-06

- Kept the opening clock offset when mounting the theme reel, preventing a freeze with older state snapshots. Fixed the theme reel jumping backwards at speed changes; use one continuous decelerating reel that lands on the server-selected theme.
- Removed idle-lobby no-op writes and broadcasts from unchanged/activity-only room updates.
- Return authorised state after common actions and reuse it for the following refresh. Cancel queued older invalidations when a newer read starts.
- Added authenticated compact minigame reads, a server-side expiring coordinator lease with TV priority, and score-change invalidations. Keep scoring, bot plans, deadlines and full transition/reconnect state on the server.
- Added content-versioned audio URLs and one-week media caching; reuse decoded audio by URL.
- Sped up all eighteen avatar loops to 2.4–3.15 seconds while retaining three varied frames, reduced motion and hidden-tab pause.

## 5.8.0 – 2026-12-05

- Added eight poo characters: astronaut, Viking, chef, ninja, disco, robot, vampire and bee. Eight unique random choices still retain the saved selection.
- Added slow three-frame idle animation to all eighteen active avatars, with varied character-specific motions and staggered eight-to-eleven-second loops. Respect reduced motion and hidden-tab pause.
- Packed each animation into one small transparent WebP strip; kept original static poo artwork and all colleague/Mort1 face files. No database or gameplay request changes.

## 5.7.1 – 2026-12-05

- Restored all ten original poo avatars as the active bank, with eight unique random choices and saved-selection pinning.
- Kept all Mort1 and colleague face files unchanged, plus their catalogs for an easy future switch back. Old stored IDs map consistently into the active bank without database edits.
- Exported the recovered original artwork as small transparent 256×256 WebP files and refreshed its cache revision. Retained the 5.7.0 hosting and synchronization improvements.

## 5.7.0 – 2026-12-05

- Player and TV screens share Realtime invalidations with a 30-second safety check, 5-second disconnected fallback and capped failure backoff. Hidden tabs pause reads; returning online/visible refreshes state. Bursts are coalesced and requests do not overlap.
- Kept 2-second minigame checks to drive existing server-side bot races, prompt deadline refreshes and explicit result-reveal transitions. Finished games check only once per minute.
- Kept Cloudflare asset-only hosting and direct Supabase gameplay requests. Cache fingerprinted JS/CSS for one year; revalidate page routes and never cache version metadata.
- Enabled limited Worker observability configuration without successful invocation logs; this asset-only site has no gameplay Worker logs. Documented separate Cloudflare/Supabase usage checks, Free-plan constraints and Git recovery in AGENTS.md.

## 5.6.4 – 2026-11-30

- Redrew all twelve colleague portraits to match the approved Mort1 cartoon preview: bold outlines, chunky illustrated hair, simplified warm shading and exaggerated features.
- Kept different meme mixes for each person, all original eight Mort1 drawings, stable IDs, transparent 256×256 WebP exports and random selection of eight.
- Refreshed the artwork cache revision and documented the approved cartoon master, replacing the superseded realistic direction.

## 5.6.3 – 2026-11-30

- Moved the TV round counter after room/player details and kept question language beside the player count, removing the forced far-left/far-right placement.
- Centred the host menu logo at its existing size and grouped language/audio controls beneath it. Verified the main menu logo remains centred too.
- Removed automatic-start text and descriptions from round reveals in both languages; their three-second automatic progression remains.
- Rebuilt the twelve colleague portraits in the original detailed first-draft style, with a different mix of meme reactions for each person. Kept transparent 256×256 exports, stable IDs and random selection of eight.

## 5.6.2 – 2026-11-30

- Restored the twelve colleague portraits from the preferred v5.6.0 cartoon series, retaining transparent 256×256 WebP exports.
- Kept the original eight Mort1 drawings, stable avatar IDs and eight-choice random picker. Refreshed the artwork cache revision.

## 5.6.1 – 2026-11-30

- Redrew all twelve colleague avatars in the approved simpler caricature style: larger facial features, fewer details and four consistent expressions per person. Checked eye anatomy in each result.
- Reduced all twenty game portraits to transparent 256×256 WebP files, 11–16 KB each. The complete bank is 259 KB, 61.6% smaller; original Mort1 drawings and all avatar IDs are retained.
- Added an art-only cache revision so previously cached images refresh for this artwork update without invalidating them on every gameplay release.
- Checked all 20 exports for dimensions and alpha, avatar save/reload and random-sample stability, bilingual mobile entry, and TV layouts at 720p/1080p.

## 5.6.0 – 2026-11-30

- Added four cartoon meme expressions for each of three new faces: shocked, skeptical, laughing and rage. Kept all eight existing Mort1 portraits.
- The avatar picker now draws eight unique portraits from the complete bank on each visit. Its choices remain stable while typing, selecting, changing language and receiving live updates; an existing selection stays available.
- Assigned stable, previously unused IDs within the existing server range, preserving earlier avatars and avoiding changes to live data. Exported twelve transparent, compact WebP portraits.
- Checked all new IDs through save/read, selection and reload, random-sample coverage, transparent browser decoding, bilingual mobile entry layouts and TV presentation.

## 5.5.0 – 2026-11-30

- Separated the TV round marker and player count in normal layout, eliminating their overlap.
- Enlarged winning-answer portraits on the right of TV cards and mirrored them toward the text. Mobile result layouts retain their compact portraits.
- Gave each Mortbot a fresh minigame skill level and private schedule of varied attempts, misses and 10/20/30-point hits. Scores depend on elapsed game time, not polling frequency; the earliest 300-point finisher ends the race.
- Added permanent, server-computed human highscore records and an all-time top three below final scores. One best single-game score is kept per private browser profile. The list uses raw scores and shows rounds/player count for context. Early manual endings and bots do not earn records; room cleanup preserves records. Previously deleted games cannot be recovered.
- Removed the optional KJØR/LET’S GO button from round introductions; they advance automatically after three seconds and explain this on screen.
- Made room-end scoreboards and highscore fit 12 players at 720p/1080p, keeping final scores visible after a manual ending too.
- Validated repeatable database patches, identity/access checks, highscore retention and bot timing; existing full-game database suites; bilingual TV fixtures; mobile result/keyboard/toolbars; host/player isolation, minigames and audio transitions. Physical Chrome on iOS still requires confirmation.

## 5.4.1 – 2026-11-30

- Added a compact result scene for both the player controller and a host display opened on mobile. Winner name/avatar appears once, with a small trophy, the prompt, winning answer, points and countdown.
- Bound mobile results to the visual viewport, including browser toolbar changes and offsets; unusually long content fits as a whole rather than being clipped. TV presentation remains unchanged.
- Kept the leaderboard for round summaries; individual question results focus on the winning answer. Answers already revealed after each question are omitted from the compact round summary.
- Checked result fixtures in Norwegian/English, long answers, ties, partners/secrets, no votes, round scores, portrait/landscape and viewport cleanup in Chromium. Physical Chrome on iOS remains unverified.

## 5.4.0 – 2026-11-29

- Centered the player entry logo at its existing 205px size, with back navigation and a compact language/version menu beside it.
- Put room code before nickname and avatar selection; reduced form padding and field spacing, simplified all eight avatar tiles, and added a visible Join game label.
- Checked both languages, validation and joining, and entry layouts at 320×460, 375×550, 390×660, 480×700 and landscape widths using Chromium. Physical Chrome on iOS remains unverified.

## 5.3.1 – 2026-11-29

- Restored the logo's usual closed-mouth expression, retaining green eyes.
- Made the toothy grin a brief, intermittent animation instead of a permanent expression. Reduced-motion mode keeps the resting expression.

## 5.3.0 – 2026-11-29

- Added a broad toothy smile and green eyes to the Mortplash logo, with a matching blink frame. Previous artwork remains recoverable in Git.
- Centered the production artwork and curtain seam in the intro; the presentation caption no longer shifts the artwork.
- Centered the lobby brand in both host and player layouts independently of the side menu.
- Extended the player viewport lock to the lobby and moved the complete controller with the visual viewport, including keyboard offsets.
- Checked compact writing controls, three-answer finales, simulated toolbar/keyboard viewports, intro/lobby alignment, audio transitions and TV minigame layouts.
- Limitation: physical Chrome on iOS and its native keyboard have not been tested; confirmation remains open in `TODO.md`.

## 5.2.0 – 2026-11-29

- Replaced the TV minigame controller display with player races, progress, reactions and winner presentations.
- Kept minigame controls on players' phones.
- Separated theme identity, game type and round progress during play.
- Adjusted logo framing and centering using visible artwork bounds.
- Checked the TV minigame layouts with 6 and 12 players at 720p and 1080p.

