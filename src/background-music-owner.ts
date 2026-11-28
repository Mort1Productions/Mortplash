import {setLobbyMusic} from './lobby-music';
import {setStartMusic} from './start-music';
let owner:symbol|null=null;
export function claimBackgroundMusic(next:symbol){owner=next;}
export function releaseBackgroundMusic(previous:symbol){if(owner!==previous)return;owner=null;setLobbyMusic(false);setStartMusic(null);}
