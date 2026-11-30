# Avatar art – 5.6.4

Final game assets: `public/avatars/colleagues/*.webp`. All portraits are separate transparent 256×256 WebP files. The original eight Mort1 drawings are unchanged.

## Approved direction and prompt set

The original Mort1 cartoons in `public/avatars/memes/` are canonical. The user approved the brown-haired skeptical cartoon preview on 2026-11-30: generated source `exec-aff7fa58-06cf-4bfa-aca0-25e91cb62cf6.png` (Library: Skeptical Brown-Haired Cartoon Avatar.png). That exact drawing is used for the brown skeptical slot and as the art-style reference for every remaining expression.

The v5.6.3 detailed/realistic direction is superseded. Use original colleague portraits only for identity, never for rendering style. Each generated expression uses the approved cartoon master as image 1; silver-haired and bearded faces use their original portrait as image 2 for identity only. Produced with the built-in image-generation tool, one asset per expression.

Shared prompt: bold dark plum outlines, simplified warm peach/orange shading in large shapes, clean cream highlights, rounded exaggerated cartoon proportions, expressive brows and nose, chunky graphic hair locks with a few illustrated highlights. No realistic pores, individual hairs or photorealistic modelling. Keep each person's hair, eyes, facial hair and identifying marks. One complete floating head, no neck, shoulders, text, decorations or shadow; true transparent alpha. One iris and pupil per open eye; closed eyes show neither.

| Person / stable IDs | Expressions and prompt variations |
| --- | --- |
| Brown / 30000–30003 | Shocked (wide eyes/open mouth); original skeptical face; smug (self-satisfied asymmetric smirk); rage (scrunched brows/clenched teeth) |
| Silver / 30004–30007 | Eye-roll (both eyes up in disbelief); skeptical (doubtful sideways glance); laughing (eyes shut/joyful tears); hide the pain (awkward toothy grin with anxious eyes) |
| Beard / 30008–30011 | Original shocked face; crying (dramatic downturned mouth/tears); Gigachad (exaggerated square jaw/raised chin); rage (glaring eyes/clenched teeth) |


## Compatibility and delivery

Keep historical image filenames as well, so already open clients keep working when a slot gets a different expression. The catalog supplies current reaction names.

Keep IDs 30000–30011 assigned to the same people and slots; labels and artwork may change without reassigning a stored identity. All other legacy IDs keep the old modulo-eight display mapping. No live database changes are required.

The picker draws eight unique portraits from all twenty on mount, keeps that sample stable while typing, switching language, selecting and receiving room updates, and pins a saved selection when needed. Persist the stable ID, never the shuffled position.

Export source PNGs to transparent 256×256 WebP with quality 82. Refresh the art-only cache revision for this artwork release; gameplay-only releases need not invalidate portraits. Verify dimensions, alpha and browser decode for all twelve colleague files, and preserve mobile/TV display and saved selection.

Export check 5.6.4: 20 transparent 256×256 WebP images, 11,090–17,400 bytes each; 282,194 bytes total. Original eight Mort1 images remain byte-identical.
