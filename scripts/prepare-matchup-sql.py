"""Assemble the backend SQL patch without connecting to Supabase."""
from pathlib import Path
import json

root = Path(__file__).resolve().parents[1]
base = (root / 'backend/avatar-update.sql').read_text(encoding='utf-8')
api = base[base.index('CREATE OR REPLACE FUNCTION public.mortplash_api'):base.index('CREATE OR REPLACE FUNCTION mortplash_private.room_state')]
api = api.replace('selected_avatar integer;', 'selected_avatar integer; active_id uuid; own_matchup uuid; bot_count integer;')
api = api.replace('insert into mortplash_private.rooms(code,host_user,max_rounds,prompt_ids,created_at) values(code,host_name,n,ids,now_ms);',
                  "insert into mortplash_private.rooms(code,host_user,max_rounds,prompt_ids,created_at,matchup_mode,question_language) values(code,host_name,n,ids,now_ms,true,coalesce(_request->>'questionLanguage','nb'));")
api = api.replace("  if action='create' then", """  if action='create' then
    if _request ? 'questionLanguage' and (jsonb_typeof(_request->'questionLanguage') is distinct from 'string' or (_request->>'questionLanguage') not in ('en','nb')) then
      return mortplash_private.error_response(400,'Choose English or Norsk (Bokmål) for the questions.');
    end if;""")
api = api.replace("  if action='create' then", """  if action='create' then
    if _request ? 'botCount' then
      if jsonb_typeof(_request->'botCount') is distinct from 'number' or (_request->>'botCount')::numeric not between 0 and 12 or (_request->>'botCount')::numeric<>trunc((_request->>'botCount')::numeric) then
        return mortplash_private.error_response(400,'Choose between 0 and 12 bots.');
      end if;
    end if;""")
api = api.replace("    return jsonb_build_object('status',200,'data',jsonb_build_object('code',code));", "    perform mortplash_private.configure_bots(code,coalesce((_request->>'botCount')::numeric::integer,0));\n    return jsonb_build_object('status',200,'data',jsonb_build_object('code',code));")
anchor = "  if action in ('join','avatar') and _request ? 'avatarId' then"
screen = """  if action='screen_link' then
    if not is_host then return mortplash_private.error_response(401,'Please log in as host first.'); end if;
    secret_token:=encode(extensions.gen_random_bytes(32),'hex');
    update mortplash_private.rooms room set screen_token_hash=encode(extensions.digest(secret_token,'sha256'),'hex') where room.code=code;
    return jsonb_build_object('status',200,'data',jsonb_build_object('code',code,'screenToken',secret_token));
  end if;
  if action='screen_state' then
    if r.screen_token_hash is null or r.screen_token_hash<>encode(extensions.digest(coalesce(_request->>'screenToken',''),'sha256'),'hex') then
      return mortplash_private.error_response(401,'This TV link is invalid. Ask the host to share a new TV link.');
    end if;
    if r.matchup_mode then
      perform mortplash_private.advance_matchups(code);
      return jsonb_build_object('status',200,'data',mortplash_private.matchup_state(code,null,'',true));
    end if;
    perform mortplash_private.advance_room(code);
    return jsonb_build_object('status',200,'data',mortplash_private.room_state(code,null,''));
  end if;
  if action='bots' then
    if not is_host then return mortplash_private.error_response(401,'Please log in as host first.'); end if;
    if r.phase<>'lobby' then return mortplash_private.error_response(409,'Bots can only be changed in the lobby.'); end if;
    if jsonb_typeof(_request->'count') is distinct from 'number' then return mortplash_private.error_response(400,'Choose between 0 and 12 bots.'); end if;
    if (_request->>'count')::numeric not between 0 and 12 or (_request->>'count')::numeric<>trunc((_request->>'count')::numeric) then return mortplash_private.error_response(400,'Choose between 0 and 12 bots.'); end if;
    bot_count:=(_request->>'count')::numeric::integer;
    select count(*) into n from mortplash_private.players p where p.room_code=code and not p.is_bot;
    if n+bot_count>12 then return mortplash_private.error_response(409,'There is not enough room for that many bots.'); end if;
    perform mortplash_private.configure_bots(code,bot_count);
    return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
  end if;
  if action='language' then
    if not is_host then return mortplash_private.error_response(401,'Please log in as host first.'); end if;
    if r.phase<>'lobby' then return mortplash_private.error_response(409,'Question language can only be changed in the lobby.'); end if;
    if jsonb_typeof(_request->'questionLanguage') is distinct from 'string' or (_request->>'questionLanguage') not in ('en','nb') then
      return mortplash_private.error_response(400,'Choose English or Norsk (Bokmål) for the questions.');
    end if;
    update mortplash_private.rooms room set question_language=_request->>'questionLanguage' where room.code=code;
    return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
  end if;
  if not r.matchup_mode and r.phase<>'lobby' then return mortplash_private.legacy_api(_request,_gateway_key); end if;
"""
assert anchor in api
api = api.replace(anchor, screen + anchor)
api = api.replace('perform mortplash_private.advance_room(code);', 'perform mortplash_private.advance_matchups(code);')
# Keep the legacy TV timer using its original implementation.
api = api.replace("    perform mortplash_private.advance_matchups(code);\n    return jsonb_build_object('status',200,'data',mortplash_private.room_state", "    perform mortplash_private.advance_room(code);\n    return jsonb_build_object('status',200,'data',mortplash_private.room_state")
api = api.replace('mortplash_private.room_state(code,host_name,player_token)', 'mortplash_private.matchup_state(code,host_name,player_token,false)')
start = api.index("  if action in ('start','next','open_vote','reveal','finish') then")
end = api.index("  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.'); end if;", start)
api = api[:start] + """  if action in ('start','next','open_vote','reveal','finish') then
    if not is_host then return mortplash_private.error_response(401,'Please log in as host first.'); end if;
    if action<>'finish' and coalesce(_request->>'expectedRound','')<>r.round::text then
      return mortplash_private.error_response(409,'The round has changed. Refresh the game and try again.');
    end if;
    if r.phase='results' and action in ('next','finish') and coalesce(r.results_started_at,now_ms)+10000>now_ms then
      return mortplash_private.error_response(409,'Round results are shown for at least 10 seconds.');
    end if;
    if action='finish' then
      update mortplash_private.rooms room set phase='finished',deadline=null where room.code=code;
    elsif action in ('start','next') then
      if (action='start' and r.phase<>'lobby') or (action='next' and r.phase<>'results') then
        return mortplash_private.error_response(409,'The round has already changed. Refreshing the game.');
      end if;
      select count(*) into n from mortplash_private.players p where p.room_code=code;
      if n<4 then return mortplash_private.error_response(400,'You need at least four players so every matchup has voters.'); end if;
      if r.round>=r.max_rounds then
        update mortplash_private.rooms room set phase='finished',deadline=null where room.code=code;
      else perform mortplash_private.begin_matchup_round(code,r.round+1); end if;
    elsif action='open_vote' then
      if r.phase<>'write' then return mortplash_private.error_response(409,'The writing round has ended.'); end if;
      perform mortplash_private.next_matchup(code);
    else
      select m.id into active_id from mortplash_private.matchups m where m.room_code=code and m.round=r.round and m.position=r.active_matchup;
      if r.phase<>'vote' or coalesce(_request->>'matchupId','') is distinct from active_id::text then
        return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');
      end if;
      perform mortplash_private.next_matchup(code);
    end if;
    return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
  end if;
""" + api[end:]
api = api.replace("    body:=btrim(coalesce(_request->>'answer',''));", """    select mp.matchup_id into own_matchup from mortplash_private.matchup_players mp where mp.room_code=code and mp.round=r.round and mp.player_id=me.id;
    if coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'matchupId','') is distinct from own_matchup::text then
      return mortplash_private.error_response(409,'That question has ended. Refresh the game and try again.');
    end if;
    body:=btrim(coalesce(_request->>'answer',''));""")
api = api.replace('insert into mortplash_private.answers(room_code,round,player_id,body) values(code,r.round,me.id,body);',
                  'insert into mortplash_private.answers(room_code,round,player_id,body,matchup_id) values(code,r.round,me.id,body,own_matchup);')
anchor = "    begin chosen:=(_request->>'answerId')::uuid;"
api = api.replace(anchor, """    select m.id into active_id from mortplash_private.matchups m where m.room_code=code and m.round=r.round and m.position=r.active_matchup;
    if coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'matchupId','') is distinct from active_id::text then
      return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');
    end if;
    if exists(select 1 from mortplash_private.matchup_players mp where mp.matchup_id=active_id and mp.player_id=me.id) then
      return mortplash_private.error_response(403,'Only players outside this matchup can vote.');
    end if;
""" + anchor)
api = api.replace('a.id=chosen and a.room_code=code and a.round=r.round;', 'a.id=chosen and a.room_code=code and a.round=r.round and a.matchup_id=active_id;')
api = api.replace('where v.room_code=code and v.round=r.round and v.voter_id=me.id)', 'where v.matchup_id=active_id and v.voter_id=me.id)')
api = api.replace('insert into mortplash_private.votes(room_code,round,voter_id,answer_id) values(code,r.round,me.id,chosen);',
                  'insert into mortplash_private.votes(room_code,round,voter_id,answer_id,matchup_id) values(code,r.round,me.id,chosen,active_id);')

prompts = json.loads((root / 'src/prompts.json').read_text(encoding='utf-8'))
norwegian = json.loads((root / 'src/prompts-nb.json').read_text(encoding='utf-8'))
assert len(prompts) == len(norwegian) == 40
assert len(set(norwegian)) == 40 and all(isinstance(p,str) and p.strip() for p in norwegian)
quoted = ',\n'.join("    '" + p.replace("'", "''") + "'" for p in prompts)
prompt_sql = """create or replace function mortplash_private.prompt_text(_id integer)
returns text language sql immutable security invoker set search_path=''
as $prompt$ select (array[\n""" + quoted + "\n]::text[])[_id+1]; $prompt$;\n"
quoted_nb = ',\n'.join("    '" + p.replace("'", "''") + "'" for p in norwegian)
prompt_sql += """create or replace function mortplash_private.prompt_text_for_language(_id integer,_language text)
returns text language sql immutable security invoker set search_path=''
as $localized$ select case when _language='nb' then (array[\n""" + quoted_nb + "\n]::text[])[_id+1] else mortplash_private.prompt_text(_id) end; $localized$;\n"
grants = """
revoke all on all functions in schema mortplash_private from public,anon,authenticated;
grant execute on all functions in schema mortplash_private to service_role;
revoke all on function public.mortplash_api(jsonb,text) from public,anon,authenticated;
grant execute on function public.mortplash_api(jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
"""
header = "-- Mortplash 1.1 backend update: matchups, TV, optional bots and Norwegian default.\n-- Generated locally. Apply only as part of an authorized backend release.\n-- Requires the existing Mortplash backend with avatar support.\nbegin;\n"
(root / 'backend/matchup-update.sql').write_text(header + prompt_sql + (root / 'backend/matchup-core.sql').read_text(encoding='utf-8') + '\n' + (root / 'backend/bots-core.sql').read_text(encoding='utf-8') + '\n' + api + grants, encoding='utf-8')
print('Prepared backend/matchup-update.sql locally; no remote actions performed.')
