# Mortplash 5.5.0 — TV fixes, varied Mortbots and all-time records

The five deferred tasks are implemented: distinct round/player counters, large inward-facing answer portraits on TV, varied Mortbot minigame performance, permanent all-time top three below final scores, and automatic round introductions without a KJØR button.

Highscores are the best server-computed single-game scores of human players. A private random browser secret identifies repeat players without merging matching nicknames. Only its hash is stored, and neither hash nor secret is returned in public game state. The list spans game configurations and displays rounds/participant count for context. Records start accumulating with this release and survive room cleanup; already deleted games cannot be reconstructed. Clearing browser storage or using another browser creates a new player profile. Bots and manually abandoned games do not qualify.

Fresh installs apply `backend/minigame-bots-update.sql` and `backend/highscores-update.sql` after `backend/inactivity-update.sql`. They are scoped to Mortplash and do not modify Wizurd. Both patches are repeatable. `site/` contains the matching prebuilt Worker assets; `npm run build` produces `dist/client`.

Validation: `npm run check`, `npm run test:todo:db`, `npm run test:todo:browser`, the existing DB/remix/flow-repair suites, and existing result/keyboard viewport, unified-host, TV minigame and entry-audio/music browser checks. Physical Chrome on an iPhone is still unverified.

# Mortplash 4.4.2 — classic Mort1 avatars and shorter intro

Restored the original ten illustrated Mort1 portraits with moustaches and the compact two-row avatar picker. Existing rooms and saved builder selections display a consistent classic portrait; server-side player data and the expanded avatar range are preserved. All other game changes remain in place.

The intro now lasts 18 seconds instead of 25. It starts unmuted and attempts playback automatically, with a one-tap recovery when the browser blocks audible autoplay. Manual mute still applies. The intro fades into the supplied lobby music during the final 2.2 seconds; skipping starts a shorter fade without restarting the lobby track. An explicit lobby-music opt-out is retained.

Validation: `npm run check`, `npm run build`, `npm run test:classic-avatars`, and `npm run test:intro`. No backend migration is required. The previous production source and prebuilt site are retained at `backup/4.4.1-before-classic-avatars`.

# Mortplash 4.3.2 — supplied intro and lobby songs

Intro: Mortplash intro.mp3, played once during the 25-second intro, then stopped on completion or skip. Lobby/front page/login: Mortplash Lobby.mp3, looped using the shared audio object without restarting during login navigation. Supplied final-game fanfare and writing/results tracks remain in their existing phases. Both new files are stereo MP3 at 128 kbps; original uploads are unchanged.

# Mortplash 4.3.1 — lobby cleanup and lasting theme rotation

Removed join headings/button copy, visible avatar names and room-code labels, capacity/bot hints, random-theme notices and minimum-player helper text. Inputs and avatar controls retain accessible names. Host/login navigation stays in the same document so lobby music retains its audio element and playback position.

Theme history persists per host across rooms: draw every theme once per cycle, exclude the ten most recent draws even at cycle boundaries. Fresh installations apply theme-rotation-update.sql after theme-spin-update.sql.

# Mortplash 4.3.0 — random theme slot machine

Every new game draws a random theme on the server. All players and TV share a nine-second draw: six seconds of spinning, then a three-second reveal countdown. Writing starts with a fresh timer afterwards. Includes approved transparent cabinet and bilingual title graphics, sparks/confetti and sound-toggle-aware synthesized effects. Theme selection controls are replaced with a random-at-start notice. Existing active games are unaffected.

Fresh backend installs must apply theme-spin-update.sql after flow-repair-update.sql. The new phase is theme_roll. Tests: test-theme-spin.mjs and test-theme-spin-browser.mjs.

# Mortplash 4.2.2 — restore complete production assets

The first GitHub import truncated five binary assets: the face sheet and four supplied music tracks. Their PNG/audio headers survived, so local tests passed while production displayed partial faces. Restored the exact original bytes, verified Git blob SHA-1 and byte sizes, and changed the face asset cache URL. All other binary assets matched their original hashes.

Future publishing must validate every uploaded blob SHA against local Git blob SHA before moving main. Read large transfer files in checked chunks; never assume a single command response contains the complete asset.

# Mortplash 4.2.1 — avatar display and lobby version

- Replaced SVG sprite image cropping with a fixed 5×2 CSS background grid for all ten face avatars; preserved colored sparkles.
- Responsive square avatar picker cells retain full faces on phones and desktop.
- Lobby and entry show the package release version. The build also writes site/version.json from package.json. Every future release must increment the package version; fix releases increment the patch number.

# Mortplash 4.2.0 — 25 November 2026

- Comeback voting includes every submitted answer instead of selecting only two finalists. Other duel assignments remain unchanged.
- Special setup phases have a 15-second fallback limit instead of 30 seconds, and state who is preparing the prompt. Completed writers see submitted/required answer counts.
- Host TV control is available throughout play. TV options use an independent overlay outside the scaled mobile controller.
- Removed repeated per-vote scoring explanation from results; retained action instructions and status messages.
- Regression: six-human Comeback shows all five submitted answers, setup limit verified, TV token can be issued after start. Existing theme changes and mobile layout browser checks included.
- Backend: apply flow-repair-update.sql after lobby-theme-update.sql on fresh installs. Cloudflare ZIP is prebuilt and below 25 MB.

## 4.1.0 — transparente logoer og temabytte i lobbyen (24. november 2026)

- Kontrollerte alfakanalen i alle 38 runde-/resultat-/minispilllogoer, 21 temalogoer og fire merkevarebilder.
- Oppdaterte runde- og resultatarkene med gjennomsiktig bakgrunn. Fjernet blå introflate og dekorative ringer bak logoene.
- Rundeintroen vises over hele skjermen også når mobilkontrolleren skaleres.
- Verten kan endre tema i lobbyen etter at spillere er blitt med. Spillere og TV oppdateres automatisk. Temabytte er låst etter spillstart.
- Serveroppdateringen er installert. Nettstedet leveres som ferdigbygd Mortplash-Cloudflare.zip under 25 MB; ingen bygging kreves hos Cloudflare.
- Ved nytt serveroppsett: kjør backend/lobby-theme-update.sql etter backend/themes-update.sql. Migreringen er også med i kildearkivet.

## 4.0.1 — temalobby (24. november 2026)

- Rettet lilla/tom skjerm ved oppretting av rom uten spillere: API-svar med null-lister normaliseres før visning, både på mobil og TV.
- Valgt temalogo vises større i lobbyen for vert, spillere og TV, også etter innlasting på nytt.
- Ferdigbygd Cloudflare-upload.zip trenger ingen bygging. Last opp innholdet eller den separate Mortplash-Cloudflare.zip.

# Mortplash 3.1 — illustrated studio release

Updated 22 November 2026. Approved illustrated logos and subdued gameshow scenes,
a global word button, Mortbots, corrected music and safe room administration.

## Release status

**Backend installed and verified. Cloudflare website awaits manual upload.**

With the user's approval, migrations `20261122194126` and `20261122203443` installed the matching backend
on the existing Supabase project on 22 November 2026. The live rollback-only verifier
passed for all six special rounds, word moderation, secret-word privacy and validation,
shared minigame scoring and early finish, result timing and private permissions.
Existing active games were preserved; verification fixtures were rolled back.

The reviewed migrations remain in `supabase/remix-update.sql` and
`supabase/studio-update.sql`, with rollback-only verifiers in `supabase/test-remix.sql`
and `supabase/test-studio.sql`. Do not rerun the migration on the current project; it is
already installed. Existing in-progress v1–v3 rooms keep their previous engine and
new games use v4. The host screen checks server support before creating new games.

## Cloudflare — finished files only

Upload **Mortplash-Cloudflare.zip** to the static-file uploader. The identical
**Cloudflare-upload.zip** is inside the source bundle. Do not upload the source bundle.

The upload ZIP has `index.html` at its root, `host/index.html`, `screen/index.html`,
compiled JS/CSS, local WOFF display fonts, WebP/PNG/SVG artwork and four MP3 tracks.
There are no TypeScript files, package files, Wrangler files, SQL or nested ZIPs.
**Cloudflare does not need npm, a build command or `wrangler deploy`.**
The packaging check enforces a total upload ZIP size below 25,000,000 bytes and
checks every asset, HTML/CSS/JS reference, required route and archive CRC.

## Playing

- Norwegian Bokmål by default, with English available. Two private tasks each in
  ordinary rounds, written simultaneously. TV presents one anonymous duel at a time.
- Everyone outside the duel votes. A vote earns 100 points. Results highlight the
  winning answer and count up scores for at least ten seconds, then advance automatically.
- The triple finale gives each player three short answers to one task. Each answer
  has a 60-character limit. Finale votes earn 200 points.
- Four to twelve participants, including short random-answer Mort-family bots.
  An automatic bot fills odd counts. The first human, host or scoped TV link can start.
- The familiar face returns in a wilder transparent main logo. Logo-face avatars and
  coloured sparkles remain. Subdued illustrated studio scenes replace the old background,
  with a changing colour wash on every question. The Opel Corsa minigame is removed.

## Words from players

The **Ord / Words** button is beside language, sound and music on the front page,
host page, room screens and TV view. It opens a keyboard-accessible modal dialog.
Players do not need a room, player account or admin access to suggest a word. They
enter a display name, choose noun/name, verb in infinitive or phrase/sentence, and
choose Norwegian or English. Suggestions go into a private pending inbox for hosts.
Duplicates are limited; the trusted gateway applies a shared-network rate limit of
120 suggestions per ten minutes, with a 500-entry pending inbox cap.

Logged-in hosts have an **Ordbank & innstillinger / Word bank & settings** tab in
the same dialog. They can approve, edit, dismiss or bulk-select suggestions; paste
one entry per line; edit/delete accepted words; preview templates; and choose word
usage/frequency and enabled special rounds. Approving a public suggestion adds it to
that host's saved bank. Accepted entries persist when old games are deleted.
Each round snapshots its word bank, so moderation cannot change a current question.

## Game management

Each host can have **three active games** at once, counting lobbies and running games
created within the last 24 hours. Finished and expired games do not use the allowance.
The server serializes concurrent creation requests to enforce the limit. Existing
rooms are not automatically deleted or ended if a host already exceeds the limit.

The host's game list includes older rooms and offers **Slett / Delete** for lobbies,
finished games and expired rooms. In-progress games offer **Avslutt / Finish** first.
Deletion requires explicit confirmation and removes the game, answers, votes and scores,
while approved words and suggestion attribution remain. A host cannot delete another
host's rooms. TV links do not grant deletion or host privileges.

## Special rounds

About one game in three gets one enabled special round in the middle. Never the
opening or the triple finale, never more than one, and no repeated special on the
next selection. Turn types off in host settings to exclude them from future games.

| Round | What changes |
|---|---|
| Alle mot alle / All Against All | One question for everyone; two different favourite votes; no voting for yourself. |
| Skriv det om! / Rewrite It! | An anonymous earlier answer gets a new instruction: romance, interview or movie trailer. |
| Hemmelige partnere / Secret Partners | Everyone writes a setup, then finishes an anonymous partner's joke. Both share the points: 50 each per vote. You cannot vote for a joke you helped write. Partners are revealed with results. |
| Ordsmugling / Word Smuggling | Each task has exactly one private word. Submission requires the exact whole word, ignoring case and punctuation. “Mort” does not match “Voldemort”. No sentence requirements or guessing subgame. |
| Comeback | Last place writes the question and selects two finalists. Other players vote; votes earn 200 points. The curator receives a 300-point comeback bonus at the round summary after a completed shortlist with votes. Timers provide fallback prompts/finalists. |
| Svar først! / Answers First! | Write a short answer before the unexpected question is revealed. Two favourite votes; 200 points per vote. |

The Defence and Pass the Disaster are excluded.

## One shared minigame break

After the first round's scoreboard, everyone gets the same minigame and deterministic
challenge sequence. A five-second introduction/countdown gives everyone time to enter.
The race then lasts **up to 45 seconds**, ending immediately when the first player
reaches **300 points**. At timeout, tied top scores share the win. Everyone keeps
points earned. Results count up for ten seconds and the next writing round starts.

The host's rotation uses all five games before reshuffling, with no repeat at the
shuffle boundary. There are no minigames after answering or voting in new games.

- **PANZERBATALJONEN / PANZER BATTALION:** moving precision target, changing speed,
  a jeans-clad butt drop, hood dents and impact effects on a white car.
- **SOFAKATTEN / SOFA CAT:** changing ears/chin/back requests and purring streaks.
- **MORTENS VENSTRE HÅND / MORTEN’S LEFT HAND:** approaching hand, changing timing,
  comic impact and streaks.
- **RØD MELK / RED MILK:** varying glass sizes, target fill and pouring speeds.
  Hold to pour; release at the target; overflow/misses reset the streak.
- **SHORT SHORTS:** changing cut lines and timing; scissors, falling denim and streaks.

A hit earns 10, 20 or 30 points according to precision; a streak can improve a hit
up to 30. The server checks identity, phase, round, game, attempt sequence, timing,
rate and cap. Clients do not choose points. Precision inputs use the displayed
animation frame, so a delayed frame does not unfairly change a visible hit.

## Presentation and music

The approved main logo keeps the original winking face with wilder gameshow lettering.
Thirty-eight Norwegian/English round and result logo variants are stored as three
transparent WebP atlases. Each uses a fixed clipped SVG viewport with a preserved
aspect ratio. Text is part of the artwork, so it cannot reflow or split on mobile.
COMEBACK and SHORT SHORTS share the same artwork in both languages.

Three compact illustrated WebP scenes are included: a lounge with a sleeping cat for
pre-game screens, a petrol retro quiz studio during writing/voting and a purple velvet
stage for results and the shared minigame. The center stays quiet behind readable UI;
question colour washes vary from one question to the next. The scene framing adapts
to portrait phones. Decorative motion respects device preferences.

| File | Use |
|---|---|
| Brass Fanfare.mp3 | Quiet looping lobby music, also on entry/host screens before a game exists |
| Question Mark Motif.mp3 | Quiet writing/setup music |
| Question Mark Motif (1).mp3 | Results/between rounds and the shared minigame |
| Brass Fanfare (1).mp3 | Only when the entire game finishes, once |

Voting has no background music. Round and minigame reveals may have short synthesized
effects, but never the winner recording. Final victory fades the background out and
plays the fanfare once, without looping; the final screen is quiet afterwards. Polls,
mute/resume, visibility changes and reloads do not replay a fanfare already heard in
that browser tab. Audio requires the first browser gesture. Entry/host/TV music is
available before starting a game; ordinary player phones opt in once inside a room.

The existing TV link is retained. Native Cast integration was dropped at the user's
request; there is no Cast SDK, receiver registration or Cast button in this release.

## Editable source

`source/` contains the React/TypeScript application, public assets, backend SQL,
preparation/packaging scripts, lockfile and automated tests. With Node 22.13+:

```
npm ci
npm run check
npm run build
npm run test:remix
```

Build output is `dist/client`; `python3 scripts/package-draft.py` creates the static
ZIP and the separate source bundle. The prepared fonts and music are included;
building does not require Python font tools or FFmpeg. Those are only needed to
regenerate compressed/subset media. Font credits and licence are in `public/fonts`.

## 3.1.1 controller update
Rounds fit the visual viewport without page scrolling, including short phone screens. Phone leaderboards are hidden. Global suggestions are approved into the host’s permanent bank for future games. Finished rooms disappear from host lists immediately; final screens remain available for one hour, then private room data is automatically removed by a ten-minute database job. Approved words and settings survive cleanup.

## 3.2 word catalog
Host Words → Word bank & settings shows the complete editable word catalog, including 68 original bot entries across Norwegian and English. Search, category filters, per-row text/category editing, approval/deletion and full CSV export. Questions are a separate category (180 characters) and approved questions are used verbatim in eligible normal/special question slots; they are excluded from bot answers and secret words. Existing sentences are not automatically recategorized. Bank remains per host, persistent across games. The CSV is a snapshot; save edits on the page for live updates.

## 3.3 royal intro
18-second royal opening with independent WebP stage/studio-logo layers, moving velvet curtains, eight sweeping lights, 100 animated gold sparks/confetti and Mortplash reveal. Click Open the show to start; optional mute, Skip/Escape, session replay guard and direct-room/TV bypass. Reduced-motion visitors bypass the animation. Intro uses a short synthesized overture, with no extra audio download and no end-game fanfare reuse. Existing game mounts after intro to avoid overlapping lobby sound.

3.3.1: Removed reveal tagline. Intro starts automatically without a start button, plays the existing Brass lobby fanfare at 35% volume, and retries blocked audio on the first interaction. Sound toggle and Skip/Escape remain available. Browser autoplay rules may require interaction for sound. Winner fanfare remains exclusive to the end of a game.

## 3.4 editor update
The word dialog closes only via its X button, not backdrop or Escape. Word bank sections separate Users, ChatGPT and Original content using server-controlled source metadata. Adds 100 Norwegian prompts with 100 short answers, editable/deletable permanently per host under ChatGPT; no automatic reinsert after edits. Intro plays on every normal page visit, keeping direct room/TV and reduced-motion bypass. Replaces the generated “Who would say” task template with a situation prompt.

3.4.1: The intro is shown once per tab session and is marked seen when it begins. Opening/closing Words or refreshing no longer replays it. Direct room/TV and reduced-motion bypass remain. Two small original MP3 effects play at curtain opening (5.5s) and logo reveal (10.5s), respect mute/autoplay blocking and stop on skip/visibility loss.

3.4.2: Shared persistent HTML audio element carries lobby music from intro into the game controller without resetting its playback position. Music controls stop/resume it; other game phases stop the lobby track before phase music. Intro particles use transform/opacity instead of animated top, with no per-particle glow or animated brightness filter. 60 particles on desktop, 36 on mobile, and fewer light beams reduce rendering work.

## 3.5 animated logo
Replaces competing intro transform transition and overshooting bounce with a single monotonic reveal. Shared SVG logo in intro and game/TV header uses clipped original face and wordmark, a matching closed-eye animation frame, gentle independent text movement and alpha-masked shine. Reduced-motion preference disables logo animation. Music continuity unchanged.

## 4.0 themes and direct voting
21 selectable themes, each with 20 Norwegian and 20 English humorous prompts and its own illustrated logo. Host chooses before room creation and can change the theme in the lobby even with players present; players and TV see the selection automatically. Themes affect normal, all-player, secret-word and finale prompts while authored special stages retain their mechanics. Classic mode preserves the existing question and word bank behavior. Theme lists are editable in source/src/themes.json; backend/themes-update.sql contains installed prompt data.
Votes submit on tapping an eligible answer, with synchronous duplicate-tap protection, no confirmation button. Rounds requiring two votes still require choosing two different answers, one tap each. Original installed Mort1 Productions logo retained. Mascot favicon supplied as ICO/PNG/apple touch icon. Cloudflare upload remains prebuilt.
