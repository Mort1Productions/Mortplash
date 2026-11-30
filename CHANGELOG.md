# Changelog

## Unreleased

No unreleased changes.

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
