# Avatar sets – 5.7.1

The active set is the original ten poo characters recovered from the saved November 13 artwork: classic, royal, sunglasses, pirate, wizard, mohawk, cowboy, rainbow, hero and alien. All active exports live in `public/avatars/poo/` as transparent 256px WebP files. The picker continues to show eight random unique options and pin a saved choice.

Existing IDs are not changed in the database. Old face and builder IDs display via modulo ten. Local saved selections normalize to the matching active ID, as they already did when changing sets. Players may select a different character normally.

All original Mort1 files in `public/avatars/memes/` and colleague files in `public/avatars/colleagues/` are retained byte-for-byte. Their source catalogs are in `src/face-avatar-catalog.ts` and `src/face-avatar-files.ts`. To restore faces later, restore those two catalogs into the active `avatar-catalog.ts` / `avatar-files.ts` modules, update the portrait art revision, and verify picker/save/reload and layouts. Do not delete poo or face assets when switching sets. The Mort1 art direction in AGENTS.md remains the rule for any future face artwork.
