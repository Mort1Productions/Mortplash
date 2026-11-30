# Avatar art – 5.6.2

Final game assets: `public/avatars/colleagues/{brown,silver,beard}-{shocked,skeptical,laughing,rage}.webp`.

Each of the three added identities has four expressions. The original Mort1 bank keeps all eight drawings and IDs; only their exported resolution/file weight is reduced. New portraits use IDs 30000–30011, confirmed unused in existing rooms and highscores before assignment; they fit the existing validator. Other legacy IDs retain the previous modulo-eight display mapping. No live database writes were needed.

## Art direction and prompt set

Generated with the built-in image-generation tool; transparent alpha preserved in 256×256 WebP exports. Early realistic drafts were discarded after the user requested the original Mortplash cartoon style.

Approved reference: the original v5.6.0 cartoon series, selected again by the user on 2026-11-30 with the shocked, short-haired reddish-bearded portrait as the reference. Version 5.6.2 restores those exact twelve drawings from commit 465ab662, exported at 256×256. The simpler v5.6.1 caricatures are superseded.

Style: warm peach skin, ivory highlights, dark wine-brown outlines, expressive eyes and brows, cel-shaded volume, and more defined hair and beard detail. Preserve each person's identity, hair and eye colour. Floating heads only, without necks, shoulders, text or background; transparent alpha. Each open eye has one iris and pupil.

Expression prompts applied to each identity:

- **Shocked:** huge wide eyes, raised eyebrows and an open O mouth.
- **Skeptical:** narrowed sideways eyes, one eyebrow dramatically raised, the other low, closed lips in a doubtful asymmetric smirk.
- **Laughing:** eyes squeezed shut, lifted cheeks, a giant toothy laugh and small joyful tears.
- **Rage:** steep downward eyebrows, scrunched nose, narrowed glaring eyes and big clenched teeth; comical frustration.

Identity descriptions: swept brown hair with light stubble and cheek mole; short spiky silver-blond hair with blue eyes and a clean-shaven older face; very short hair with blue eyes and a short reddish-brown beard.

## Picker behaviour

Draw eight unique portraits from the full bank on each picker mount. Keep the sample stable while typing, changing language, selecting, and receiving room updates. Include an already selected portrait even if it was not drawn. Store identity by stable ID, never by its position in the shuffled grid.

## Small-file delivery

All 20 shipped portraits are 256×256 WebP images with alpha. Source-quality generated versions remain separate from the shipped files. An art-only URL revision refreshes cached portraits once for this artwork change; later gameplay-only releases need not invalidate them. Only images referenced by the visible game screen are loaded.

Export check for 5.6.2: 20 transparent 256×256 files, 11,090–18,466 bytes each, 286,528 bytes in total.
