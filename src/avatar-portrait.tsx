import type {CSSProperties} from 'react';
import {avatarFiles} from './avatar-files';

// Three registered 256px frames, packed into one request per character.
const ART_REVISION='poo-idle-3f-v1';
export function AvatarPortrait({id}:{id:number}) {
  const source=avatarFiles[id]??avatarFiles[0];
  return <span className="avatar-portrait" style={{'--avatar-idle-delay':`${-(id%18)*.43}s`,'--avatar-idle-duration':`${2.4+(id%4)*.25}s`} as CSSProperties}>
    <img className="avatar-frames" src={source+'?v='+ART_REVISION} alt="" width="768" height="256" decoding="async" draggable={false}/>
  </span>;
}
