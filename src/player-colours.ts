import type {CSSProperties} from 'react';
// The existing room slot is unique (0–11), persists through the session,
// and is independent of avatar, score, nickname or question answer.
export const PLAYER_COLOURS=[
 ['#aa58f4','#6b28ad'],['#3c96ff','#164da6'],['#f15c9c','#a32360'],
 ['#23bf9f','#08765e'],['#ff8f42','#ad4618'],['#efc342','#8d650b'],
 ['#4ccfe9','#08748e'],['#ed665c','#a12f2c'],['#85c94e','#42771c'],
 ['#a29aff','#5149b9'],['#e378d8','#923d89'],['#8bafd5','#375e90']
] as const;
export function playerColour(slot:number|undefined):CSSProperties|undefined {
 if(slot===undefined||!Number.isInteger(slot)||slot<0||slot>=PLAYER_COLOURS.length)return undefined;
 const [light,dark]=PLAYER_COLOURS[slot];
 return {'--player-accent':light,'--player-base':dark} as CSSProperties;
}
