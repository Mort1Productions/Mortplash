import {setLobbyMusic} from './lobby-music';
let owner:symbol|null=null;
export function claimBackgroundMusic(next:symbol){owner=next;}
export function releaseBackgroundMusic(previous:symbol){if(owner!==previous)return;owner=null;setLobbyMusic(false);}
