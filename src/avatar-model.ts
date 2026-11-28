// Versioned numeric encoding preserves existing IDs and remains portable in every state payload.
export type Figure = { eyes:number; nose:number; mouth:number; hair:number; skin:number };
export const SKINS=['#f6c5a2','#eda36f','#f8d0b2','#c67b49','#f2c6ae','#d99060','#e7aa7e','#9e5434'];
export const FIGURE_COUNT=8**4*SKINS.length;
export const isAvatarId=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<FIGURE_COUNT+10;
export function encodeFigure(f:Figure){return 10+f.eyes+8*f.nose+64*f.mouth+512*f.hair+4096*f.skin;}
export function decodeFigure(id?:number|null,slot=0):Figure{
 if(!isAvatarId(id)||id<10){const n=isAvatarId(id)?id:((slot%10)+10)%10;return {eyes:n%8,nose:n%4,mouth:n%8,hair:n%8,skin:n%6};}
 let n=id-10;return {eyes:n%8,nose:Math.floor(n/8)%8,mouth:Math.floor(n/64)%8,hair:Math.floor(n/512)%8,skin:Math.floor(n/4096)};
}
export function randomFigure():number{const a=new Uint32Array(5);crypto.getRandomValues(a);return encodeFigure({eyes:a[0]%8,nose:a[1]%8,mouth:a[2]%8,hair:a[3]%8,skin:a[4]%SKINS.length});}
export const PART_NAMES={
 eyes:[['Åpne','Bright'],['Søvnige','Sleepy'],['Mistenksomme','Suspicious'],['Øyevipper','Lashes'],['Store','Wide'],['Skjelende','Cross-eyed'],['Svarte briller, hvite glass','Black frames, white lenses'],['Glade','Happy']],
 nose:[['Liten','Small'],['Rund','Round'],['Lang','Long'],['Bred','Wide'],['Oppstopper','Upturned'],['Spiss','Pointed'],['Klovn','Clown'],['Fregner','Freckles']],
 mouth:[['Glis','Grin'],['Smil','Smile'],['Leppestift','Lipstick'],['Sur','Grumpy'],['Overrasket','Surprised'],['Brun bart','Brown moustache'],['Svart bart og hakeskjegg','Black moustache and goatee'],['Vampyr','Vampire']],
 hair:[['Sideskill','Side part'],['Langt','Long'],['Bob','Bob'],['Krøller','Curls'],['Knute','Bun'],['Hanekam','Mohawk'],['Skallet','Bald'],['Bustete','Spiky']]
} as const;
