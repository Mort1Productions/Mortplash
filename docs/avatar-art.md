# Avatar art – 5.6.0

Final game assets: `public/avatars/colleagues/{brown,silver,beard}-{shocked,skeptical,laughing,rage}.webp`.

Each of the three added identities has four expressions. The original Mort1 bank keeps all eight images and IDs. New portraits use IDs 30000–30011, confirmed unused in existing rooms and highscores before assignment; they fit the existing validator. Other legacy IDs retain the previous modulo-eight display mapping. No live database writes were needed.

## Art direction and prompt set

Generated with the built-in image-generation tool; transparent alpha preserved in 384×384 WebP exports. Early realistic drafts were discarded after the user requested the original Mortplash cartoon style.

Shared direction: identity from the supplied head portrait, style from the existing `skeptical.webp` Mort1 avatar. Redraw as a cartoon with wine-brown outlines, chunky hair shapes, smooth warm peach colours, simple cel shading, graphic highlights and exaggerated expressive proportions. Preserve age, hairstyle, hair/eye colour, facial hair and identifying features. No realistic skin texture, pores or individual realistic hair strands. One floating head only, entire hair, ears and chin visible; square transparent canvas; no neck, shoulders, text, scene, sticker border or decorative sparkles. Sparkles are added separately by the game.

Expression prompts applied to each identity:

- **Shocked:** huge wide eyes, raised eyebrows and an open O mouth.
- **Skeptical:** narrowed sideways eyes, one eyebrow dramatically raised, the other low, closed lips in a doubtful asymmetric smirk.
- **Laughing:** eyes squeezed shut, lifted cheeks, a giant toothy laugh and small joyful tears.
- **Rage:** steep downward eyebrows, scrunched nose, narrowed glaring eyes and big clenched teeth; comical frustration.

The shocked cartoon serves as the reference for the other three expressions to maintain a consistent person and rendering style. Identity descriptions: swept brown hair with light stubble and cheek mole; short spiky silver-blond hair with blue eyes and a clean-shaven older face; very short hair with blue eyes and a short reddish-brown beard.

## Picker behaviour

Draw eight unique portraits from the full bank on each picker mount. Keep the sample stable while typing, changing language, selecting, and receiving room updates. Include an already selected portrait even if it was not drawn. Store identity by stable ID, never by its position in the shuffled grid.
