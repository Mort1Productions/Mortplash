import {requestJson} from './request-json';
import {createSyncClientId} from './browser-compat';
import { supabaseUrl, publishableKey, apiEndpoint } from "./config";

const HOST_SESSION = "mortplash-host-session";
function hostToken() { try { return sessionStorage.getItem(HOST_SESSION) || ""; } catch { return ""; } }
function playerToken(room: string) { try { return localStorage.getItem("mortplash-" + room) || ""; } catch { return ""; } }
// A private device secret keeps one best result per player without merging names.
// Only its hash is stored on the server; it is never included in public state.
function highscoreKey() {
  try {
    let key=localStorage.getItem('mortplash-highscore-key');
    if(!key || !/^[a-f0-9]{64}$/.test(key)) {
      key=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
      localStorage.setItem('mortplash-highscore-key',key);
    }
    return key;
  } catch { return undefined; }
}
const syncClient=createSyncClientId();
const actionStates=new Map<string,any>();
const roomStates=new Map<string,any>();
export async function gameApi<T = { token?: string; code: string; nickname?: string }>(action?: string, data: Record<string, unknown> = {}, room = "", auth?:{playerToken:string}): Promise<T> {
  const player = room && !["screen_state","screen_start"].includes(action??"") ? (auth?.playerToken ?? playerToken(room)) : "", host = ["screen_state","screen_start"].includes(action??"") ? "" : (location.pathname.replace(/\/$/,'')==='/play'?'':hostToken());
  const stateRead=(!action&&!!room)||action==='state'||action==='screen_state';
  const stateKey=room+':'+(action==='screen_state'?'screen':'player')+':'+player+':'+host;
  const previous=roomStates.get(stateKey);
  if(stateRead){window.dispatchEvent(new CustomEvent('mortplash-read-start',{detail:{code:room}}));}
  if(stateRead&&actionStates.has(stateKey)){const state=actionStates.get(stateKey);actionStates.delete(stateKey);roomStates.set(stateKey,state);return state as T;}
  const {response,json} = await requestJson(apiEndpoint, {
    method: "POST", cache: "no-store", credentials: "omit",
    headers: { "Content-Type": "application/json", apikey: publishableKey, ...(player ? { Authorization: "Bearer " + player } : {}), ...(host ? { "x-mortplash-host": host } : {}) },
    body: JSON.stringify({ action: action || (room ? "state" : "session"), code: room, ...data, flowVersion: 4, ...(stateRead&&syncClient&&previous?.room?.phase==='mini'?{miniOnly:true,syncClient}:{}), ...((player||action==='join')?{highscoreKey:highscoreKey()}:{} ) }),
  });
  if (!response.ok) throw Object.assign(new Error((json.error || "Please try again shortly.").replace(/Kids mode/g,"Family Friendly mode").replace(/Kids room/g,"Family Friendly room")), { status: response.status });
  // The gateway still resolves legacy English IDs; localized text comes from
  // the database so that the existing gateway can be retained unchanged.
  if (json.room && json.room.gameMode !== 'quiz' && Object.prototype.hasOwnProperty.call(json.room, 'questionText')) json.room.prompt=json.room.questionText ?? null;
  // PostgreSQL aggregates can return null before the first player/answer exists.
  // Keep the same array contract for both controller and read-only TV states.
  if (json.room) {
    const state = json as Record<string, unknown>;
    for (const key of ['players', 'answers', 'matchups', 'roundWinners']) {
      if (!Array.isArray(state[key])) state[key] = [];
    }
  }
  if (action === "login" && json.hostToken) {
    try { sessionStorage.setItem(HOST_SESSION, json.hostToken); } catch { throw new Error("Your browser needs to allow session storage for host login."); }
    delete json.hostToken;
  }
  if (action === "logout") { try { sessionStorage.removeItem(HOST_SESSION); } catch {} }
  if (!action && !room && !import.meta.env.VITE_MORTPLASH_LOCAL_API) json.realtime = { url: supabaseUrl, key: publishableKey };
  if((json as any).state){const state=(json as any).state;const key=room+':'+(action==='screen_start'?'screen':'player')+':'+player+':'+host;actionStates.set(key,state);}
  if(stateRead && (json as any).miniDelta){
    const delta=json as any;
    if(!previous||previous.room.phase!=='mini'||previous.room.round!==delta.round)throw new Error('Refresh your game clock.');
    const merged={...previous,mini:delta.mini,serverTime:delta.serverTime,syncDriver:delta.syncDriver};
    roomStates.set(stateKey,merged);return merged as T;
  }
  if(stateRead&&json.room)roomStates.set(stateKey,json);
  return json;
}
