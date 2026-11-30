import {avatarFiles} from './avatar-files';

// Art-only revision: refresh cached portraits when artwork changes, independent
// of gameplay releases. Every portrait is an alpha-transparent 256px square.
const ART_REVISION='mort1-cartoon-256-v4';
export function AvatarPortrait({id}:{id:number}) {
  const source=avatarFiles[id]??avatarFiles[0];
  return <img className="avatar-portrait" src={source+'?v='+ART_REVISION} alt="" width="256" height="256" decoding="async" draggable={false}/>;
}
