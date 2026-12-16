# General-audience content refresh

Owner approved all 61 review entries for replacement. Keep the full game: same word-bank rows and moderation status, 50+50 Mortplash Universe prompts, two bilingual Classic prompts, bot answer/fallback pools, premium scoring, all minigames, art, assets and game modes. Existing dismissed entries remain dismissed. The existing eggplant (🍆) premium nickname trigger, badge, hidden marker and five-percent bonus remain unchanged. No player history or account is edited.

Apply `backend/content-refresh-20261216.sql` after the existing database migrations, with no active/lobby rooms. Run the verification SQL and existing gameplay regression checks. Historical migrations are kept intact to preserve their upgrade order; the final refresh replaces their seeded content and live routines. A successful commit is not a deployment.

Snapshot before refresh: 349 word rows (336 accepted), 384 Quiz questions, 50 prompts per language in t19. 85 matched live rows (72 accepted), 100 theme prompts, 4 bilingual standalone prompt strings. No public Quiz matches were found in the audit. The database migration must run before the refreshed source is published. No private user-submitted text is committed; word-bank matches are digests, new texts are generic. Historical Git commits are unchanged.

Live database migration applied on 2026-12-16. Post-migration counts and target scans passed. The premium function definition remained unchanged and 100 points still awards 105 to premium players. Current host authorization, capacity, Quiz modifier and content privacy tests passed. Older test fixtures rejected by current host permissions; full gameplay/browser tests remain outstanding.
