# 7.6.2 rollout and timing

The backend migration `backend/anticipation-762.sql` adds two fields to the private Mortplash rooms table and patches current functions with unique, fail-closed anchors. It is repeatable, contains no question content, and affects no Wizurd table.

- `presentationVersion:1` is sent when a current host creates a room. Existing rooms and hosts with cached older builds do not get new timing. No migration of existing game data.
- `opensAt` is a server timestamp computed **after** preparation. The original input time is preserved. The public state exposes timing only; answers and correct keys remain protected. Early actions are rejected, bots follow their existing deadline-relative schedule, and score math is unchanged.
- Two seconds for Classic writing/voting and Quiz multiple-choice, true/false, numeric and wager windows. Classic setup/shortlist and all minigames are unchanged. The shared visual timeline skips stale local result holding when a new input window is already open.
- QR renders in a canvas using pinned qrcode, dark plum on opaque cream with a four-module quiet zone. QR is a public play link, not a screen credential.
- Fullscreen uses the native browser API with a prefixed Safari fallback, toggles only on a user gesture, exits through the browser, and does not store or transmit a game setting.

## Verification
Run `npm run check`, `npm run test:content-expansion`, `npm run test:kids`, `npm run test:anticipation`, `npm run test:sync`, `npm run test:smart-tv` (with MORTPLASH_KIDS_TEST=1), and `npm run test:tv`. Use real Chromium 119 and current Chromium where available. The browser suite tests actual canvas decoding, room link prefill, responsive controls, native fullscreen/unsupported help and countdown reconnect. Physical TVs, iPhones and Android devices require separate testing.

## Rollback
Revert frontend to 7.6.1; its room creation omits presentationVersion so new rooms retain old timing. Existing 7.6.2 rooms can finish; do not rewrite live deadlines. The extra backend fields and functions can remain for compatibility. Restore the prior function definitions only after all anticipation-enabled games finish and only if a backend rollback is necessary.
