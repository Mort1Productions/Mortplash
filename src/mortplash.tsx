import {useResultViewport} from './result-viewport';
import {MobileCountdown} from './mobile-countdown';
import {navigate} from "./navigation";
import {GameStart} from './game-start';
import {Version} from './version';
import {ThemeBadge,themeName} from './theme-picker';
import {AnimatedLogo} from './animated-logo';
"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { gameApi } from "./game-api";
import { Avatar, AvatarPicker, avatarName, getAvatar, isAvatarId } from "./avatars";
import { ArrowRight, ArrowLeft, Check, ChevronRight, Clock3, Copy, Eye, EyeOff, LockKeyhole, LogOut, Plus, Send, Share2, Users } from "lucide-react";

import { LanguageSwitch, translateError, useLocale } from "./locale";
import { BotCountPicker, BotLabel } from "./bot-controls";
import type { State } from "./game-types";
import { SoundControl, useGameSound } from "./game-sound";
import { MatchupBadge, RoundIntro, RoundResults, Scoreboard, WinnerCelebration } from "./round-ui";
import { ScreenShare } from "./screen-share";
import { QuestionLanguagePicker, questionLanguageName, type QuestionLanguage } from "./question-language";
import { PartyWriting, AnswerText } from './party-ui';
import {WordHub} from './word-hub';
import {RoundBrand} from './round-title';
import {SharedMini} from './shared-mini';
import {SpecialStage} from './special-stage';
import {useRoundViewport} from './round-viewport';
import {StudioBackdrop} from './studio-backdrop';
import { MiniBreak } from './party-minigames';
import { CatBreak, questionTheme, nextStage } from './question-scene';
import { RevealCountdown, useRoundPresentation } from './round-presentation';

function PlayerTools({compact,children}:{compact:boolean;children:React.ReactNode}){const {t}=useLocale();return compact?<details className="player-tools"><summary aria-label={t('Spillmeny','Game menu')}>•••</summary><div className="game-tools">{children}</div></details>:<div className="game-tools">{children}</div>;}
type Session = { capabilities?:{remix?:number;wordBank?:boolean}; loggedIn: boolean; username: string | null; activeRooms?:number;maxActiveRooms?:number;rooms: { code: string; phase: string; round: number; expired?:boolean;created_at?:number }[]; realtime?: { url?: string; key?: string } };
const emptySession: Session = { loggedIn: false, username: null, rooms: [] };

function Mascot({ slot = 0, avatarId, size = 100 }: { slot?: number; avatarId?: number; size?: number }) { return <Avatar id={avatarId} slot={slot} size={size} />; }
function Logo({ small = false }: { small?: boolean }) { return <a className={small ? "image-logo image-logo-small" : "image-logo"} href="/" aria-label="Mortplash, back to home"><AnimatedLogo/></a>; }
function Spinner() { return <span className="spinner" aria-label="Loading" />; }

export default function Game({ initialHost = false, embeddedHost = false }: { initialHost?: boolean; embeddedHost?:boolean }) {
  const {language,t}=useLocale();
  const [theme,setTheme]=useState('none');
  const [botCount,setBotCount]=useState(0);
  const [view, setView] = useState<"entry" | "host" | "room">(initialHost ? "host" : "entry");
  const [session, setSession] = useState<Session>(emptySession), [ready, setReady] = useState(false);
  const [nickname, setNickname] = useState("");
  const [avatarId, setAvatarId] = useState<number | null>(null), [editingAvatar, setEditingAvatar] = useState(false);
  const [input, setInput] = useState(""), [code, setCode] = useState(""), [game, setGame] = useState<State | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [offline, setOffline] = useState(false);
  const [username, setUsername] = useState(""), [password, setPassword] = useState(""), [visible, setVisible] = useState(false), [rounds, setRounds] = useState(3);
  const [questionLanguage, setQuestionLanguage] = useState<QuestionLanguage>("nb");
  const [answer, setAnswer] = useState(""), [selected, setSelected] = useState<string | null>(null), [now, setNow] = useState(Date.now()), [offset, setOffset] = useState(0), [toast, setToast] = useState("");
  const voteInFlight=useRef(false);
  const inFlight = useRef(false), lastRound = useRef(""), lastVote = useRef("");
  const presentation=useRoundPresentation(game),g=presentation.state;
  useRoundViewport(!initialHost&&!embeddedHost&&view==='room'&&!!g);
  const sound = useGameSound(g,{preGame:view!=='room',silent:!initialHost||embeddedHost});
  function token(c: string) { try { return localStorage.getItem("mortplash-" + c) || ""; } catch { return ""; } }
  async function api<T = { token?: string; code: string; nickname?: string; avatarId?: number }>(action?: string, data: Record<string, unknown> = {}, room = code): Promise<T> {
    return gameApi<T>(action, data, room);
  }
  async function refresh(c = code) {
    if (!c || inFlight.current) return; inFlight.current = true;
    try { const s = await api<State>(undefined, {}, c); setGame(s); setOffset(s.serverTime - Date.now()); setOffline(false); const roundKey=c+":"+s.room.round; if (lastRound.current !== roundKey) { lastRound.current=roundKey; setAnswer(""); } const voteKey=roundKey+":"+s.room.phase+":"+(s.matchup?.id || ""); if(lastVote.current!==voteKey){lastVote.current=voteKey;setSelected(null);} }
    catch (e) { const err = e as Error & { status?: number }; if ([401, 404, 410].includes(err.status || 0)) { setView("entry"); setCode(""); setGame(null); setInput(c); if (err.status !== 401 || token(c)) setError(translateError(err.message,language)); } else setOffline(true); }
    finally { inFlight.current = false; }
  }
  function open(c: string) { setError(""); setGame(null); setEditingAvatar(false); setCode(c); setView("room"); history.replaceState(null, "", (initialHost?"/host?room=":"/play?room=") + c); }
  useEffect(() => { try { setNickname(localStorage.getItem("mortplash-nickname") || ""); const stored = localStorage.getItem("mortplash-avatar"),saved=Number(stored); if (stored!==null&&Number.isSafeInteger(saved)&&saved>=0){const classic=getAvatar(saved).id;setAvatarId(classic);if(saved!==classic)localStorage.setItem("mortplash-avatar",String(classic));} } catch {} const c = new URLSearchParams(location.search).get("room")?.toUpperCase(); if (c && /^[A-Z]{4}$/.test(c)) { setInput(c); setCode(c); setView("room"); } api<Session>(undefined, {}, "").then(setSession).catch(() => {}).finally(() => setReady(true)); }, []);
  useEffect(() => { if (view !== "room" || !code) return; refresh(code); const id = setInterval(() => { if (!document.hidden) refresh(code); }, 1200); const visible = () => { if (!document.hidden) refresh(code); }; document.addEventListener("visibilitychange", visible); return () => { clearInterval(id); document.removeEventListener("visibilitychange", visible); }; }, [code, view]);
  useEffect(() => {
    const { url, key } = session.realtime || {};
    if (view !== "room" || !code || !url || !key) return;
    let disposed = false;
    let disconnect: (() => void) | undefined;
    import("@supabase/supabase-js").then(({ createClient }) => {
      if (disposed) return;
      const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      const channel = client.channel("mortplash:" + code)
        .on("broadcast", { event: "updated" }, () => { if (!document.hidden) refresh(code); })
        .subscribe(status => { if (status === "SUBSCRIBED") refresh(code); });
      disconnect = () => { void client.removeChannel(channel); };
    }).catch(() => { /* Polling keeps the game available if Realtime is offline. */ });
    return () => { disposed = true; disconnect?.(); };
  }, [code, view, session.realtime?.url, session.realtime?.key]);
  useEffect(() => {
    if (view !== "room" || !code || !game?.room.deadline) return;
    const remaining = game.room.deadline - Date.now() - offset;
    if (remaining < 0) return;
    const id = setTimeout(() => refresh(code), remaining + 100);
    return () => clearTimeout(id);
  }, [code, view, game?.room.deadline, offset]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(id); }, []);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(""), 3500); return () => clearTimeout(id); }, [toast]);
  const tvOpening=useRef(false);
  useEffect(()=>{if(!session.loggedIn||view==='room'||new URLSearchParams(location.search).get('view')==='admin')return;const rooms=session.rooms.filter(r=>r.phase!=='finished'&&!r.expired);if(rooms.length===1)open(rooms[0].code);},[session.loggedIn,session.rooms,view]);
  useEffect(()=>{if(embeddedHost||!g?.isHost||new URLSearchParams(location.search).get('view')==='admin'||tvOpening.current)return;tvOpening.current=true;let disposed=false;void api<{screenToken:string}>('screen_link',{},code).then(data=>{if(disposed)return;if(!/^[a-f0-9]{64}$/.test(data.screenToken))throw new Error('Could not create TV view.');sessionStorage.setItem('mortplash-tv-'+code,data.screenToken);navigate('/host?room='+code,true);}).catch(e=>{if(!disposed)setError(translateError(e.message,language));}).finally(()=>{tvOpening.current=false;});return()=>{disposed=true;};},[g?.isHost,code]);
  async function perform(fn: () => Promise<void>) { if (busy) return; setBusy(true); setError(""); try { await fn(); } catch (e) { setError(translateError(e instanceof Error ? e.message : "Could not connect.",language)); } finally { setBusy(false); } }
  async function join(e?: FormEvent) { e?.preventDefault(); if (!isAvatarId(avatarId)) { setError(translateError("Pick an avatar before joining.",language)); return; } const c = (code || input).toUpperCase(); await perform(async () => { const r = await api("join", { nickname, avatarId }, c); if (r.token) { try { localStorage.setItem("mortplash-" + c, r.token); localStorage.setItem("mortplash-nickname", r.nickname || nickname.trim());  } catch { throw new Error("Your browser needs to allow local storage to join."); } } try { localStorage.setItem("mortplash-avatar", String(r.avatarId ?? avatarId)); } catch {} if (isAvatarId(r.avatarId)) setAvatarId(r.avatarId); open(c); await refresh(c); }); }
  async function saveAvatar() { if (!isAvatarId(avatarId)) return; await perform(async () => { await api("avatar", { avatarId }); try { localStorage.setItem("mortplash-avatar", String(avatarId)); } catch {} setEditingAvatar(false); await refresh(); }); }
  useEffect(() => { const update = () => document.documentElement.toggleAttribute("data-motion-paused", document.hidden); update(); document.addEventListener("visibilitychange", update); return () => { document.removeEventListener("visibilitychange", update); document.documentElement.removeAttribute("data-motion-paused"); }; }, []);
  async function login(e: FormEvent) { e.preventDefault(); await perform(async () => { await api("login", { username, password }, ""); setPassword(""); setSession(await api<Session>(undefined, {}, "")); }); }
  async function manageRoom(room:Session['rooms'][number]){const remove=room.phase==='lobby'||room.phase==='finished'||room.expired;if(!confirm(remove?t(`Slette spill ${room.code}? Spilldataene fjernes permanent. Godkjente ord beholdes.`,`Delete game ${room.code}? Game data is removed permanently. Approved words are kept.`):t(`Avslutte spill ${room.code} for alle spillerne?`,`Finish game ${room.code} for everyone?`)))return;await perform(async()=>{await api(remove?'delete_room':'finish',{},room.code);setSession(await api<Session>(undefined,{},''));});}
  useEffect(()=>{const back=()=>{if(!new URLSearchParams(location.search).has('room')){setView(location.pathname==='/host'?'host':'entry');setCode('');setGame(null);}};window.addEventListener('popstate',back);return()=>window.removeEventListener('popstate',back);},[]);
  async function create() { await perform(async () => { const r = await api("create", { rounds, questionLanguage, botCount, theme }, ""); open(r.code); setSession(await api<Session>(undefined,{},'')); await refresh(r.code); }); }
  function changeQuestionLanguage(value: QuestionLanguage) {
    if (busy || !game || game.room.phase !== "lobby") return;
    setGame(current => current ? { ...current, room: { ...current.room, questionLanguage: value } } : current);
    // action() refreshes the authoritative state, including on a failed update.
    void action("language", { questionLanguage: value });
  }
  async function action(name: string, data: Record<string, unknown> = {}) { await perform(async () => { try { await api(name, { expectedRound: game?.room.round, matchupId: name === "answer" ? game?.me?.matchupId : game?.matchup?.id, ...data }); if(name==='vote')setSelected(null); } finally { await refresh(); } }); }
  async function share() { const url = location.origin + "/play?room=" + code; try { if (navigator.share) await navigator.share({ title: "Mortplash", text: t("Romkode: ","Room code: ") + code, url }); else { await navigator.clipboard.writeText(url); setToast(t("Invitasjonslenke kopiert","Invite link copied")); } } catch (e) { if (!(e instanceof Error && e.name === "AbortError")) setToast(t("Romkode: ","Room code: ") + code); } }
  useEffect(()=>{ if(g) window.scrollTo(0,0); },[code,g?.room.phase,g?.room.round,g?.matchup?.id]);
  const seconds = g?.room.deadline ? Math.max(0, Math.ceil((g.room.deadline - now - offset) / 1000)) : 0;
  const canVote = g?.room.matchupMode ? !!g.matchup?.canVote : !!g?.me;
  useResultViewport(!initialHost&&!embeddedHost&&view==='room'&&g?.room.phase==='results');
  const compactPlayer=view==='room'&&!!g&&!['lobby','theme_roll'].includes(g.room.phase);
  const voteTotal = g?.stats.eligibleVoters ?? g?.stats.players ?? 0;
  return <main className={"mort-app"+(initialHost?' host-controller':'')+(view==='entry'&&!initialHost?' player-entry':'')} data-round={view === 'room' ? g?.room.round || 0 : 0} data-phase={view==='room' ? g?.room.phase : undefined} data-result-kind={g?.room.resultKind} data-question={g?.room.questionOrdinal??0} style={questionTheme(view==='room'?g:null)}>{initialHost&&!embeddedHost&&g?.room.phase==='theme_roll'&&<GameStart state={g}/>}<StudioBackdrop state={view==='room'?g:null} lights={initialHost&&!embeddedHost}/><div className="ambient-gradient" aria-hidden="true"/><div className="mobile-shell">
    <header className="topbar"><Logo small/>{view==='entry'&&!initialHost&&<details className="entry-menu"><summary aria-label={t('Språk og versjon','Language and version')}>{language==='nb'?'NO':'EN'}</summary><div><LanguageSwitch/><Version/></div></details>}{view==='entry'&&initialHost ? <a className="host-link" href="/host" onClick={e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();navigate('/host');}}><LockKeyhole size={14}/>{t('Vert','Host')}</a> : <a className="icon-link" href="/" onClick={e=>{e.preventDefault();navigate('/');}} aria-label={t('Til forsiden','Back to home')}><ArrowLeft size={21}/></a>}</header>
    {view!=='entry'||initialHost?<Version/>:null}{initialHost?<PlayerTools compact={compactPlayer}><LanguageSwitch/>{!embeddedHost&&<SoundControl sound={sound}/>}{session.capabilities?.wordBank!==false&&<WordHub state={g} host={session.loggedIn} username={session.username}/>}{g?.isHost&&<ScreenShare key={code} code={code}/>}</PlayerTools>:!g&&view!=='entry'?<div className="game-tools"><LanguageSwitch/></div>:null}
    {error && <div className="notice error" role="alert">{error}<button aria-label={t('Lukk melding','Dismiss message')} onClick={()=>setError('')}>×</button></div>}
    {offline && <div className="notice" role="status">{t('Kobler til på nytt …','Reconnecting …')}</div>}
    {view==='entry' && <section className="entry-screen"><form className="panel join-card" onSubmit={join}>
      <label className="nickname-label" htmlFor="room-code">{t('Romkode','Room code')}</label><input id="room-code" aria-label={t('Romkode','Room code')} className="code-input" placeholder="ABCD" value={input} onChange={e=>setInput(e.target.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,4))} autoCapitalize="characters" autoComplete="off" spellCheck={false} minLength={4} maxLength={4} required/>
      <label className="nickname-label" htmlFor="player-nickname">{t('Kallenavn','Nickname')}</label><input id="player-nickname" className="nickname-input" autoComplete="nickname" value={nickname} onChange={e=>setNickname(e.target.value)} minLength={2} maxLength={18} required/>
      <AvatarPicker value={avatarId} onChange={setAvatarId} disabled={busy}/>
      <button aria-label={t('Bli med','Join game')} className="button primary" disabled={busy||input.length!==4||nickname.trim().length<2||avatarId===null}>{busy?<Spinner/>:<>{t('Bli med','Join game')}<ArrowRight size={20}/></>}</button>
    </form></section>}
    {view==='host' && <section className="host-screen">{!ready ? <div className="loading-block"><Spinner/></div> : !session.loggedIn ? <><h1>{t('Vertsinnlogging','Host login')}</h1><form className="panel login-form" onSubmit={login}>
      <label htmlFor="host-name">{t('Brukernavn','Username')}</label><input id="host-name" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={e=>setUsername(e.target.value)} required/>
      <label htmlFor="host-password">{t('Passord','Password')}</label><div className="password-wrap"><input id="host-password" type={visible?'text':'password'} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/><button className="password-eye" type="button" aria-label={visible?t('Skjul passord','Hide password'):t('Vis passord','Show password')} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={20}/>:<Eye size={20}/>}</button></div>
      <button className="button primary" disabled={busy}>{busy?<Spinner/>:<>{t('Logg inn','Log in')}<ArrowRight size={20}/></>}</button>
    </form></> : <><div className="session-line"><span className="status-pill"><i className="live-dot"/>{session.username}</span><button className="icon-link" aria-label={t('Logg ut','Log out')} onClick={()=>perform(async()=>{await api('logout',{},'');setSession(emptySession);})}><LogOut size={18}/></button></div><h1>{t('Opprett spill','Create game')}</h1><p className="active-room-count">{session.activeRooms??session.rooms.filter(r=>r.phase!=='finished'&&!r.expired).length}/3 {t('aktive spill','active games')}</p>{(session.activeRooms??0)>3&&<p className="notice">{t('Avslutt eller slett et eldre spill for å komme innenfor grensen på tre.','Finish or delete an older game to return to the three-game limit.')}</p>}<div className="panel">
      <QuestionLanguagePicker value={questionLanguage} onChange={setQuestionLanguage} disabled={busy}/><span className="field-label">{t('Runder','Rounds')}</span><div className="round-options">{[3,5].map(n=><button key={n} className={rounds===n?'selected':''} onClick={()=>setRounds(n)} aria-pressed={rounds===n}><strong>{n}</strong><span>{t('runder','rounds')}</span></button>)}</div>
      <BotCountPicker value={botCount} onChange={setBotCount} disabled={busy}/>{session.capabilities?.remix!==4&&<p className="notice" role="status">{t('Spillserveren må oppdateres før du kan opprette et nytt spill.','The game server needs an update before you can create a new game.')}</p>}<button className="button primary" disabled={busy||session.capabilities?.remix!==4||(session.activeRooms??0)>=3} onClick={create}>{busy?<Spinner/>:<>{t('Opprett rom','Create room')}<Plus size={20}/></>}</button>
    </div>{session.rooms.some(r=>r.phase!=='finished')&&<div className="recent-rooms"><h2>{t('Dine rom','Your rooms')}</h2>{session.rooms.filter(r=>r.phase!=='finished').map(r=><div key={r.code} className="recent-room-row"><button className="recent-room" disabled={r.expired||busy} onClick={()=>open(r.code)}><strong>{r.code}</strong><span>{r.expired?t('Utløpt','Expired'):r.phase==='finished'?t('Avsluttet','Finished'):r.phase==='lobby'?'Lobby':`${t('Runde','Round')} ${r.round}`}</span><ChevronRight size={18}/></button><button className="room-manage" disabled={busy} aria-label={(r.phase==='lobby'||r.phase==='finished'||r.expired?t('Slett spill ','Delete game '):t('Avslutt spill ','Finish game '))+r.code} onClick={()=>void manageRoom(r)}>{r.phase==='lobby'||r.phase==='finished'||r.expired?t('Slett','Delete'):t('Avslutt','Finish')}</button></div>)}</div>}</>}</section>}
    {view==='room'&&!g&&<div className="loading-block"><Spinner/><p>{t('Laster rom …','Loading room …')}</p></div>}
    {view==='room'&&g&&<section className="room-screen">{g.room.phase==='theme_roll'&&!initialHost&&<p className="waiting-box">{t('Spillet starter – følg med på host-skjermen.','Game starting – watch the host screen.')}</p>}{!g.room.remixMode&&g.room.phase==='write'&&(!g.room.flowMode||g.room.questionNumber===1)&&<RoundIntro key={code+':'+g.room.round} round={g.room.round}/>}
      {!compactPlayer&&<RoundBrand state={g}/>}<div className={g.room.phase==='lobby'?'lobby-theme':'round-theme'}>{g.room.phase==='lobby'?<ThemeBadge id={g.room.theme}/>:<span className="round-theme-name">{themeName(g.room.theme)}</span>}</div><div className="room-meta">{g.room.phase!=='lobby'&&<button className="room-chip" onClick={async()=>{try{await navigator.clipboard.writeText(code);setToast(t('Romkode kopiert','Room code copied'));}catch{setToast(code);}}}><strong>{code}</strong><Copy size={12}/></button>}<span>{g.isHost?t('VERT','HOST'):t('SPILLER','PLAYER')}</span>{g.me&&<Mascot avatarId={g.me.avatarId} slot={g.me.slot} size={38}/>}</div>
            
      {g.room.phase==='lobby'&&<><div className="room-ticket"><strong>{code}</strong><button className="button secondary" onClick={share}><Share2 size={18}/>{t('Inviter spillere','Invite players')}</button></div>
        <div className="players-section"><div className="section-label"><span><Users size={16}/>{g.stats.players}/12 {t('spillere','players')}{(g.stats.bots??0)>0&&` · ${g.stats.bots} ${g.stats.bots===1?'Mortbot':'Mortbots'}`}</span></div><div className="player-grid">{g.players.map(p=><div className="player" key={p.id}><Mascot avatarId={p.avatarId} slot={p.slot} size={65}/><span className="player-nickname">{p.nickname}{p.id===g.me?.id?t(' (deg)',' (you)'):''}</span>{p.isBot&&<BotLabel/>}{p.isVip&&<small className="vip-label">{t('SPILLLEDER','VIP')}</small>}</div>)}{g.stats.players<4&&Array.from({length:4-g.stats.players},(_,i)=><div className="player-empty" key={i}><Plus size={24}/></div>)}</div></div>
        {g.isHost?<div className="panel lobby-settings"><QuestionLanguagePicker name="lobby-question-language" value={g.room.questionLanguage??'nb'} disabled={busy} onChange={changeQuestionLanguage}/><BotCountPicker value={g.stats.manualBots??g.stats.bots??0} max={12-(g.stats.humans??g.players.filter(p=>!p.isBot).length)} disabled={busy} onChange={count=>action('bots',{count})} fill={g.stats.players<4?()=>action('bots',{count:Math.max(0,4-(g.stats.humans??g.players.filter(p=>!p.isBot).length))}):undefined}/></div>:<p className="question-language-status">{t('Spørsmål','Questions')}: <strong>{questionLanguageName(g.room.questionLanguage)}</strong></p>}
        {g.me&&<div className="my-avatar-card"><Avatar id={g.me.avatarId} slot={g.me.slot} size={52}/><div><span className="eyebrow">{t('DIN FIGUR','YOUR AVATAR')}</span></div><button type="button" className="text-button" onClick={()=>{setAvatarId(getAvatar(g.me?.avatarId,g.me?.slot??0).id);setEditingAvatar(!editingAvatar);}}>{editingAvatar?t('Lukk','Close'):t('Bytt','Change')}</button>{editingAvatar&&<div className="avatar-editor"><AvatarPicker value={avatarId} onChange={setAvatarId} disabled={busy}/><button className="button secondary" disabled={busy||avatarId===null} onClick={saveAvatar}>{busy?<Spinner/>:<>{t('Lagre figur','Save avatar')}<Check size={17}/></>}</button></div>}</div>}
        {g.isHost?<><button className="button primary" disabled={busy||g.stats.players<4} onClick={()=>action('start')}>{busy?<Spinner/>:<>{t('Start spillet','Start game')}<ArrowRight size={20}/></>}</button>{g.isHost&&!g.me&&<form className="host-player-join" onSubmit={join}><label className="nickname-label" htmlFor="host-player-nickname">{t('Kallenavnet ditt','Your nickname')}</label><input id="host-player-nickname" className="nickname-input" autoComplete="nickname" value={nickname} onChange={e=>setNickname(e.target.value)} minLength={2} maxLength={18} required/><AvatarPicker value={avatarId} onChange={setAvatarId} disabled={busy}/><button className="button secondary" disabled={busy||(g.stats.players>=12&&!(g.stats.autoBots??0))||nickname.trim().length<2||avatarId===null}>{t('Spill selv','Play along')}<Plus size={14}/></button></form>}</>:<div className="waiting-box">{g.room.flowMode?t('Venter på spilllederen eller TV-skjermen','Waiting for the VIP or TV'):t('Venter på verten','Waiting for the host')}</div>}
      </>}
      {['mini','mini_results'].includes(g.room.phase)&&<SharedMini key={code+':mini'} state={g} startedAt={presentation.startedAt}/>}
      {['setup','shortlist'].includes(g.room.phase)&&<SpecialStage key={code+':'+g.room.round+':'+g.room.phase} state={g} busy={busy} seconds={seconds} act={(name,data)=>void action(name,data)}/>}
      {['write','vote'].includes(g.room.phase)&&<><div className="round-meta"><span className="status-pill">{t('RUNDE','ROUND')} {g.room.round}/{g.room.maxRounds}</span><MobileCountdown seconds={seconds} duration={g.room.phase==='write'?(g.room.writeSeconds??90):45}/></div><MatchupBadge state={g}/><h1 className="play-heading">{g.room.phase==='write'?(g.room.partyMode?t('Dine svar','Your answers'):g.room.flowMode&&!g.me?.canAnswer?t('Følg duellen','Watch the duel'):t('Skriv et svar','Write an answer')):t('Stem','Vote')}</h1>
        {g.room.prompt&&<div className="prompt-card"><span className="eyebrow">{t('SPØRSMÅL','QUESTION')}</span><h2>{g.room.prompt}</h2></div>}
        {g.room.phase==='write'&&(g.room.partyMode?<PartyWriting key={code+':'+g.room.round} state={g} busy={busy} seconds={seconds} submit={(matchupId,lines)=>void action('answer',{matchupId,lines})}/>:g.me?g.me.answer?<div className="submitted"><div className="success-circle"><Check size={28}/></div><h2>{t('Svaret er sendt','Answer submitted!')}</h2><p className="your-answer">“{g.me.answer}”</p>{g.room.flowMode&&g.me.canPet?<CatBreak key={g.room.code+':'+g.room.round} state={g}/>:<p className="intro">{t('Venter på resten.','Waiting for the others.')}</p>}</div>:g.room.flowMode&&!g.me.canAnswer?<div className="waiting-box">{t('Du svarer når det er din duell. Følg med på skjermen.','You answer when it is your duel. Watch the screen.')}</div>:<form className="answer-form" onSubmit={e=>{e.preventDefault();action('answer',{answer});}}><label htmlFor="your-answer">{t('Svaret ditt','Your answer')}</label><textarea id="your-answer" placeholder={t('Skriv her …','Write here …')} value={answer} onChange={e=>setAnswer(e.target.value)} maxLength={180} required rows={4}/><span className="character-count">{answer.length}/180</span><button className="button primary" disabled={busy||!answer.trim()||seconds===0}>{busy?<Spinner/>:<>{t('Send svar','Send answer')}<Send size={18}/></>}</button></form>:<div className="waiting-box">{t('Spillerne svarer på telefonene sine.','Players are answering on their phones.')}</div>)}
        {g.room.phase==='vote'&&<>{g.matchup?.isContestant&&<div className="contestant-notice"><strong>{t('Du er med i dette oppgjøret.','You’re in this matchup!')}</strong><p>{t('De andre spillerne stemmer.','The other players are voting.')}</p></div>}{g.me?.vote&&<div className="vote-sent" role="status"><Check size={20}/><strong>{t('Stemmen er sendt','Vote submitted!')}</strong></div>}<div className="answer-options">{g.answers.map((a,i)=><button key={a.id} className={'answer-option '+(selected===a.id||g.me?.vote===a.id||g.me?.chosenAnswers?.includes(a.id)?'answer-selected ':'')+(a.isOwn?'answer-own':'')} disabled={busy||!canVote||a.isOwn||!!g.me?.chosenAnswers?.includes(a.id)||!!g.me?.vote||!g.me||seconds===0} onClick={async()=>{if(voteInFlight.current)return;voteInFlight.current=true;setSelected(a.id);try{await action('vote',{answerId:a.id});}finally{voteInFlight.current=false;}}}><span className="answer-letter">{String.fromCharCode(65+i)}</span><span><AnswerText answer={a}/>{a.isOwn&&<small>{t('Ditt svar','Your answer')}</small>}</span>{(selected===a.id||g.me?.vote===a.id||g.me?.chosenAnswers?.includes(a.id))&&<Check size={20}/>}</button>)}</div></>}
        {!g.room.remixMode&&g.room.partyMode&&g.room.phase==='vote'&&g.me?.canPet&&<MiniBreak key={code+':'+g.room.round} state={g}/>}
        <div className="progress-meta"><span>{g.room.phase==='write'?t(`${g.stats.answers} av ${g.stats.writers??g.stats.players} har svart`,`${g.stats.answers} of ${g.stats.writers??g.stats.players} answered`):t(`${g.stats.votes} av ${voteTotal} har stemt`,`${g.stats.votes} of ${voteTotal} voted`)}</span><div className="progress-track"><i style={{width:`${100*(g.room.phase==='write'?g.stats.answers:g.stats.votes)/Math.max(1,g.room.phase==='write'?(g.stats.writers??g.stats.players):voteTotal)}%`}}/></div></div>
      </>}
      {['results','finished'].includes(g.room.phase)&&<>{g.room.phase==='results'&&<RevealCountdown seconds={presentation.seconds} label={g.room.flowMode?nextStage(g,language==='nb'):undefined} automatic={g.room.flowMode}/>}<WinnerCelebration state={g} startedAt={presentation.startedAt}/><Scoreboard state={g} startedAt={presentation.startedAt}/>{g.room.flowMode&&g.room.phase==='results'?<></>:g.isHost?g.room.phase==='results'?<button className="button primary next-round" disabled={busy||presentation.locked} onClick={()=>action('next')}>{busy?<Spinner/>:<>{presentation.locked?t(`Neste runde om ${presentation.seconds} s`,`Next round in ${presentation.seconds}s`):g.room.round>=g.room.maxRounds?t('Vis sluttresultatet','Final results'):t('Neste runde','Next round')}<ArrowRight size={20}/></>}</button>:<a className="button primary" href="/host">{t('Nytt spill','New game')}<ArrowRight size={20}/></a>:g.room.phase==='results'?<div className="waiting-box">{t('Venter på verten','Waiting for the host')}</div>:<a className="button secondary" href="/">{t('Til forsiden','Back to home')}<ArrowRight size={19}/></a>}{g.room.phase==='results'&&<details className="round-details"><summary>{t('Alle svar og stemmer','All answers and votes')}</summary><RoundResults state={g}/></details>}</>}
      {g.isHost&&!['lobby','finished'].includes(g.room.phase)&&<details className="host-controls"><summary><LockKeyhole size={13}/>{t('Vertskontroller','Host controls')}</summary><div>{g.room.phase==='write'&&<button className="button secondary" disabled={busy} onClick={()=>action('open_vote')}>{t('Avslutt svaringen','End writing')}</button>}{g.room.phase==='vote'&&<button className="button secondary" disabled={busy} onClick={()=>action('reveal')}>{t('Avslutt oppgjøret','End matchup')}</button>}<button className="text-button" disabled={busy||(['results','mini_results'].includes(g.room.phase)&&presentation.locked)} onClick={()=>{if(confirm(t('Avslutte spillet og vise poengene?','End the game and show the scores?')))action('finish');}}>{t('Avslutt spillet','End game')}</button></div></details>}
    </section>}
  </div>{toast&&<div className="toast" role="status"><Check size={17}/>{toast}</div>}</main>;
}
