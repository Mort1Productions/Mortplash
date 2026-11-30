# Avatar art – 5.6.3

Final game assets: `public/avatars/colleagues/*.webp`. All portraits are separate transparent 256×256 WebP files. The original eight Mort1 drawings are unchanged.

## Approved direction

Use the first three detailed colleague portraits from approximately 12:31–12:36 Oslo time on 2026-11-30. The user explicitly preferred these first drafts over both the flat cartoon v5.6.0 series and the simpler v5.6.1 caricatures, and requested four meme expressions per person with different mixes rather than identical sets.

References: brown-haired, lightly stubbled man with cheek mole; spiky silver-blond, blue-eyed man; very short-haired, blue-eyed man with a short reddish beard. Their original Library names are `Mortplash-portrett med skjevt, skeptisk smil.png`, `Sølvblond spillavatar med varmt smil.png`, and `Forbløffet skallet skjeggemann som spillavatar.png`.

## Prompt set and rendering

Derived with the built-in image-generation tool, one expression per asset, using the corresponding original face as the identity and style reference. Preserve identity, age, hair/eye colours, facial marks and facial hair. Match the originals' warm peach skin, fine hair detail, softly modelled dimensional shading, highlights, subtle skin texture and fine wine-brown contours. Do not flatten into vector art or simplified cel shading. One complete floating head per square, including full hair, ears and chin; no neck, shoulders, text, stars or background shadow. Real transparent alpha. One iris and pupil per open eye; no iris or pupil visible in closed eyes.

| Person / stable IDs | Expressions and prompt variations |
| --- | --- |
| Brown / 30000–30003 | Shocked (wide eyes/open mouth); original skeptical face; smug (self-satisfied asymmetric smirk); rage (scrunched brows/clenched teeth) |
| Silver / 30004–30007 | Eye-roll (both eyes up in disbelief); skeptical (doubtful sideways glance); laughing (eyes shut/joyful tears); hide the pain (awkward toothy grin with anxious eyes) |
| Beard / 30008–30011 | Original shocked face; crying (dramatic downturned mouth/tears); Gigachad (exaggerated square jaw/raised chin); rage (glaring eyes/clenched teeth) |

The original brown skeptical and bearded shocked portraits are reused directly. Other chosen expressions are edits of their original identity reference. Drafts made before the user requested varied meme sets are omitted when redundant.

## Compatibility and delivery

Keep historical image filenames as well, so already open clients keep working when a slot gets a different expression. The catalog supplies current reaction names.

Keep IDs 30000–30011 assigned to the same people and slots; labels and artwork may change without reassigning a stored identity. All other legacy IDs keep the old modulo-eight display mapping. No live database changes are required.

The picker draws eight unique portraits from all twenty on mount, keeps that sample stable while typing, switching language, selecting and receiving room updates, and pins a saved selection when needed. Persist the stable ID, never the shuffled position.

Export source PNGs to transparent 256×256 WebP with quality 82. Refresh the art-only cache revision for this artwork release; gameplay-only releases need not invalidate portraits. Verify dimensions, alpha and browser decode for all twelve colleague files, and preserve mobile/TV display and saved selection.

Export check for 5.6.3: 20 transparent 256×256 portraits, 11,090–17,136 bytes each, 270,376 bytes total. All original eight Mort1 files are unchanged.
