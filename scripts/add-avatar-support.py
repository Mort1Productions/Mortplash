from pathlib import Path

root = Path(__file__).resolve().parents[1]
def change(text, old, new):
    if text.count(old) != 1:
        raise RuntimeError(f'Expected one match, got {text.count(old)}: {old[:110]}')
    return text.replace(old, new)

ui = (root/'src/mortplash.tsx').read_text()
ui = change(ui, 'import { gameApi } from "./game-api";', 'import { gameApi } from "./game-api";\nimport { Avatar, AvatarPicker, getAvatar, isAvatarId } from "./avatars";')
start = ui.index('const colors = ')
end = ui.index('\ntype Player', start)
ui = ui[:start] + ui[end+1:]
ui = ui.replace('slot: number; nickname: string;', 'slot: number; avatarId?: number; nickname: string;')
ui = change(ui, 'slot?: number; nickname?: string;', 'slot?: number; avatarId?: number; nickname?: string;')
start = ui.index('function Mascot(')
end = ui.index('\nfunction Logo', start)
ui = ui[:start] + 'function Mascot({ slot = 0, avatarId, size = 100 }: { slot?: number; avatarId?: number; size?: number }) { return <Avatar id={avatarId} slot={slot} size={size} />; }' + ui[end:]
ui = change(ui, 'const [nickname, setNickname] = useState("");', 'const [nickname, setNickname] = useState("");\n  const [avatarId, setAvatarId] = useState<number | null>(null), [editingAvatar, setEditingAvatar] = useState(false);')
ui = change(ui, 'code: string; nickname?: string }>(action?', 'code: string; nickname?: string; avatarId?: number }>(action?')
ui = change(ui, 'setError(""); setGame(null); setCode(c);', 'setError(""); setGame(null); setEditingAvatar(false); setCode(c);')
ui = change(ui, 'setNickname(localStorage.getItem("mortplash-nickname") || "");', 'setNickname(localStorage.getItem("mortplash-nickname") || ""); const stored = localStorage.getItem("mortplash-avatar"); if (stored !== null && isAvatarId(Number(stored))) setAvatarId(Number(stored));')
ui = change(ui, 'async function join(e?: FormEvent) { e?.preventDefault();', 'async function join(e?: FormEvent) { e?.preventDefault(); if (!isAvatarId(avatarId)) { setError("Pick an avatar before joining."); return; }')
ui = change(ui, 'await api("join", { nickname }, c)', 'await api("join", { nickname, avatarId }, c)')
ui = change(ui, 'localStorage.setItem("mortplash-nickname", r.nickname || nickname.trim());', 'localStorage.setItem("mortplash-nickname", r.nickname || nickname.trim()); localStorage.setItem("mortplash-avatar", String(r.avatarId ?? avatarId));')
anchor = '  async function login(e: FormEvent)'
extra = '''  async function saveAvatar() { if (!isAvatarId(avatarId)) return; await perform(async () => { await api("avatar", { avatarId }); try { localStorage.setItem("mortplash-avatar", String(avatarId)); } catch {} setEditingAvatar(false); await refresh(); }); }
  useEffect(() => { const update = () => document.documentElement.toggleAttribute("data-motion-paused", document.hidden); update(); document.addEventListener("visibilitychange", update); return () => { document.removeEventListener("visibilitychange", update); document.documentElement.removeAttribute("data-motion-paused"); }; }, []);
'''
ui = change(ui, anchor, extra+anchor)
ui = change(ui, '<main className="mort-app"><div className="decor', '<main className="mort-app"><div className="ambient-gradient" aria-hidden="true" /><div className="decor')
ui = change(ui, 'required /><label className="eyebrow" htmlFor="room-code">', 'required /><AvatarPicker value={avatarId} onChange={setAvatarId} disabled={busy} /><label className="eyebrow" htmlFor="room-code">')
ui = change(ui, 'busy || input.length !== 4 || nickname.trim().length < 2', 'busy || input.length !== 4 || nickname.trim().length < 2 || avatarId === null')
ui = change(ui, 'minLength={2} maxLength={18} required /><button className="text-button"', 'minLength={2} maxLength={18} required /><AvatarPicker value={avatarId} onChange={setAvatarId} disabled={busy} /><button className="text-button"')
ui = change(ui, 'busy || g.stats.players >= 12 || nickname.trim().length < 2', 'busy || g.stats.players >= 12 || nickname.trim().length < 2 || avatarId === null')
ui = ui.replace('<Mascot slot={g.me.slot}', '<Mascot avatarId={g.me.avatarId} slot={g.me.slot}')
ui = ui.replace('<Mascot slot={p.slot}', '<Mascot avatarId={p.avatarId} slot={p.slot}')
ui = ui.replace('<Mascot slot={a.slot}', '<Mascot avatarId={a.avatarId} slot={a.slot}')
my_avatar = '''{g.me && <div className="my-avatar-card"><Avatar id={g.me.avatarId} slot={g.me.slot} size={52} /><div><span className="eyebrow">YOUR AVATAR</span><strong>{getAvatar(g.me.avatarId, g.me.slot).name}</strong></div><button type="button" className="text-button" onClick={() => { setAvatarId(g.me?.avatarId ?? (g.me?.slot ?? 0) % 10); setEditingAvatar(!editingAvatar); }}>{editingAvatar ? "Close" : "Change"}</button>{editingAvatar && <div className="avatar-editor"><AvatarPicker value={avatarId} onChange={setAvatarId} disabled={busy} /><button className="button secondary" disabled={busy || avatarId === null} onClick={saveAvatar}>{busy ? <Spinner /> : <>Save avatar <Check size={17} /></>}</button></div>}</div>}'''
ui = change(ui, '</div></div>{g.isHost ? <><button', '</div></div>'+my_avatar+'{g.isHost ? <><button')
(root/'src/mortplash.tsx').write_text(ui)

api = (root/'backend/current-mortplash_api.sql').read_text()
api = change(api, 'body text; chosen uuid;', 'selected_avatar integer;\n  body text; chosen uuid;')
validation = '''  if action in ('join','avatar') and _request ? 'avatarId' then
    if jsonb_typeof(_request->'avatarId') is distinct from 'number' then return mortplash_private.error_response(400,'Choose one of the ten avatars.'); end if;
    if (_request->>'avatarId')::numeric not between 0 and 9 or (_request->>'avatarId')::numeric<>trunc((_request->>'avatarId')::numeric) then return mortplash_private.error_response(400,'Choose one of the ten avatars.'); end if;
    selected_avatar:=(_request->>'avatarId')::numeric::integer;
  end if;
'''
api = change(api, "  if action='join' then", validation+"  if action='join' then")
api = change(api, "    if me.id is not null then return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true,'existing',true)); end if;", """    if me.id is not null then
      if r.phase='lobby' and selected_avatar is not null then update mortplash_private.players p set avatar_id=selected_avatar where p.id=me.id; end if;
      return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true,'existing',true,'avatarId',case when r.phase='lobby' and selected_avatar is not null then selected_avatar else coalesce(me.avatar_id,me.slot%10) end));
    end if;""")
api = change(api, 'insert into mortplash_private.players(room_code,slot,nickname,nickname_key,token_hash,joined_at)', 'insert into mortplash_private.players(room_code,slot,nickname,nickname_key,token_hash,joined_at,avatar_id)')
api = change(api, "values(code,new_slot,nickname,nickname_key,encode(extensions.digest(secret_token,'sha256'),'hex'),now_ms);", "values(code,new_slot,nickname,nickname_key,encode(extensions.digest(secret_token,'sha256'),'hex'),now_ms,coalesce(selected_avatar,new_slot%10));")
api = change(api, "jsonb_build_object('token',secret_token,'slot',new_slot,'nickname',nickname)", "jsonb_build_object('token',secret_token,'slot',new_slot,'nickname',nickname,'avatarId',coalesce(selected_avatar,new_slot%10))")
anchor = '  perform mortplash_private.advance_room(code);'
pos = api.index(anchor)
api = api[:pos]+'''  if action='avatar' then
    if me.id is null then return mortplash_private.error_response(401,'Join as a player to choose an avatar.'); end if;
    if r.phase<>'lobby' then return mortplash_private.error_response(409,'Avatars can be changed in the lobby.'); end if;
    if selected_avatar is null then return mortplash_private.error_response(400,'Choose one of the ten avatars.'); end if;
    update mortplash_private.players p set avatar_id=selected_avatar where p.id=me.id;
    return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true,'avatarId',selected_avatar));
  end if;
'''+api[pos:]

state = (root/'backend/current-room_state.sql').read_text()
state = change(state, 'select p.id,p.slot,p.nickname,count(v.id)*100 as score', 'select p.id,p.slot,p.nickname,coalesce(p.avatar_id,p.slot%10) as "avatarId",count(v.id)*100 as score')
state = change(state, "'slot',me.slot,'nickname',me.nickname,", "'slot',me.slot,'avatarId',coalesce(me.avatar_id,me.slot%10),'nickname',me.nickname,")
state = change(state, "jsonb_build_object('slot',p.slot,'nickname',p.nickname,", "jsonb_build_object('slot',p.slot,'avatarId',coalesce(p.avatar_id,p.slot%10),'nickname',p.nickname,")
migration = '''-- Mortplash: selectable avatars. Existing clients remain compatible.
alter table mortplash_private.players add column avatar_id smallint check (avatar_id between 0 and 9);
create trigger mortplash_player_avatar_changed after update of avatar_id on mortplash_private.players
for each row when (old.avatar_id is distinct from new.avatar_id) execute function mortplash_private.broadcast_update();
'''+api+'\n'+state+"\nnotify pgrst,'reload schema';\n"
(root/'backend/avatar-update.sql').write_text(migration)
print('Prepared avatar picker, animated background markup, and compatible Supabase migration.')
