# Avatar art – 5.6.1

Final game assets: `public/avatars/colleagues/{brown,silver,beard}-{shocked,skeptical,laughing,rage}.webp`.

Each of the three added identities has four expressions. The original Mort1 bank keeps all eight drawings and IDs; only their exported resolution/file weight is reduced. New portraits use IDs 30000–30011, confirmed unused in existing rooms and highscores before assignment; they fit the existing validator. Other legacy IDs retain the previous modulo-eight display mapping. No live database writes were needed.

## Art direction and prompt set

Generated with the built-in image-generation tool; transparent alpha preserved in 256×256 WebP exports. Early realistic drafts were discarded after the user requested the original Mortplash cartoon style.

Approved reference: style test 3 (simple, exaggerated silver-blond caricature), approved by the user on 2026-11-30. It has a larger broad nose, rounded cheeks and chin, small expressive almond eyes and deliberately fewer details. The homepage face provides the lighter peach-beige skin palette and warm ivory highlights.

Shared prompt direction: match that simple caricature master, with large coherent shadow shapes, rounded painted volume and dark wine-brown variable-weight contours. Use around 10–15 chunky hair locks and a handful of clean expressive crease lines; no photographic texture or excessive hair/wrinkle detail. Preserve each person's own hair and eye colour, facial hair and identifying features. One floating head only, complete hair, ears and chin visible, no neck or shoulders, 86% canvas height, real alpha transparency. No text, decorations, sticker border or background shadow. Each open eye has exactly one iris and one pupil; closed laughing eyes show neither. Eye anatomy was visually reviewed in each generated result.

Expression prompts applied to each identity:

- **Shocked:** huge wide eyes, raised eyebrows and an open O mouth.
- **Skeptical:** narrowed sideways eyes, one eyebrow dramatically raised, the other low, closed lips in a doubtful asymmetric smirk.
- **Laughing:** eyes squeezed shut, lifted cheeks, a giant toothy laugh and small joyful tears.
- **Rage:** steep downward eyebrows, scrunched nose, narrowed glaring eyes and big clenched teeth; comical frustration.

The skeptical simple caricature serves as the reference for the other three expressions to maintain a consistent person and rendering style. Identity descriptions: swept brown hair with light stubble and cheek mole; short spiky silver-blond hair with blue eyes and a clean-shaven older face; very short hair with blue eyes and a short reddish-brown beard.

## Picker behaviour

Draw eight unique portraits from the full bank on each picker mount. Keep the sample stable while typing, changing language, selecting, and receiving room updates. Include an already selected portrait even if it was not drawn. Store identity by stable ID, never by its position in the shuffled grid.

## Small-file delivery

All 20 shipped portraits are 256×256 WebP images with alpha. Source-quality generated versions remain separate from the shipped files. An art-only URL revision refreshes cached portraits once for this artwork change; later gameplay-only releases need not invalidate them. Only images referenced by the visible game screen are loaded.

Export check for 5.6.1: 20 images, 11,090–15,934 bytes each, 259,138 bytes in total (previous bank: 675,534 bytes; 61.6% reduction). Dimensions and alpha were checked for every file; pupils were reviewed visually before export.
