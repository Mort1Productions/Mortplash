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

## Canonical Mort1 avatar style

- The original eight Mort1 cartoons in `public/avatars/memes/` are the authoritative Mortplash avatar style. Use these actual images as visual references for every new person and expression.
- Match their bold dark outlines, simplified warm shading, exaggerated cartoon proportions, expressive features and chunky illustrated hair. Keep each colleague recognisable within this shared style.
- Avoid realistic skin/pore texture, individually rendered hairs and photorealistic facial proportions. Earlier detailed colleague drafts and `docs/avatar-art.md` v5.6.3 describe a superseded direction, not the canonical style.
- Vary the meme expressions between people; some overlap is welcome. Different memes must still share the same Mort1 cartoon rendering style.
- Deliver small, transparent 256×256 WebP floating heads. Preserve complete hair, ears and chin; each open eye has exactly one iris and pupil.
- Preserve the original Mort1 drawings and existing avatar IDs. Do not treat an expression preference as permission to change the established art style.
