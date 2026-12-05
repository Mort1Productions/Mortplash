// Separate, alpha-transparent portraits with consistent 256px canvases.
// Historical filenames remain stable for open/cached clients; current reaction
// names live in avatar-catalog.ts and may differ from these original filenames.
export const avatarFiles:Readonly<Record<number,string>> = {
  0: "/avatars/memes/hide-the-pain.webp",
  1: "/avatars/memes/shocked.webp",
  2: "/avatars/memes/skeptical.webp",
  3: "/avatars/memes/gigachad.webp",
  4: "/avatars/memes/laughing.webp",
  5: "/avatars/memes/crying.webp",
  6: "/avatars/memes/smug.webp",
  7: "/avatars/memes/rage.webp",

  30000: "/avatars/colleagues/brown-shocked.webp",
  30001: "/avatars/colleagues/brown-skeptical.webp",
  30002: "/avatars/colleagues/brown-laughing.webp",
  30003: "/avatars/colleagues/brown-rage.webp",
  30004: "/avatars/colleagues/silver-shocked.webp",
  30005: "/avatars/colleagues/silver-skeptical.webp",
  30006: "/avatars/colleagues/silver-laughing.webp",
  30007: "/avatars/colleagues/silver-rage.webp",
  30008: "/avatars/colleagues/beard-shocked.webp",
  30009: "/avatars/colleagues/beard-skeptical.webp",
  30010: "/avatars/colleagues/beard-laughing.webp",
  30011: "/avatars/colleagues/beard-rage.webp",
};
