# 7.6.0 staging — retire public word submissions

Approved change: remove public/room player suggestions; keep Mort1 editor, all stored words and moderation records, word-smuggling, bot and prompt selection, and special-round settings.

- Frontend: WordHub is Mort1-only, WordBox is host-only and no longer renders a player submission form.
- Backend: the staged migration refuses both public_word_suggest and suggest_word at the web gateway and the two existing downstream private routines. It does not modify tables or ACLs. Exact authorization anchors were checked against the deployed function definitions on 2026-12-16; the migration fails rather than guessing if an anchor changes.
- Regression test: node scripts/test-word-submission-retirement.mjs (isolated PGlite). Old historical fixtures and tests that intentionally exercise the earlier submission behavior are retained. Current-schema suite and browser verification remain required. No production migration or publication performed.
- Candidate answer keys and editorial review remain in private storage, not the public repository.

Status: staged implementation; runtime and deployment gates remain outstanding.
