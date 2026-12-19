import {Users, Share2} from 'lucide-react';
import {Avatar} from './avatars';
import {BotCountPicker, BotLabel, PremiumLabel} from './bot-controls';
import {questionLanguageName} from './question-language';
import {playerColour} from './player-colours';
import {RoomQr} from './room-qr';
import type {State} from './game-types';

// A single room card on every lobby route. The only displayed code is the
// public join code; changing bots still requires the authenticated room owner.
export function LobbyRoom({state,tv=false,disabled=false,onBots,onShare,showLanguage=false}:{
 state:State;tv?:boolean;disabled?:boolean;onBots?:(count:number)=>void;onShare?:()=>void;showLanguage?:boolean;
}){
 const {room,stats,players,me}=state;
 const humans=stats.humans??players.filter(p=>!p.isBot).length;
 const bots=stats.manualBots??stats.bots??players.filter(p=>p.isBot&&!p.isAutoBot).length;
 return <section className="lobby-room" aria-label="Room and players">
  <div className={'lobby-join '+(tv?'tv-join-ticket':'room-ticket')}>
   <div className="tv-join-copy">
    <strong className="lobby-room-code">{room.code}</strong>
    <p>{location.host+'/play'}</p>
    {onShare&&<button type="button" className="lobby-share" onClick={onShare}><Share2 size={16}/>Invite</button>}
   </div>
   <RoomQr code={room.code}/>
  </div>
  <div className="lobby-roster">
   <div className="lobby-roster-bar">
    <div className="lobby-player-count" aria-live="polite"><Users size={20}/><strong>{stats.players}/12</strong><span>players</span></div>
    {onBots?<BotCountPicker compact value={bots} max={Math.max(0,12-humans)} disabled={disabled} onChange={onBots}/>:showLanguage&&<span className="lobby-language-status">{questionLanguageName(room.questionLanguage)}</span>}
   </div>
   <div className={'lobby-player-list '+(tv?'tv-player-list':'player-grid')}>
    {players.map(p=><div className="lobby-player" key={p.id} data-player-colour={p.slot} style={playerColour(p.slot)}>
     <Avatar premium={p.isPremium} id={p.avatarId} slot={p.slot} size={72}/>
     <strong className="player-nickname" title={p.nickname}>{p.nickname}{p.id===me?.id?' (you)':''}</strong>
     {p.isBot&&<BotLabel/>}{p.isPremium&&<PremiumLabel/>}{p.isVip&&<small className="vip-label">VIP</small>}
    </div>)}
   </div>
   {onBots&&room.gameMode!=='quiz'&&stats.players<4&&<button type="button" className="lobby-fill-bots" disabled={disabled} onClick={()=>onBots(Math.max(0,4-humans))}>Fill to four players</button>}
  </div>
 </section>;
}
