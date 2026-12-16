# Mortplash 7.6.0 — release acceptance and regression plan

Approved scope: 3,000 unique Quiz questions (1,200 general across 24 categories, 1,200 themed, 600 true/false), 2,000 unique Classic prompts (general and themed, 16 humour categories); bilingual content pairs count as one question; source verification and curated metadata; Classic theme roulette round two only; harder Final Gamble with category visible before wager, not the question or answer; Mort1-only Quiz/Classic/Words management and XLSX import/export preview; remove public word submissions while preserving word mechanics. Track human correctness and usage without bot inflation. Preserve minigames, assets, audio, scoring, premium trigger, accounts, highscores and access rules.

## Known pre-implementation conflicts

- `scripts/test-theme-spin.mjs` explicitly expects Classic to enter theme_roll immediately after start, with an 18-second opening and no tasks until reveal. It must be replaced by assertions for the intended new flow, not deleted or weakened.
- `scripts/test-lobby-theme.mjs` and `backend/test-lobby-theme-live.sql` expect the selected theme to apply to initial matchups. `backend/test-question-rotation-live.sql` explicitly begins Classic round one with a theme; update assertions to round two and add checks that rounds one and three draw general prompts.
- `scripts/test-unified-host-browser.mjs` expects a game-start screen/theme draw before round one writing; separate the retained opening from the relocated roulette and verify actual visual and audio cues.
- `src/show-audio.ts` currently treats Classic theme_roll as the opening cue. Decouple game opening, round-two draw and round announcements so reconnects do not replay opening music or announcements.
- `scripts/local-db.mjs` fixture currently stops at pre-Quiz-era migrations; add a current-schema fixture or verified isolated staging database. Do not treat an old fixture as proof of production compatibility. Several existing live tests use synthetic hosts that cannot host Classic under current access rules; update fixtures to exercise authorized Mort1 without exposing or changing credentials.
- Do not assume migration-file definitions are the current live function definitions; inspect deployed schema and routine definitions first.

## Required release tests

| ID | Scenario | Pass criteria |
| --- | --- | --- |
| C01 | Classic random theme | General round 1, exactly one synchronized draw at round 2, themed round 2, general finale; three rounds only; no theme leakage. |
| C02 | Classic preselected theme | Retain lobby selection for round 2; clearly indicate intended round; no accidental random overwrite; same general rounds 1/3. |
| C03 | Classic theme rotation | No immediate repeat if alternatives; host/TV/player agree on theme, round and deadline; private theme permitted only for Mort1. |
| C04 | Classic state machine | All transitions including minigame/results, secret word, rewrite, partners, duel and finale complete; round-two draw starts once; no stale prompt, lost scores or premature timer. |
| C05 | Replay/reconnect | Refresh host, TV and phone before/during/after draw; duplicate advance/start requests, concurrent clients, delayed state, hidden tab; no duplicate draw, tasks, awards or skipped rounds. |
| C06 | Classic bots | All-bot and mixed rooms, four Mortbots specifically, 1–12 participants within mode rules, odd-player auto-bot; answers/votes complete and timers advance. |
| Q01 | Quiz unchanged flow | 15 questions, 3 rounds; general/themed/true-false; all six modifier combinations and disabled modifiers; correct answers hidden until reveal. |
| Q02 | Final Gamble | Select hard/medium-hard eligible fact from valid pool; category visible before wager; exact question/options/answer absent from all pre-wager responses; all players see same question; validate zero/max/invalid and repeated wagers, timeout, disconnect, bots. |
| Q03 | Reward correctness | Existing wager caps and scoring, loss floor, double, mystery, closest, streak, underdog, premium +5%, correct-answer reveal and reward timing preserved. |
| B01 | Catalog integrity | Unique stable IDs, bilingual pairs, no exact/semantic duplicates, one correct answer, credible distractors, source and explanation, balanced categories/difficulty; verified facts only. No count inflation via translations or paraphrases. |
| B02 | Repetition | Unseen-first across sessions and language changes, sensible fallback after exhaustion, schedule not shown is not consumed, balanced selection; no starvation for small categories or themes. |
| B03 | Admin authorization | Mort1 alone can list/edit/import/export/private content including answer keys; guests, Quiz-only hosts, players, TV tokens, legacy APIs and direct REST cannot access full catalog or mutate it. |
| B04 | Editor workflow | Add/edit/disable/delete and restore; stable IDs, language pairs, theme/difficulty/source; drafts/private items excluded from unauthorized games; changes do not corrupt active schedules. |
| B05 | XLSX round trip | Export/import unchanged produces zero changes; preview additions/updates/disables/deletes; reject malformed rows, duplicates, invalid answers, stale/conflicting versions; explicit confirmation; atomic transaction, backup and undo/recovery. No implicit deletion by omitted row. |
| B06 | Word submission | Public UI absent; all public submission routes denied server-side; Mort1 admin management works; existing words, moderation records and word-smuggling selection intact. |
| B07 | Stats | Count unique human responses only, excluding bots and replays; correct denominator, no inflated translation counts; no personal responses exposed unnecessarily. |
| V01 | UI/browser | Chromium and WebKit phone widths 320/390/430 and desktop 1280x720/1920x1080; TV at distance; both languages; long prompts, keyboard, rotations, viewport reset, text readability, 12 avatars. |
| V02 | Audio/visual | Opening voice once, round two roulette music/landing cue once, no intro replay on reconnect, correct result sound and Mortcoin pulses, hidden/reduced motion, mobile sound preferences; test Classic with four bots and Quiz gamble on real phone if available. |
| O01 | Migration safety | Backup/export, isolated fresh schema and existing schema upgrade; compare actual row counts before/after, preserve existing questions/content, accounts, scores, active schedules and non-Mortplash schemas; rollback plan. |
| O02 | Concurrency/resources | Simultaneous rooms up to existing capacity; no extra polling, no extra gameplay requests for ordinary selections, bounded indexed queries and admin pagination. |
| O03 | Production verification | Full typecheck, build, SQL and browser regressions pass, no open high-priority defects; check Cloudflare actual version and production smoke tests. Report exactly which checks were executed and any limitations. |

## Release order

1. Inventory current live schema/content and capture a safe backup; settle permanent question IDs, visibility, versioning, sources and stats semantics.
2. Implement authoritative catalog/editor, word-submit retirement and safe import/export. Validate isolation and preserve existing content.
3. Populate verified content in controlled batches; validate counts, bilingual pair integrity and coverage before enabling.
4. Implement Classic round-two draw and Quiz gamble category/difficulty; run backend state-machine tests, then frontend sync and audio tests.
5. Run full regression suite on a current isolated schema; update outdated fixtures instead of loosening meaningful assertions. Use rollback-only production checks only when safe and never with real active games.
6. Publish only after the owner explicitly requests Deploy and required checks pass. Confirm actual public version. If a required test cannot be run, report the blocker and do not mark the release fully verified.

This document is the test specification, not test evidence. No 7.6.0 feature or production migration is implied by committing it.
