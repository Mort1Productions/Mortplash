import {avatarFiles} from './avatar-files';

// Each portrait is a separate transparent image on the same square canvas.
// Keep its aspect ratio at every size; no sprite clipping or background fill.
export function AvatarPortrait({id}:{id:number}) {
  return <img className="avatar-portrait" src={avatarFiles[id] ?? avatarFiles[0]} alt="" width="384" height="384" decoding="async" draggable={false}/>;
}
