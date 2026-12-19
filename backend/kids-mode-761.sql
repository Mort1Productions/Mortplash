-- Opt-in Kids mode. Additive, private server-side pools, default false for existing rooms.
begin;
alter table mortplash_private.rooms add column if not exists kids_mode boolean not null default false;
create table if not exists mortplash_private.kids_classic_prompts(
 id text primary key, pool text not null check(pool in ('general','finale','t4','t6','t13')),
 en text not null, nb text not null
);
alter table mortplash_private.kids_classic_prompts enable row level security;
revoke all on mortplash_private.kids_classic_prompts from public,anon,authenticated;
grant select on mortplash_private.kids_classic_prompts to service_role;
-- Production seed rows are distributed privately and must be applied in the
-- same transaction before enabling this release. This schema-only copy is safe
-- for public source control; the test harness supplies synthetic rows.
-- KIDS_PRIVATE_SEED_SLOT
do $seed_gate$
begin
 if (select count(*) from mortplash_private.kids_classic_prompts) < 86
 or (select count(*) from mortplash_private.quiz_questions where id like 'kids-quiz-%' and visibility='private') < 69 then
  raise exception 'Missing reviewed private Kids question seed. Do not activate a schema-only release.';
 end if;
end;$seed_gate$;

-- A conservative bilingual basic filter; not a substitute for an adult moderator.
-- Normal games never call it. Normalize common obfuscation before testing words.
create or replace function mortplash_private.kids_text_ok(_text text) returns boolean
language sql immutable security invoker set search_path='' as $fn$
 select lower(normalize(coalesce(_text,''),NFKC)) !~ '(https?://|www\.|[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,})'
 and translate(lower(normalize(coalesce(_text,''),NFKC)),'013457@','oieasta')
   !~ '(^|[^[:alnum:]])(fuck[a-z]*|f[u*]ck[a-z]*|shit[a-z]*|bitch[a-z]*|asshole[a-z]*|dickhead[a-z]*|cunt[a-z]*|porn[a-z]*|nudes?|rape[d]?|slut[a-z]*|whore[a-z]*|nigg[a-z]*|fagg[a-z]*|hore[rn]?|fitte[rn]?|kuk(en|er)?|faen|jæv[l]?a|jævel|helvete|satan|pikk(en|er)?|knull[a-z]*|selvmord|kill yourself)([^[:alnum:]]|$)'
 and regexp_replace(translate(lower(normalize(coalesce(_text,''),NFKC)),'013457@','oieasta'),'[^[:alnum:]]','','g')
    !~ '(fuck|asshole|dickhead|nigger|faggot|pornhub|kill yourself|killyourself|knull|jævla)'
$fn$;

create or replace function mortplash_private.kids_choose_theme(_code text) returns text
language sql volatile security invoker set search_path='' as $fn$
 select v from unnest(array['t4','t6','t13']) v
 left join mortplash_private.rooms r on r.code=_code
 left join mortplash_private.question_history h on h.host_user=r.host_user and h.pool='kids_theme' and h.item_key=v
 order by h.last_seen_at nulls first,random() limit 1
$fn$;

create or replace function mortplash_private.kids_classic_begin(_code text,_round integer) returns void
language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype; m record; p record; v_pool text;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if not found or not r.kids_mode or r.game_mode<>'classic' then raise exception 'Invalid Kids room';end if;
 -- Use the normal matchup allocation and scoring; no custom/adult words,
 -- specials or legacy prompt fallback can enter this room's presentation.
 update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('kind',case when _round=3 then 'finale' else 'duel' end,'bank','[]'::jsonb,'config','{}'::jsonb,'special',null,'specialRound',0,'stage',null,'setups','{}'::jsonb) where code=_code;
 perform mortplash_private.party_begin(_code,_round);
 v_pool:=case when _round=3 then 'finale' when _round=2 then r.game_theme else 'general' end;
 for m in select id from mortplash_private.party_matchups where room_code=_code and round=_round order by position loop
  select b.* into p from mortplash_private.kids_classic_prompts b
  left join mortplash_private.question_history h on h.host_user=r.host_user and h.pool='kids_classic' and h.item_key=b.id
  where b.pool=v_pool and not exists(select 1 from mortplash_private.party_matchups used where used.room_code=_code and used.context->>'kidsPrompt'=b.id)
  order by h.last_seen_at nulls first,random() limit 1;
  if not found then raise exception 'Kids question pool incomplete';end if;
  update mortplash_private.party_matchups set custom_prompt=case when r.question_language='nb' then p.nb else p.en end,context=jsonb_build_object('kind',case when _round=3 then 'finale' else 'duel' end,'kidsPrompt',p.id) where id=m.id;
  perform mortplash_private.rotation_seen(r.host_user,'kids_classic',p.id);
 end loop;
 if _round=2 then perform mortplash_private.rotation_seen(r.host_user,'kids_theme',v_pool);end if;
 update mortplash_private.rooms set deadline=deadline+15000 where code=_code;
end;$fn$;

create or replace function mortplash_private.kids_quiz_start(_code text) returns void
language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype;mods jsonb;specials jsonb:='{}';theme text;cat text;idx integer:=0;i integer;q record;closest_id text;closest_ord integer;gamble_id text;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if not found or not r.kids_mode or r.game_mode<>'quiz' then raise exception 'Invalid Kids room';end if;
 mods:=mortplash_private.quiz_mods(r.remix_data->'quizMods');
 perform pg_advisory_xact_lock(hashtextextended(r.host_user,761));
 theme:=mortplash_private.kids_choose_theme(_code);
 delete from mortplash_private.quiz_schedule where room_code=_code;
 foreach cat in array array['kids-general','kids-'||theme,'kids-truth'] loop
  i:=0;
  for q in select b.id,jsonb_array_length(b.en->'options') n from mortplash_private.quiz_questions b
   left join mortplash_private.question_history h on h.host_user=r.host_user and h.pool='kids_quiz' and h.item_key=b.id
   where b.category=cat and b.id like 'kids-quiz-%' and b.visibility='private'
   and (cat<>'kids-truth' or not mods?'gamble' or b.id not in ('kids-quiz-truth-17','kids-quiz-truth-18','kids-quiz-truth-19','kids-quiz-truth-20'))
   order by h.last_seen_at nulls first,random() limit 5 loop
   idx:=idx+1;i:=i+1;
   insert into mortplash_private.quiz_schedule values(_code,idx,q.id,case when cat='kids-truth' then array[0,1] else array(select v from generate_series(0,q.n-1) v order by random()) end);
  end loop;
  if i<>5 then raise exception 'Kids quiz pool incomplete';end if;
 end loop;
 if mods?'mystery' then specials:=specials||jsonb_build_object((7+floor(random()*2)::integer)::text,'mystery');end if;
 if mods?'closest' then
  closest_ord:=9+floor(random()*2)::integer;
  select b.id into closest_id from mortplash_private.quiz_questions b left join mortplash_private.question_history h on h.host_user=r.host_user and h.pool='kids_quiz' and h.item_key=b.id
  where b.category='kids-closest' and b.id like 'kids-quiz-%' and b.visibility='private' order by h.last_seen_at nulls first,random() limit 1;
  if closest_id is null then raise exception 'Kids closest pool incomplete';end if;
  update mortplash_private.quiz_schedule set question_id=closest_id,option_order=array[0] where room_code=_code and ordinal=closest_ord;
  specials:=specials||jsonb_build_object(closest_ord::text,'closest');
 end if;
 if mods?'underdog' then specials:=specials||jsonb_build_object((12+floor(random()*2)::integer)::text,'underdog');end if;
 if mods?'gamble' then
  select b.id into gamble_id from mortplash_private.quiz_questions b left join mortplash_private.question_history h on h.host_user=r.host_user and h.pool='kids_quiz' and h.item_key=b.id
  where b.category='kids-truth' and b.id in ('kids-quiz-truth-17','kids-quiz-truth-18','kids-quiz-truth-19','kids-quiz-truth-20') and b.visibility='private'
  order by h.last_seen_at nulls first,random() limit 1;
  if gamble_id is null then raise exception 'Kids challenge pool incomplete';end if;
  update mortplash_private.quiz_schedule set question_id=gamble_id,option_order=array[0,1] where room_code=_code and ordinal=15;
  specials:=specials||jsonb_build_object('15','gamble');
 end if;
 update mortplash_private.rooms set round=1,active_matchup=1,game_theme='none',max_rounds=3,phase='theme_roll',deadline=now_ms+5000,result_kind=null,
 remix_data=jsonb_build_object('quizTheme',theme,'quizMods',mods,'specials',specials,'wagers','{}'::jsonb,'gambleCategory',jsonb_build_object('en','Nature & space','nb','Natur og verdensrom')) where code=_code;
end;$fn$;

revoke all on function mortplash_private.kids_text_ok(text),mortplash_private.kids_choose_theme(text),mortplash_private.kids_classic_begin(text,integer),mortplash_private.kids_quiz_start(text) from public,anon,authenticated;
grant execute on function mortplash_private.kids_text_ok(text),mortplash_private.kids_choose_theme(text),mortplash_private.kids_classic_begin(text,integer),mortplash_private.kids_quiz_start(text) to service_role;

-- Guard every splice against drift; abort the entire transaction if the live
-- definition is not the version we tested. No wholesale function replacement.
create or replace function mortplash_private.kids_patch_761(fn text,needle text,replacement text) returns void
language plpgsql security invoker set search_path='' as $fn$
declare d text;
begin
 d:=pg_get_functiondef(fn::regprocedure);
 if strpos(d,replacement)>0 then return;end if;
 if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception 'Kids migration anchor mismatch: %',fn;end if;
 execute replace(d,needle,replacement);
end;$fn$;
revoke all on function mortplash_private.kids_patch_761(text,text,text) from public,anon,authenticated,service_role;

-- Advertise backend readiness. Validate mode, reject old routes and private themes.
select mortplash_private.kids_patch_761('mortplash_private.studio_api(jsonb,text)',
 $a$ -- mort1-private-host-guard$a$,
 $b$ -- kids-mode-761
 if action='create' and _request?'kidsMode' and jsonb_typeof(_request->'kidsMode') is distinct from 'boolean' then return mortplash_private.error_response(400,'Invalid Kids mode.');end if;
 if action='create' and _request->'kidsMode'='true'::jsonb and (coalesce(_request->>'flowVersion','')<>'4' or coalesce(_request->>'theme','none')<>'none') then return mortplash_private.error_response(400,'Kids mode requires the current client and automatic themes.');end if;
 if exists(select 1 from mortplash_private.rooms rm where rm.code=code and rm.kids_mode) then
  if coalesce(_request->>'flowVersion','')<>'4' then return mortplash_private.error_response(409,'Update Mortplash to join this Kids room.');end if;
  if action='set_theme' then return mortplash_private.error_response(409,'Kids themes are chosen automatically.');end if;
 end if;
 -- mort1-private-host-guard$b$);
select mortplash_private.kids_patch_761('mortplash_private.studio_api(jsonb,text)',
 $a$'studio',1,'wordBank'$a$,$b$'studio',1,'kidsMode',1,'wordBank'$b$);
select mortplash_private.kids_patch_761('mortplash_private.remix_api(jsonb,text)',
 $a$question_flow=true,party_flow=true,remix_flow=true,game_mode=case when _request->>'gameMode'='quiz'$a$,
 $b$question_flow=true,party_flow=true,remix_flow=true,kids_mode=coalesce(_request->'kidsMode'='true'::jsonb,false),game_mode=case when _request->>'gameMode'='quiz'$b$);
select mortplash_private.kids_patch_761('mortplash_private.remix_api(jsonb,text)',
 $a$ if action='join' then$a$,
 $b$ if action='join' then
  if r.kids_mode and me.id is null and not mortplash_private.kids_text_ok(_request->>'nickname') then return mortplash_private.error_response(400,'Choose a friendly nickname.');end if;$b$);
select mortplash_private.kids_patch_761('mortplash_private.remix_api(jsonb,text)',
 $a$ -- quiz-mode-routing$a$,
 $b$ if action='set_kids' then
  if not is_host then return mortplash_private.error_response(403,'Only the host can change Kids mode.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'Kids mode can only change in the lobby.');end if;
  if jsonb_typeof(_request->'enabled') is distinct from 'boolean' then return mortplash_private.error_response(400,'Invalid Kids mode.');end if;
  if _request->'enabled'='true'::jsonb and exists(select 1 from mortplash_private.players p where p.room_code=code and not mortplash_private.kids_text_ok(p.nickname)) then return mortplash_private.error_response(409,'Create a new Kids room: a current nickname is not suitable.');end if;
  update mortplash_private.rooms set kids_mode=(_request->'enabled'='true'::jsonb),game_theme=case when _request->'enabled'='true'::jsonb then 'none' else game_theme end where rooms.code=code;
  perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 -- quiz-mode-routing$b$);
select mortplash_private.kids_patch_761('mortplash_private.remix_api(jsonb,text)',
 $a$  select secret into w from mortplash_private.party_writers where matchup_id=own_mid and player_id=me.id;$a$,
 $b$  if r.kids_mode and exists(select 1 from jsonb_array_elements_text(_request->'lines') x where not mortplash_private.kids_text_ok(x)) then return mortplash_private.error_response(400,'Keep it friendly. Try a different answer.');end if;
  select secret into w from mortplash_private.party_writers where matchup_id=own_mid and player_id=me.id;$b$);

-- Kids mode remains in its own pool throughout the game, including theme spin.
select mortplash_private.kids_patch_761('mortplash_private.classic_next_round_760(text,integer)',
 $a$   chosen:=r.remix_data->>'reservedTheme';$a$,
 $b$   chosen:=case when r.kids_mode then mortplash_private.kids_choose_theme(_code) else r.remix_data->>'reservedTheme' end;$b$);
select mortplash_private.kids_patch_761('mortplash_private.remix_begin(text,integer)',
 $a$ perform mortplash_private.seed_word_catalog($a$,
 $b$ if exists(select 1 from mortplash_private.rooms where code=_code and kids_mode) then perform mortplash_private.kids_classic_begin(_code,_round);return;end if;
 perform mortplash_private.seed_word_catalog($b$);
select mortplash_private.kids_patch_761('mortplash_private.quiz_start(text)',
 $a$ select host_user,game_theme,mortplash_private.quiz_mods($a$,
 $b$ if exists(select 1 from mortplash_private.rooms where code=_code and kids_mode) then perform mortplash_private.kids_quiz_start(_code);return;end if;
 select host_user,game_theme,mortplash_private.quiz_mods($b$);
select mortplash_private.kids_patch_761('mortplash_private.remix_bot(text)',
 $a$ select * into r from mortplash_private.rooms where code=_code;$a$,
 $b$ select * into r from mortplash_private.rooms where code=_code;
 if r.kids_mode then
  return (case when r.question_language='nb' then array['En pingvin med hatt','En banan på ferie','En dansende potet','En dinosaur på sparkesykkel','En frosk med solbriller','En ost som kan fly','En robot med hikke','En lat katt','En sjiraff med paraply','En sokk på romferd'] else array['A penguin in a hat','A banana on holiday','A dancing potato','A dinosaur on a scooter','A frog in sunglasses','A flying cheese','A robot with hiccups','A lazy cat','A giraffe with an umbrella','A sock in space'] end)[1+floor(random()*10)::integer];
 end if;$b$);
-- Keep the child's mini rotation separate from the host's normal history.
select mortplash_private.kids_patch_761('mortplash_private.remix_mini_begin(text)',
 $a$ -- Persistent host rotation:$a$,
 $b$ if r.kids_mode then
  kind:=case when r.remix_data->>'mini'='cat' then 'milk' else 'cat' end;
  insert into mortplash_private.remix_mini_scores(room_code,player_id) select _code,id from mortplash_private.players where room_code=_code on conflict do nothing;
  update mortplash_private.rooms set phase='mini',active_matchup=null,result_kind=null,results_started_at=null,deadline=now_ms+50000,remix_data=(remix_data-'miniBotPlans')||jsonb_build_object('mini',kind,'miniStart',now_ms+5000,'miniSeed',floor(random()*10000)::integer,'miniWinner',null) where code=_code;
  perform mortplash_private.prepare_mini_bots(_code);return;
 end if;
 -- Persistent host rotation:$b$);

-- More reading time, preserving score calculation and bot wake times.
do $patch$
declare fn text;
begin
 foreach fn in array array['mortplash_private.quiz_action(jsonb,text,text,boolean)','mortplash_private.quiz_state(text,text,text,boolean)','mortplash_private.quiz_advance(text)'] loop
  perform mortplash_private.kids_patch_761(fn,'duration:=case when r.round=3 then 10000 else 20000 end;', 'duration:=case when r.kids_mode then case when r.round=3 then 20000 else 30000 end when r.round=3 then 10000 else 20000 end;');
 end loop;
 foreach fn in array array['mortplash_private.remix_tick(text)','mortplash_private.next_bot_at(text)'] loop
  perform mortplash_private.kids_patch_761(fn,'r.deadline-case when m.final then 120000 else 90000 end','r.deadline-case when r.kids_mode then case when m.final then 135000 else 105000 end when m.final then 120000 else 90000 end');
 end loop;
end;$patch$;

select mortplash_private.kids_patch_761('mortplash_private.quiz_rotation_mark()',
 $a$   perform mortplash_private.rotation_seen(new.host_user,'quiz',q.key);$a$,
 $b$   if new.kids_mode then
    perform mortplash_private.rotation_seen(new.host_user,'kids_quiz',(select question_id from mortplash_private.quiz_schedule where room_code=new.code and ordinal=new.active_matchup));
    if new.active_matchup=6 then perform mortplash_private.rotation_seen(new.host_user,'kids_theme',new.game_theme);end if;
    return new;
   end if;
   perform mortplash_private.rotation_seen(new.host_user,'quiz',q.key);$b$);

-- Do not mix children's easier scores or nicknames into public standard records.
select mortplash_private.kids_patch_761('mortplash_private.record_game_highscores()',
 $a$ if not coalesce((new.remix_data->>'aborted')::boolean,false)$a$,$b$ if not new.kids_mode and not coalesce((new.remix_data->>'aborted')::boolean,false)$b$);
select mortplash_private.kids_patch_761('mortplash_private.quiz_advance(text)',
 $a$where p.room_code=_code and not p.is_bot and p.highscore_profile is not null and tot.score>0$a$,
 $b$where not r.kids_mode and p.room_code=_code and not p.is_bot and p.highscore_profile is not null and tot.score>0$b$);
select mortplash_private.kids_patch_761('mortplash_private.quiz_state(text,text,text,boolean)',
 $a$'gameMode','quiz','quizMods'$a$,$b$'gameMode','quiz','kidsMode',r.kids_mode,'quizMods'$b$);
select mortplash_private.kids_patch_761('mortplash_private.quiz_state(text,text,text,boolean)',
 $a$ if r.phase='finished' then data:=data||jsonb_build_object('highscores'$a$,
 $b$ if r.phase='finished' and not r.kids_mode then data:=data||jsonb_build_object('highscores'$b$);
select mortplash_private.kids_patch_761('mortplash_private.remix_state(text,text,text,boolean)',
 $a$'theme',r.game_theme,'classicThemeRound'$a$,$b$'theme',r.game_theme,'kidsMode',r.kids_mode,'classicThemeRound'$b$);
select mortplash_private.kids_patch_761('mortplash_private.remix_state(text,text,text,boolean)',
 $a$ if r.phase='finished' then s:=s||jsonb_build_object('highscores',mortplash_private.top_highscores());end if;$a$,
 $b$ if r.kids_mode then
  s:=jsonb_set(s,'{room,writeSeconds}',to_jsonb(case when r.round=r.max_rounds then 135 else 105 end));
  s:=s-'highscores';
 elsif r.phase='finished' then s:=s||jsonb_build_object('highscores',mortplash_private.top_highscores());end if;$b$);
drop function mortplash_private.kids_patch_761(text,text,text);
commit;
