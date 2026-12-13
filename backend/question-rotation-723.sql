-- Per-host question memory. Private, bounded by distinct questions actually shown.
create table if not exists mortplash_private.question_history(
 host_user text not null, pool text not null, item_key text not null, last_seen_at timestamptz not null default clock_timestamp(),
 primary key(host_user,pool,item_key)
);
alter table mortplash_private.question_history enable row level security;
revoke all on mortplash_private.question_history from public,anon,authenticated;
grant select,insert,update on mortplash_private.question_history to service_role;
create or replace function mortplash_private.rotation_key(_text text) returns text
 language sql immutable set search_path='' as $$
 select md5(regexp_replace(lower(btrim(coalesce(_text,''))),'[^[:alnum:]]','','g'));
$$;
create or replace function mortplash_private.rotation_seen(_host text,_pool text,_key text) returns void
 language sql set search_path='' as $$
 insert into mortplash_private.question_history(host_user,pool,item_key) values(_host,_pool,_key)
 on conflict(host_user,pool,item_key) do update set last_seen_at=clock_timestamp();
$$;
create or replace function mortplash_private.quiz_rotation_mark() returns trigger
 language plpgsql set search_path='' as $$
 declare q record;
 begin
 if new.game_mode='quiz' and new.phase='write' and (old.phase is distinct from new.phase or old.active_matchup is distinct from new.active_matchup) then
  select b.category,mortplash_private.rotation_key(b.en->>'question') as key into q
   from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id
   where s.room_code=new.code and s.ordinal=new.active_matchup;
  if found then
   perform mortplash_private.rotation_seen(new.host_user,'quiz',q.key);
   if new.active_matchup=6 then perform mortplash_private.rotation_seen(new.host_user,'quiz_theme',q.category);end if;
  end if;
 end if;
 return new;
 end;$$;
drop trigger if exists mortplash_quiz_rotation_mark on mortplash_private.rooms;
create trigger mortplash_quiz_rotation_mark after update on mortplash_private.rooms
 for each row when (new.game_mode='quiz' and new.phase='write' and (old.phase is distinct from new.phase or old.active_matchup is distinct from new.active_matchup))
 execute function mortplash_private.quiz_rotation_mark();

create or replace function mortplash_private.rotating_theme_prompt(_mid uuid,_theme text,_lang text) returns text
 language plpgsql set search_path='' as $$
 declare host_name text;room_id text;chosen record;
 begin
 select r.host_user,r.code into host_name,room_id from mortplash_private.party_matchups m join mortplash_private.rooms r on r.code=m.room_code where m.id=_mid;
 select p.ord,p.key,p.prompt into chosen
 from (select e.ord,mortplash_private.rotation_key(e.value) as key,t.prompts->(case when _lang='en' then 'en' else 'nb' end)->>(e.ord::integer-1) as prompt
 from mortplash_private.themes t cross join lateral jsonb_array_elements_text(t.prompts->'en') with ordinality e(value,ord) where t.id=_theme) p
 left join mortplash_private.question_history h on h.host_user=host_name and h.pool='classic_theme:'||_theme and h.item_key=p.key
 where p.prompt is not null
 order by exists(select 1 from mortplash_private.party_matchups m where m.room_code=room_id and m.context->>'rotationTheme'=_theme and m.context->>'rotationKey'=p.key),
 h.last_seen_at nulls first,random() limit 1;
 if not found then return null;end if;
 update mortplash_private.party_matchups set context=coalesce(context,'{}'::jsonb)||jsonb_build_object('rotationTheme',_theme,'rotationKey',chosen.key) where id=_mid;
 return chosen.prompt;
 end;$$;

create or replace function mortplash_private.rotation_word_prompt(_word text,_category text,_lang text) returns text
 language sql immutable set search_path='' as $$
 select case when _category='question' then _word when _lang='nb' then
 case _category when 'noun' then 'Den verste reklamen for «'||_word||'»' when 'verb' then 'Det verste tidspunktet å '||_word||' på' else 'Den verste situasjonen å høre «'||_word||'» i:' end
 else case _category when 'noun' then 'The worst advertisement for “'||_word||'”' when 'verb' then 'The worst time to '||_word else 'The worst situation to hear “'||_word||'”:' end end;
 $$;

create or replace function mortplash_private.mark_classic_questions(_code text,_round integer,_reverse boolean default false) returns void
 language plpgsql set search_path='' as $$
 declare r mortplash_private.rooms%rowtype;m record;kind text;pool_name text;key_name text;
 begin
 select * into r from mortplash_private.rooms where code=_code;
 if not found or r.game_mode<>'classic' then return;end if;
 if not _reverse and r.phase<>'write' then return;end if;
 if _round=1 and not _reverse and r.game_theme<>'none' then perform mortplash_private.rotation_seen(r.host_user,'classic_theme_selection',r.game_theme);end if;
 for m in select * from mortplash_private.party_matchups where room_code=_code and round=_round loop
  kind:=coalesce(m.context->>'kind','duel');
  if kind in ('partners','comeback','rewrite') or (kind='reverse')<>_reverse then continue;end if;
  if m.context?'rotationTheme' then pool_name:='classic_theme:'||(m.context->>'rotationTheme');key_name:=m.context->>'rotationKey';
  elsif m.custom_prompt is null or m.custom_prompt=mortplash_private.party_prompt(m.prompt_id,r.question_language,m.final) then
   pool_name:=case when m.final then 'classic_final' else 'classic' end;key_name:=m.prompt_id::text;
  else pool_name:='classic_custom';key_name:=mortplash_private.rotation_key(m.custom_prompt);
  end if;
  perform mortplash_private.rotation_seen(r.host_user,pool_name,key_name);
 end loop;
 end;$$;

CREATE OR REPLACE FUNCTION mortplash_private.quiz_start(_code text)
returns void language plpgsql set search_path='' as $function$
declare host_name text;requested_theme text;theme text;cat text;i integer;idx integer:=0;q record;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 select host_user,game_theme into host_name,requested_theme from mortplash_private.rooms where code=_code;
 perform pg_advisory_xact_lock(hashtextextended(host_name,731));
 select eligible.category into theme from (select category from mortplash_private.quiz_questions where category~'^t([0-9]|1[0-8]|20)$' group by category having count(distinct mortplash_private.rotation_key(en->>'question'))>=5) eligible
 left join mortplash_private.question_history h on h.host_user=host_name and h.pool='quiz_theme' and h.item_key=eligible.category
 order by (eligible.category=requested_theme) desc,
 exists(select 1 from mortplash_private.rooms r where r.host_user=host_name and r.code<>_code and r.game_mode='quiz' and r.phase not in ('lobby','finished') and r.remix_data->>'quizTheme'=eligible.category),
 h.last_seen_at nulls first,random() limit 1;
 if theme is null then raise exception 'Quiz content is missing';end if;
 delete from mortplash_private.quiz_schedule where room_code=_code;
 foreach cat in array array['general',theme,'truth'] loop
  i:=0;
  for q in
   select candidate.id,candidate.n from (
    select distinct on (mortplash_private.rotation_key(b.en->>'question')) b.id,jsonb_array_length(b.en->'options') as n,mortplash_private.rotation_key(b.en->>'question') as key
    from mortplash_private.quiz_questions b where b.category=cat
    order by mortplash_private.rotation_key(b.en->>'question'),random()
   ) candidate left join mortplash_private.question_history h on h.host_user=host_name and h.pool='quiz' and h.item_key=candidate.key
   order by exists(select 1 from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions b on b.id=s.question_id join mortplash_private.rooms r on r.code=s.room_code
    where r.host_user=host_name and (r.code=_code or (r.game_mode='quiz' and r.phase not in ('lobby','finished'))) and mortplash_private.rotation_key(b.en->>'question')=candidate.key),
    h.last_seen_at nulls first,random() limit 5 loop
   i:=i+1;idx:=idx+1;
   insert into mortplash_private.quiz_schedule values(_code,idx,q.id,case when cat='truth' then array[0,1] else array(select v from generate_series(0,q.n-1) v order by random()) end);
  end loop;
  if i<>5 then raise exception 'Not enough quiz questions';end if;
 end loop;
 update mortplash_private.rooms set round=1,active_matchup=1,game_theme='none',max_rounds=3,phase='theme_roll',deadline=now_ms+5000,result_kind=null,remix_data=jsonb_build_object('quizTheme',theme) where code=_code;
end;$function$;

CREATE OR REPLACE FUNCTION mortplash_private.party_begin(_code text, _round integer)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r mortplash_private.rooms%rowtype;ids uuid[];n integer;i integer;j integer;mid uuid;pid integer;is_final boolean;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 perform pg_advisory_xact_lock(hashtextextended(r.host_user,731));
 select array_agg(id order by random()) into ids from mortplash_private.players where room_code=_code;
 n:=array_length(ids,1);is_final:=_round=r.max_rounds;
 for i in 1..case when is_final then n/2 else n end loop
  select s into pid from generate_series(0,case when is_final then 19 else 79 end) s where not exists(select 1 from mortplash_private.party_matchups m where m.room_code=_code and m.final=is_final and m.prompt_id=s)
 order by (select h.last_seen_at from mortplash_private.question_history h where h.host_user=r.host_user and h.pool=case when is_final then 'classic_final' else 'classic' end and h.item_key=s::text) nulls first,random() limit 1;
  insert into mortplash_private.party_matchups(room_code,round,position,prompt_id,final) values(_code,_round,i,pid,is_final) returning id into mid;
  j:=case when is_final then i*2-1 else i end;
  insert into mortplash_private.party_writers values(mid,_code,_round,ids[j]),(mid,_code,_round,ids[case when is_final then j+1 else j%n+1 end]);
 end loop;
 update mortplash_private.rooms set phase='write',round=_round,active_matchup=null,result_kind=null,results_started_at=null,deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+case when is_final then 120000 else 90000 end where code=_code;
 if not r.remix_flow then perform mortplash_private.mark_classic_questions(_code,_round);end if;
end;$function$;

CREATE OR REPLACE FUNCTION mortplash_private.remix_begin(_code text, _round integer)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare r mortplash_private.rooms%rowtype;ids uuid[];n integer;i integer;mid uuid;k text;word text;prompt text;bank jsonb;cfg jsonb;special text;trailer uuid;
begin
 perform mortplash_private.seed_word_catalog((select host_user from mortplash_private.rooms where code=_code)); select * into r from mortplash_private.rooms where code=_code for update;
 insert into mortplash_private.remix_settings(owner) values(r.host_user) on conflict do nothing;
 select config into cfg from mortplash_private.remix_settings where owner=r.host_user;
 select coalesce(jsonb_agg(jsonb_build_object('content',content,'category',category,'language',language)),'[]') into bank from mortplash_private.remix_words where owner=r.host_user and status='accepted';
 if _round=1 then
  if random()<.333333 then select value into special from jsonb_array_elements_text(coalesce(cfg->'specials','[]')) where value is distinct from (select last_special from mortplash_private.remix_settings where owner=r.host_user) order by random() limit 1;end if;
  update mortplash_private.rooms set remix_data=jsonb_build_object('special',special,'specialRound',2+floor(random()*greatest(1,r.max_rounds-2))::integer) where code=_code;
 end if;
 select * into r from mortplash_private.rooms where code=_code;
 k:=case when _round=r.max_rounds then 'finale' when _round=(r.remix_data->>'specialRound')::integer then coalesce(r.remix_data->>'special','duel') else 'duel' end;
 update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('kind',k,'bank',bank,'config',cfg,'stage',null,'setups','{}'::jsonb) where code=_code;
 if k not in ('duel','finale') then update mortplash_private.remix_settings set last_special=k where owner=r.host_user;end if;
 perform mortplash_private.party_begin(_code,_round);
 select array_agg(id order by random()) into ids from mortplash_private.players where room_code=_code;n:=cardinality(ids);
 if k in ('all','reverse','comeback') then
  delete from mortplash_private.party_matchups where room_code=_code and round=_round and position>1;
  select id into mid from mortplash_private.party_matchups where room_code=_code and round=_round;
  delete from mortplash_private.party_writers where matchup_id=mid;
  insert into mortplash_private.party_writers(matchup_id,room_code,round,player_id) select mid,_code,_round,unnest(ids);
  if k='comeback' then
   select p.id into trailer from mortplash_private.players p where p.room_code=_code order by mortplash_private.remix_score(_code,p.id),p.slot limit 1;
   delete from mortplash_private.party_writers where matchup_id=mid and player_id=trailer;
   update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('trailer',trailer) where code=_code;
  end if;
 end if;
 for mid in select id from mortplash_private.party_matchups where room_code=_code and round=_round loop
  update mortplash_private.party_matchups set context=jsonb_build_object('kind',k,'curator',case when k='comeback' then trailer else null end) where id=mid;
  prompt:=mortplash_private.remix_prompt(mid);
  if k='smuggle' then
   update mortplash_private.party_writers set secret=coalesce((select x->>'content' from jsonb_array_elements(bank) x where x->>'language'=r.question_language and x->>'category'<>'question' and x->>'content'~'^[[:alpha:]][[:alnum:]]{0,23}$' order by random() limit 1),(array['renzo','sploshy','humlepung','Chubba'])[1+floor(random()*4)::integer]) where matchup_id=mid;
  elsif k='rewrite' then
   select a.lines->>0 into word from mortplash_private.party_answers a where a.room_code=_code and a.round<_round order by random() limit 1;
   prompt:=case when r.question_language='nb' then 'Skriv om dette som ' else 'Rewrite this as ' end||(case when r.question_language='nb' then (array['en kjærlighetserklæring','et svar i et jobbintervju','en dramatisk filmtrailer'])[1+floor(random()*3)::integer] else (array['a love confession','a job interview answer','a dramatic movie trailer'])[1+floor(random()*3)::integer] end)||': «'||coalesce(word,'sploshy')||'»';
  elsif k='reverse' then prompt:=null;
  elsif k='partners' then
   -- One anonymous partner writes each setup; the answer author writes its punchline.
   update mortplash_private.party_writers w set partner=ids[1+array_position(ids,w.player_id)%n] where w.matchup_id=mid;
   prompt:=case when r.question_language='nb' then 'Skriv starten på en vits. Avslutt med …' else 'Write the setup of a joke. End with …' end;
  elsif k in ('duel','all') and coalesce((cfg->>'questions')::boolean,true) and random()<(case when cfg->>'frequency'='often' then .8 else .3 end) then
   select x->>'content',x->>'category' into word,special from jsonb_array_elements(bank) x where x->>'language'=r.question_language
   order by exists(select 1 from mortplash_private.party_matchups pm where pm.room_code=_code and pm.custom_prompt=mortplash_private.rotation_word_prompt(x->>'content',x->>'category',r.question_language)),
   (select h.last_seen_at from mortplash_private.question_history h where h.host_user=r.host_user and h.pool='classic_custom' and h.item_key=mortplash_private.rotation_key(mortplash_private.rotation_word_prompt(x->>'content',x->>'category',r.question_language))) nulls first,random() limit 1;
   if word is not null then prompt:=case when special='question' then word when r.question_language='nb' then case special when 'noun' then 'Den verste reklamen for «'||word||'»' when 'verb' then 'Det verste tidspunktet å '||word||' på' else 'Den verste situasjonen å høre «'||word||'» i:' end else case special when 'noun' then 'The worst advertisement for “'||word||'”' when 'verb' then 'The worst time to '||word else 'The worst situation to hear “'||word||'”:' end end;end if;
  end if;
  if r.game_theme<>'none' and k in ('duel','all','finale','smuggle') then prompt:=coalesce(mortplash_private.rotating_theme_prompt(mid,r.game_theme,r.question_language),prompt);end if;
  update mortplash_private.party_matchups set custom_prompt=prompt where id=mid;
 end loop;
 if k in ('partners','comeback') then update mortplash_private.rooms set phase='setup',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+15000 where code=_code;end if;
 perform mortplash_private.mark_classic_questions(_code,_round);
end;$function$;

CREATE OR REPLACE FUNCTION mortplash_private.remix_open(_code text, _position integer)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 update mortplash_private.party_matchups m set custom_prompt=mortplash_private.party_prompt(m.prompt_id,r.question_language,false) from mortplash_private.rooms r where r.code=_code and m.room_code=r.code and m.round=r.round and m.context->>'kind'='reverse';
 perform mortplash_private.party_open(_code,_position);
 if _position=1 and exists(select 1 from mortplash_private.rooms where code=_code and remix_data->>'kind'='reverse') then
 perform mortplash_private.mark_classic_questions(_code,(select round from mortplash_private.rooms where code=_code),true);end if;
end;$function$;

CREATE OR REPLACE FUNCTION mortplash_private.begin_matchup_round(_code text, _round integer)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  ids uuid[]; candidate uuid[]; best uuid[];
  group_size integer; group_start integer; group_end integer;
  n integer; pos integer; i integer; attempt integer; overlap integer; best_overlap integer:=1000;
  m_id uuid; prompt integer;
begin
  -- Caller holds the room row lock for the entire action.
  perform pg_advisory_xact_lock(hashtextextended((select host_user from mortplash_private.rooms where code=_code),731));
  select count(*) into n from mortplash_private.players where room_code=_code;
  if n<4 then raise exception 'Matchups require at least four players'; end if;
  for attempt in 1..48 loop
    select array_agg(p.id order by random()) into candidate from mortplash_private.players p where p.room_code=_code;
    overlap:=0; group_start:=1;
    while group_start<=n loop
      group_size:=case when group_start=1 and n%2=1 then 3 else 2 end;
      group_end:=group_start+group_size-1;
      select overlap+count(*)::integer into overlap
      from mortplash_private.matchup_players a
      join mortplash_private.matchup_players b on b.matchup_id=a.matchup_id and a.player_id<b.player_id
      where a.room_code=_code and a.round=_round-1
        and a.player_id=any(candidate[group_start:group_end])
        and b.player_id=any(candidate[group_start:group_end]);
      group_start:=group_end+1;
    end loop;
    if overlap<best_overlap then best:=candidate; best_overlap:=overlap; end if;
    exit when best_overlap=0;
  end loop;
  ids:=best; group_start:=1; pos:=0;
  while group_start<=n loop
    pos:=pos+1;
    group_size:=case when group_start=1 and n%2=1 then 3 else 2 end;
    group_end:=group_start+group_size-1;
    select s into prompt from generate_series(0,39) s
    where not exists(select 1 from mortplash_private.matchups m where m.room_code=_code and m.prompt_id=s)
    order by (select h.last_seen_at from mortplash_private.question_history h where h.host_user=(select host_user from mortplash_private.rooms where code=_code) and h.pool='classic' and h.item_key=s::text) nulls first,random() limit 1;
    insert into mortplash_private.matchups(room_code,round,position,prompt_id)
      values(_code,_round,pos,prompt) returning id into m_id;
    for i in group_start..group_end loop
      insert into mortplash_private.matchup_players(matchup_id,room_code,round,player_id)
        values(m_id,_code,_round,ids[i]);
    end loop;
    group_start:=group_end+1;
  end loop;
  update mortplash_private.rooms set matchup_mode=true,phase='write',round=_round,active_matchup=null,results_started_at=null,
    deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+90000 where code=_code;
  insert into mortplash_private.question_history(host_user,pool,item_key)
  select r.host_user,'classic',m.prompt_id::text from mortplash_private.matchups m join mortplash_private.rooms r on r.code=m.room_code where m.room_code=_code and m.round=_round
  on conflict(host_user,pool,item_key) do update set last_seen_at=clock_timestamp();
end;
$function$;

revoke all on function mortplash_private.rotation_key(text),mortplash_private.rotation_seen(text,text,text),mortplash_private.quiz_rotation_mark(),mortplash_private.rotating_theme_prompt(uuid,text,text),mortplash_private.rotation_word_prompt(text,text,text),mortplash_private.mark_classic_questions(text,integer,boolean) from public,anon,authenticated;
grant execute on function mortplash_private.rotation_key(text),mortplash_private.rotation_seen(text,text,text),mortplash_private.quiz_rotation_mark(),mortplash_private.rotating_theme_prompt(uuid,text,text),mortplash_private.rotation_word_prompt(text,text,text),mortplash_private.mark_classic_questions(text,integer,boolean) to service_role;

CREATE OR REPLACE FUNCTION mortplash_private.draw_theme(_owner text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare cfg jsonb;played jsonb;chosen text;last_theme text;recent jsonb;
begin
 insert into mortplash_private.remix_settings(owner) values(_owner) on conflict do nothing;
 select config into cfg from mortplash_private.remix_settings where owner=_owner for update;
 played:=coalesce(cfg->'playedThemes','[]');last_theme:=cfg->>'lastTheme';recent:=coalesce(cfg->'recentThemes','[]');
 select t.id into chosen from mortplash_private.themes t
 left join mortplash_private.question_history h on h.host_user=_owner and h.pool='classic_theme_selection' and h.item_key=t.id
 order by exists(select 1 from mortplash_private.rooms r where r.host_user=_owner and r.game_mode='classic' and r.phase not in ('lobby','finished') and r.game_theme=t.id),
 h.last_seen_at nulls first,
 case when h.last_seen_at is null then case when not played?t.id and not recent?t.id then 0 when t.id is distinct from last_theme and not recent?t.id then 1 else 2 end else 0 end,
 random() limit 1;
 if chosen is null then raise exception 'Theme content is missing';end if;
 if played?chosen then played:='[]';end if;
 update mortplash_private.remix_settings set config=config||jsonb_build_object('playedThemes',played||to_jsonb(chosen),'lastTheme',chosen,'recentThemes',(select jsonb_agg(value order by ord) from jsonb_array_elements(recent||to_jsonb(chosen)) with ordinality as x(value,ord) where ord>greatest(0,jsonb_array_length(recent)+1-10))) where owner=_owner;
 return chosen;
end;$function$;

CREATE OR REPLACE FUNCTION mortplash_private.remix_api(_request jsonb, _gateway_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare
 action text:=_request->>'action';code text:=upper(coalesce(_request->>'code',''));
 host_name text:=nullif(_request->>'host','');token text:=coalesce(_request->>'playerToken','');
 r mortplash_private.rooms%rowtype;me mortplash_private.players%rowtype;
 is_host boolean;screen_ok boolean;vip uuid;mid uuid;own_mid uuid;answer_id uuid;
 response jsonb;cfg jsonb;body text;k text;w text;rowid uuid;ids jsonb;sc mortplash_private.remix_mini_scores%rowtype;elapsed bigint;pos numeric;target numeric;quality numeric;award integer;lim integer;n integer;requested integer;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 if _gateway_key is null or length(_gateway_key)<>64 or not exists(select 1 from mortplash_private.settings where key='gateway_sha256' and value=encode(extensions.digest(_gateway_key,'sha256'),'hex')) then return mortplash_private.error_response(401,'Unauthorized request.');end if;
 if action in ('session','create') then
  response:=mortplash_private.question_flow_api(case when action='create' then _request||jsonb_build_object('rounds',3) else _request end,_gateway_key);
  if action='create' and response->>'status'='200' then
   code:=response->'data'->>'code';update mortplash_private.rooms set question_flow=true,party_flow=true,remix_flow=true,game_mode=case when _request->>'gameMode'='quiz' then 'quiz' else 'classic' end where rooms.code=code;
   perform mortplash_private.flow_sync_bot(code);
  end if;
  if action='session' and response->>'status'='200' then response:=jsonb_set(response,'{data}',response->'data'||jsonb_build_object('capabilities',jsonb_build_object('remix',4,'quiz',1)));end if;
  return response;
 end if;
 if code!~'^[A-Z]{4}$' then return mortplash_private.error_response(400,'Enter the four-letter room code.');end if;
 select * into r from mortplash_private.rooms room where room.code=code for update;
 if not found then return mortplash_private.error_response(404,'Room not found. Check the code and try again.');end if;
 if r.created_at<now_ms-86400000 then return mortplash_private.error_response(410,'This room has expired. Ask the host to create a new one.');end if;
 is_host:=coalesce(host_name=r.host_user,false);
 screen_ok:=r.screen_token_hash is not null and r.screen_token_hash=encode(extensions.digest(coalesce(_request->>'screenToken',''),'sha256'),'hex');
 select * into me from mortplash_private.players p where p.room_code=code and p.token_hash=encode(extensions.digest(token,'sha256'),'hex') and not p.is_bot;
 if action='join' then
  if me.id is null and r.phase='lobby' and (select count(*) from mortplash_private.players p where p.room_code=code)>=12 then
   delete from mortplash_private.players p where p.room_code=code and p.is_auto_bot;
  end if;
  response:=mortplash_private.question_flow_api(case when action='create' then _request||jsonb_build_object('rounds',3) else _request end,_gateway_key);
  perform mortplash_private.flow_sync_bot(code);return response;
 end if;
 if action in ('screen_state','screen_start') then
  if not screen_ok then return mortplash_private.error_response(401,'This TV link is invalid. Ask the host to share a new TV link.');end if;
 elsif not is_host and me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;

 -- quiz-mode-routing
 if action='set_game' then
  if not is_host then return mortplash_private.error_response(403,'Only the host can change games.');end if;
  if r.phase<>'lobby' or coalesce(_request->>'gameMode','') not in ('classic','quiz') then return mortplash_private.error_response(409,'Choose a game in the lobby.');end if;
  update mortplash_private.rooms set game_mode=_request->>'gameMode',max_rounds=3,game_theme='none' where rooms.code=code;
  perform mortplash_private.flow_sync_bot(code);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if r.game_mode='quiz' and action not in ('bots','language','avatar','screen_link','finish','suggest_word','word_admin','word_import','word_moderate','word_delete','remix_config') then
  return mortplash_private.quiz_action(_request,host_name,token,screen_ok);
 end if;
 -- traffic-noop
if r.phase='lobby' and not (r.question_flow and r.party_flow and r.remix_flow) then update mortplash_private.rooms room set question_flow=true,party_flow=true,remix_flow=true where room.code=code;end if;
 if action='bots' then
  if not is_host then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'Bots can only be changed in the lobby.');end if;
  if jsonb_typeof(_request->'count') is distinct from 'number' or (_request->>'count')::numeric not between 0 and 12 or (_request->>'count')::numeric<>trunc((_request->>'count')::numeric) then return mortplash_private.error_response(400,'Choose between 0 and 12 bots.');end if;
  requested:=(_request->>'count')::numeric::integer;
  select count(*) into n from mortplash_private.players p where p.room_code=code and not p.is_bot;
  if n+requested>12 then return mortplash_private.error_response(409,'There is not enough room for that many bots.');end if;
  delete from mortplash_private.players p where p.room_code=code and p.is_auto_bot;
  perform mortplash_private.configure_bots(code,requested);perform mortplash_private.flow_sync_bot(code);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;

 -- owner-cancel: do not advance a due final or apply the normal reveal lock.
 if action='finish' then
  if not is_host then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  update mortplash_private.rooms room set phase='finished',deadline=null,remix_data=remix_data||jsonb_build_object('aborted',true) where room.code=code;
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action in ('language','avatar','screen_link') then return mortplash_private.classic_matchup_api(_request,_gateway_key);end if;
 
 -- traffic-mini: lease is advisory; scoring/authentication remains authoritative.
 if action in ('state','screen_state') and r.phase='mini' and _request->>'miniOnly'='true' then
  if r.sync_until<now_ms or r.sync_driver=left(coalesce(_request->>'syncClient',''),64) or (action='screen_state' and not r.sync_tv) then
   update mortplash_private.rooms room set sync_driver=left(coalesce(_request->>'syncClient',''),64),sync_tv=(action='screen_state'),sync_until=now_ms+4500 where room.code=code;
   perform mortplash_private.remix_advance(code);
  end if;
  select * into r from mortplash_private.rooms room where room.code=code;
  if r.phase='mini' then
   return jsonb_build_object('status',200,'data',jsonb_build_object('miniDelta',true,'round',r.round,'serverTime',now_ms,
    'syncDriver',r.sync_driver=left(coalesce(_request->>'syncClient',''),64),
    'mini',jsonb_build_object('kind',r.remix_data->>'mini','start',r.remix_data->'miniStart','seed',r.remix_data->'miniSeed','cap',300,'winner',r.remix_data->'miniWinner',
    'scores',(select coalesce(jsonb_agg(jsonb_build_object('id',player_id,'points',points,'step',step,'streak',streak)),'[]') from mortplash_private.remix_mini_scores where room_code=code))));
  end if;
 else
  perform mortplash_private.remix_advance(code);select * into r from mortplash_private.rooms room where room.code=code;
 end if;
 
 vip:=r.vip_player_id;
 select m.id into mid from mortplash_private.party_matchups m where m.room_code=code and m.round=r.round and m.position=r.active_matchup;
 own_mid:=null;
 k:=r.remix_data->>'kind';
 if action='suggest_word' then
  if me.id is null then return mortplash_private.error_response(403,'Join as a player to suggest a word.');end if;
  body:=btrim(coalesce(_request->>'content',''));
  if char_length(body) not between 1 and 80 or coalesce(_request->>'category','') not in ('noun','verb','phrase') or coalesce(_request->>'language','') not in ('nb','en') then return mortplash_private.error_response(400,'Choose a category, language and a word or phrase of up to 80 characters.');end if;
  if (select count(*) from mortplash_private.remix_words where submitter=me.id and created_at>now_ms-3600000)>=20 or (select count(*) from mortplash_private.remix_words where room_code=code and status='pending')>=200 then return mortplash_private.error_response(429,'The suggestion box is full for now.');end if;
  if exists(select 1 from mortplash_private.remix_words where owner=r.host_user and language=_request->>'language' and lower(content)=lower(body) and status<>'dismissed') then return mortplash_private.error_response(409,'That suggestion is already in the box.');end if;
  insert into mortplash_private.remix_words(owner,room_code,submitter,nickname,category,language,content) values(r.host_user,code,me.id,me.nickname,_request->>'category',_request->>'language',body);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action in ('word_admin','word_import','word_moderate','word_delete','remix_config') then
  if not is_host then return mortplash_private.error_response(403,'Only the host can edit the word bank.');end if;
  insert into mortplash_private.remix_settings(owner) values(r.host_user) on conflict do nothing;
  if action='word_admin' then
   return jsonb_build_object('status',200,'data',jsonb_build_object('config',(select config from mortplash_private.remix_settings where owner=r.host_user),'words',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'content',content,'category',category,'language',language,'nickname',nickname,'status',status) order by created_at desc),'[]') from mortplash_private.remix_words where owner=r.host_user and status<>'dismissed')));
  elsif action='word_import' then
   if coalesce(_request->>'category','') not in ('noun','verb','phrase') or coalesce(_request->>'language','') not in ('nb','en') or char_length(coalesce(_request->>'content',''))>20000 then return mortplash_private.error_response(400,'Invalid word list.');end if;
   for body in select distinct btrim(v) from regexp_split_to_table(coalesce(_request->>'content',''),E'\n') v where char_length(btrim(v)) between 1 and 80 limit 200 loop
    if not exists(select 1 from mortplash_private.remix_words where owner=r.host_user and language=_request->>'language' and lower(content)=lower(body) and status='accepted') then insert into mortplash_private.remix_words(owner,nickname,category,language,content,status) values(r.host_user,r.host_user,_request->>'category',_request->>'language',body,'accepted');end if;
   end loop;
  elsif action='word_moderate' then
   ids:=_request->'ids';
   if jsonb_typeof(ids) is distinct from 'array' or jsonb_array_length(ids)>200 or coalesce(_request->>'status','') not in ('accepted','dismissed') then return mortplash_private.error_response(400,'Invalid selection.');end if;
   body:=nullif(btrim(_request->>'content'),'');
   if body is not null and (jsonb_array_length(ids)<>1 or char_length(body)>80) then return mortplash_private.error_response(400,'Edit one suggestion at a time.');end if;
   update mortplash_private.remix_words set status=_request->>'status',content=coalesce(body,content) where owner=r.host_user and ids?id::text;
  elsif action='word_delete' then
   delete from mortplash_private.remix_words where owner=r.host_user and coalesce(_request->'ids','[]')?id::text;
  else
   cfg:=_request->'config';
   if jsonb_typeof(cfg) is distinct from 'object' or jsonb_typeof(cfg->'bots') is distinct from 'boolean' or jsonb_typeof(cfg->'questions') is distinct from 'boolean' or coalesce(cfg->>'frequency','') not in ('occasional','often') or jsonb_typeof(cfg->'specials') is distinct from 'array' then return mortplash_private.error_response(400,'Invalid settings.');end if;
   if exists(select 1 from jsonb_array_elements_text(cfg->'specials') v where v not in ('all','rewrite','partners','smuggle','comeback','reverse')) then return mortplash_private.error_response(400,'Invalid special round.');end if;
   update mortplash_private.remix_settings set config=config||jsonb_build_object('bots',cfg->'bots','questions',cfg->'questions','frequency',cfg->'frequency','specials',cfg->'specials') where owner=r.host_user;
  end if;
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action='setup' then
  if me.id is null or r.phase<>'setup' or coalesce(_request->>'expectedRound','')<>r.round::text or (k='comeback' and me.id::text is distinct from r.remix_data->>'trailer') then return mortplash_private.error_response(409,'This setup is not available.');end if;
  body:=btrim(coalesce(_request->>'content',''));
  if char_length(body) not between 1 and 180 then return mortplash_private.error_response(400,'Write up to 180 characters.');end if;
  if coalesce(r.remix_data->'setups','{}')?me.id::text then return mortplash_private.error_response(409,'Already submitted.');end if;
  update mortplash_private.rooms set remix_data=jsonb_set(remix_data,array['setups',me.id::text],to_jsonb(body)) where rooms.code=code;
  perform mortplash_private.remix_advance(code);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action='shortlist' then
  if me.id is null or r.phase<>'shortlist' or me.id::text is distinct from r.remix_data->>'trailer' or coalesce(_request->>'expectedRound','')<>r.round::text then return mortplash_private.error_response(409,'Only the comeback player picks the finalists.');end if;
  ids:=_request->'ids';
  if jsonb_typeof(ids) is distinct from 'array' then return mortplash_private.error_response(400,'Pick two different answers.');end if;
  if jsonb_array_length(ids)<>2 or ids->>0=ids->>1 or (select count(*) from mortplash_private.party_answers where matchup_id=mid and ids?id::text)<>2 then return mortplash_private.error_response(400,'Pick two different answers.');end if;
  update mortplash_private.party_matchups set context=context||jsonb_build_object('finalists',ids) where id=mid;
  perform mortplash_private.remix_open(code,1);
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if action='mini_attempt' then
  if me.id is null or r.phase<>'mini' or coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'minigame','') is distinct from r.remix_data->>'mini' then return mortplash_private.error_response(409,'The minigame has ended.');end if;
  select * into sc from mortplash_private.remix_mini_scores where room_code=code and player_id=me.id for update;
  if coalesce(_request->>'step','')<>sc.step::text or now_ms-sc.last_at<700 then return mortplash_private.error_response(409,'Wait for the next attempt.');end if;
  if jsonb_typeof(_request->'elapsed') is distinct from 'number' or abs((_request->>'elapsed')::numeric-(now_ms-(r.remix_data->>'miniStart')::bigint))>600 then return mortplash_private.error_response(400,'Refresh your game clock.');end if;
  elapsed:=(_request->>'elapsed')::numeric::bigint;
  if elapsed<0 or now_ms<(r.remix_data->>'miniStart')::bigint then return mortplash_private.error_response(409,'Get ready! The race starts after the countdown.');end if;
  target:=25+((r.remix_data->>'miniSeed')::integer+sc.step*17)%51;
  if r.remix_data->>'mini'='cat' then quality:=case when coalesce(_request->>'zone','')=(((r.remix_data->>'miniSeed')::integer+sc.step*7)%3)::text then 0 else 100 end;
  elsif r.remix_data->>'mini'='milk' then
   if jsonb_typeof(_request->'hold') is distinct from 'number' or (_request->>'hold')::numeric not between 0 and least(4000,now_ms-greatest(sc.last_at,(r.remix_data->>'miniStart')::bigint)+600) then return mortplash_private.error_response(400,'Invalid pour.');end if;
   pos:=least(115,(_request->>'hold')::numeric/(14+((r.remix_data->>'miniSeed')::integer+sc.step)%9));quality:=abs(pos-target);
  else pos:=50+48*sin((elapsed+(r.remix_data->>'miniSeed')::integer*13)::numeric/(360+((r.remix_data->>'miniSeed')::integer+sc.step*31)%360));quality:=abs(pos-target);end if;
  award:=case when quality<=5 then 30 when quality<=12 then 20 when quality<=20 then 10 else 0 end;
  if award>0 and sc.streak>=3 then award:=least(30,award+10);end if;
  update mortplash_private.remix_mini_scores set points=least(300,points+award),step=step+1,streak=case when award>0 then streak+1 else 0 end,last_at=now_ms where room_code=code and player_id=me.id returning * into sc;
  if sc.points=300 then update mortplash_private.rooms set remix_data=remix_data||jsonb_build_object('miniWinner',me.id) where rooms.code=code;perform mortplash_private.remix_mini_end(code);end if;
  perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
  return jsonb_build_object('status',200,'data',jsonb_build_object('points',sc.points,'step',sc.step,'streak',sc.streak,'award',award));
 end if;

 if action='state' then return jsonb_build_object('status',200,'data',mortplash_private.remix_state(code,host_name,token,false));end if;
 if action='screen_state' then return jsonb_build_object('status',200,'data',mortplash_private.remix_state(code,null,'',true));end if;
 if action in ('start','screen_start') then
  if not (is_host or me.id=vip or (action='screen_start' and screen_ok)) then return mortplash_private.error_response(403,'Only the first human player or host can start.');end if;
  if r.phase<>'lobby' then return mortplash_private.error_response(409,'The game has already started.');end if;
  select count(*) into n from mortplash_private.players p where p.room_code=code;
  if n<4 then return mortplash_private.error_response(400,'You need at least four players so every matchup has voters.');end if;

  update mortplash_private.rooms set game_theme=case when r.game_theme<>'none' then r.game_theme else mortplash_private.draw_theme(r.host_user) end,phase='theme_roll',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+18000 where rooms.code=code;

 elsif action='answer' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if r.phase<>'write' or coalesce(_request->>'expectedRound','')<>r.round::text then return mortplash_private.error_response(409,'That question has ended. Refresh the game and try again.');end if;
  begin own_mid:=(_request->>'matchupId')::uuid;exception when invalid_text_representation then return mortplash_private.error_response(400,'Invalid task.');end;
  if not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=own_mid and w.room_code=code and w.round=r.round and w.player_id=me.id) then return mortplash_private.error_response(403,'That is not your task.');end if;
  if jsonb_typeof(_request->'lines') is distinct from 'array' then return mortplash_private.error_response(400,'Enter every answer.');end if;
  if jsonb_array_length(_request->'lines')<>(case when r.round=r.max_rounds then 3 else 1 end) or exists(select 1 from jsonb_array_elements(_request->'lines') x where jsonb_typeof(x)<>'string' or char_length(btrim(x#>>'{}')) not between 1 and (case when r.round=r.max_rounds then 60 else 180 end)) then return mortplash_private.error_response(400,'Enter every answer within the character limit.');end if;
  select secret into w from mortplash_private.party_writers where matchup_id=own_mid and player_id=me.id;
  if w is not null and not mortplash_private.remix_contains(_request->'lines'->>0,w) then return mortplash_private.error_response(400,case when r.question_language='nb' then 'Husk det hemmelige ordet: ' else 'Include your secret word: ' end||w);end if;
  insert into mortplash_private.party_answers(room_code,round,player_id,lines,matchup_id) values(code,r.round,me.id,(select jsonb_agg(btrim(x)) from jsonb_array_elements_text(_request->'lines') x),own_mid) on conflict(matchup_id,player_id) do nothing;
  get diagnostics n=row_count;if n=0 then return mortplash_private.error_response(409,'Your answer was already submitted.');end if;
  perform mortplash_private.remix_advance(code);
 elsif action='vote' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if mid is null or r.phase<>'vote' or coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'matchupId','')<>mid::text then return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');end if;
  if (k not in ('all','reverse','comeback','partners') and exists(select 1 from mortplash_private.party_writers where matchup_id=mid and player_id=me.id)) or (k='comeback' and me.id::text=r.remix_data->>'trailer') then return mortplash_private.error_response(403,'You cannot vote in this matchup.');end if;
  begin answer_id:=(_request->>'answerId')::uuid;exception when invalid_text_representation then return mortplash_private.error_response(400,'Invalid answer.');end;
  if not exists(select 1 from mortplash_private.party_answers a join mortplash_private.party_matchups m on m.id=a.matchup_id where a.id=answer_id and a.matchup_id=mid and a.player_id<>me.id and not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=mid and w.player_id=a.player_id and w.partner=me.id) and (not(m.context?'finalists') or m.context->'finalists'?a.id::text)) then return mortplash_private.error_response(400,'Choose another player’s answer.');end if;
  lim:=case when k in ('all','reverse') then 2 else 1 end;
  if (select count(*) from mortplash_private.remix_votes where matchup_id=mid and voter_id=me.id)>=lim then return mortplash_private.error_response(409,'Your votes are already in.');end if;
  insert into mortplash_private.remix_votes values(mid,me.id,answer_id) on conflict do nothing;
  get diagnostics n=row_count;if n=0 then return mortplash_private.error_response(409,'Choose a different favourite.');end if;
  perform mortplash_private.remix_advance(code);
 elsif action='bonus' then return mortplash_private.error_response(409,'Minigames now have their own shared break.');
 elsif action in ('open_vote','reveal','finish','next') then
  if not is_host then return mortplash_private.error_response(401,'Please log in as host first.');end if;
  if r.phase in ('results','mini_results') then return mortplash_private.error_response(409,'Round results are shown for at least 10 seconds.');end if;
  if action='finish' then update mortplash_private.rooms room set phase='finished',deadline=null where room.code=code;
  elsif coalesce(_request->>'expectedRound','')<>r.round::text or (action in ('open_vote','reveal') and coalesce(_request->>'matchupId','')<>mid::text) then return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');
  elsif action='open_vote' and r.phase='write' then perform mortplash_private.remix_open(code,1);
  elsif action='reveal' and r.phase='vote' then perform mortplash_private.flow_reveal(code,'question');
  else return mortplash_private.error_response(409,'The game advances automatically.');end if;
 else return mortplash_private.error_response(400,'Unknown action.');end if;
 perform realtime.send('{}'::jsonb,'updated','mortplash:'||code,false);
 return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
end;
$function$;
