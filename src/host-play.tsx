import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Check,Gamepad2,X} from 'lucide-react';
import {Avatar,AvatarPicker,getAvatar,isAvatarId} from './avatars';
import type {State} from './game-types';
import './host-play.css';

// A host's opted-in participant is intentionally separate from the ordinary
// /play identity on the same browser. Never put the player token in a URL,
// a shared screen link, or public room state.
const key=(code:string,username:string)=>'mortplash-host-player:'+username+':'+code;
const valid=(token:unknown):token is string=>typeof token==='string'&&/^[a-f0-9]{64}$/.test(token);
export function readHostPlayer(code:string,username:string){
 try{const token=localStorage.getItem(key(code,username));return valid(token)?token:'';}catch{return '';}
}
export function saveHostPlayer(code:string,username:string,token:string){
 if(!valid(token))throw Error('Could not establish your player session.');
 localStorage.setItem(key(code,username),token);
}
export function forgetHostPlayer(code:string,username:string,token:string){
 try{if(readHostPlayer(code,username)===token)localStorage.removeItem(key(code,username));}catch{}
}
export function checkHostPlayerStorage(code:string,username:string){
 try{const probe=key(code,username)+':probe';localStorage.setItem(probe,'1');localStorage.removeItem(probe);}
 catch{throw Error('Your browser needs to allow local storage to join.');}
}

export function HostPlayButton({me,username,disabled,onJoin}:{me:State['me'];username:string;disabled:boolean;onJoin:(nickname:string,avatarId:number)=>Promise<void>}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [nickname,setNickname]=useState(username),[avatarId,setAvatarId]=useState(0);
 const dialog=useRef<HTMLDialogElement>(null),button=useRef<HTMLButtonElement>(null),pending=useRef(false);
 function show(){
  // Keep the name meaningful and preselect a familiar avatar, not a random
  // unconfirmed choice. Existing participants can update their avatar only.
  let saved=0;try{const v=localStorage.getItem('mortplash-avatar');if(v!==null&&isAvatarId(Number(v)))saved=Number(v);}catch{}
  setNickname(me?.nickname??username);setAvatarId(me?getAvatar(me.avatarId,me.slot).id:saved);setError('');setOpen(true);
 }
 useEffect(()=>{
  if(!open)return;const el=dialog.current;if(!el)return;
  try{if(typeof el.showModal==='function'&&!el.open)el.showModal();else el.setAttribute('open','');}catch{el.setAttribute('open','');}
  return()=>{try{if(el.open&&typeof el.close==='function')el.close();}catch{}button.current?.focus({preventScroll:true});};
 },[open]);
 const dismiss=()=>{if(!pending.current)setOpen(false);};
 return <><button ref={button} type="button" className={'host-play-button'+(me?' is-playing':'')} aria-label={me?'Host & Play — change avatar':'Host & Play'} aria-haspopup="dialog" disabled={disabled} title={disabled&&!me?'Host & Play unavailable while the room is full or updating':undefined} onClick={show}>{me?<><Avatar id={me.avatarId} slot={me.slot} size={24}/><span>Playing</span><Check size={13}/></>:<><Gamepad2 size={19}/><span>Host &amp; Play</span></>}</button>
 {open&&createPortal(<dialog ref={dialog} className="host-play-dialog" aria-labelledby="host-play-title" onCancel={e=>{e.preventDefault();dismiss();}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();dismiss();}}}>
  <form onSubmit={async e=>{
   e.preventDefault();if(pending.current||!isAvatarId(avatarId)||nickname.trim().length<2)return;
   pending.current=true;setBusy(true);setError('');
   try{await onJoin(nickname.trim(),avatarId);setOpen(false);}
   catch(e){setError(e instanceof Error?e.message:'Could not join. Try again.');}
   finally{pending.current=false;setBusy(false);}
  }}>
   <header><h2 id="host-play-title"><Gamepad2 size={22}/>{me?'Your avatar':'Host & Play'}</h2><button type="button" className="host-play-close" aria-label="Close Host & Play" disabled={busy} onClick={dismiss}><X size={20}/></button></header>
   {!me&&<label className="host-play-name">Nickname<input autoComplete="nickname" value={nickname} onChange={e=>setNickname(e.target.value)} minLength={2} maxLength={128} required disabled={busy}/></label>}
   <AvatarPicker value={avatarId} onChange={setAvatarId} disabled={busy}/>
   {error&&<p className="host-play-error" role="alert">{error}</p>}
   <button type="submit" className="button primary host-play-confirm" disabled={busy||nickname.trim().length<2||!isAvatarId(avatarId)}>{busy?'Joining…':me?'Save avatar':'Join quiz'} <Check size={18}/></button>
  </form>
 </dialog>,document.body)}</>;
}
