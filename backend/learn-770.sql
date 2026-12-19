-- Additive, private, self-paced family practice. No room or question-bank changes.
create table if not exists mortplash_private.learn_profiles (
 id uuid primary key default gen_random_uuid(),
 name text not null check(char_length(name) between 1 and 18),
 password_hash text not null,
 enabled boolean not null default true,
 correct_count integer not null default 0 check(correct_count>=0),
 attempts integer not null default 0 check(attempts>=correct_count),
 difficulty integer not null default 1 check(difficulty between 1 and 3),
 correct_run integer not null default 0,
 wrong_run integer not null default 0,
 avatar_id integer not null default 0 check(avatar_id between 0 and 27),
 question_id uuid,
 skill integer,
 prompt text,
 options integer[],
 answer integer,
 selected integer,
 feedback_correct boolean,
 unlocked_now integer
);
create unique index if not exists learn_profile_name_key on mortplash_private.learn_profiles(lower(name));
create table if not exists mortplash_private.learn_sessions (
 token_hash text primary key,
 profile_id uuid not null references mortplash_private.learn_profiles(id) on delete cascade,
 expires_at bigint not null
);
create index if not exists learn_sessions_profile on mortplash_private.learn_sessions(profile_id);
create index if not exists learn_sessions_expiry on mortplash_private.learn_sessions(expires_at);
alter table mortplash_private.learn_profiles enable row level security;
alter table mortplash_private.learn_sessions enable row level security;
revoke all on mortplash_private.learn_profiles,mortplash_private.learn_sessions from public,anon,authenticated;
grant select,insert,update,delete on mortplash_private.learn_profiles,mortplash_private.learn_sessions to service_role;

-- Index position equals existing public avatar ID; first seven are quick milestones.
create or replace function mortplash_private.learn_thresholds() returns integer[]
language sql immutable set search_path='' as $$
 select array[0,5,15,30,50,75,100,125,150,175,200,230,260,290,320,350,390,430,470,510,550,600,650,700,750,800,850,900]
$$;
create or replace function mortplash_private.learn_unlocked(_count integer) returns integer
language sql immutable set search_path='' as $$
 select count(*)::integer from unnest(mortplash_private.learn_thresholds()) as n where n<=_count
$$;

-- Server-generated bounded maths. Re-practice the same skill after a mistake.
create or replace function mortplash_private.learn_generate(_id uuid,_repeat integer default null)
returns void language plpgsql set search_path='' as $$
declare p mortplash_private.learn_profiles%rowtype; k integer; lim integer; a integer; b integer; c integer; step integer; sol integer; q text; choices integer[]; n integer; i integer;
begin
 select * into strict p from mortplash_private.learn_profiles where id=_id for update;
 lim:=case when p.difficulty=1 then 10 else 20 end;
 k:=coalesce(_repeat,1+floor(random()*case when p.difficulty=1 then 5 when p.difficulty=2 then 6 else 7 end)::integer);
 if p.difficulty<3 and k=7 then k:=1;end if;
 if p.difficulty=1 and k=6 then k:=2;end if;
 for i in 1..8 loop
  case k
   when 1 then
    a:=1+floor(random()*(lim-1))::integer;b:=1+floor(random()*(lim-a))::integer;sol:=a+b;q:=format('%s + %s = ?',a,b);
   when 2 then
    a:=1+floor(random()*lim)::integer;b:=1+floor(random()*a)::integer;sol:=a-b;q:=format('%s − %s = ?',a,b);
   when 3 then
    a:=1+floor(random()*(lim-1))::integer;sol:=lim-a;q:=format('%s + ? = %s',a,lim);
   when 4 then
    a:=1+floor(random()*(lim/2))::integer;sol:=2*a;q:=format('%s + %s = ?',a,a);
   when 5 then
    a:=2+floor(random()*(lim-1))::integer;sol:=a;q:='Hvilket tall er størst?';
   when 6 then
    step:=1+floor(random()*3)::integer;a:=floor(random()*(21-3*step))::integer;sol:=a+2*step;q:=format('%s, %s, ?, %s',a,a+step,a+3*step);
   else
    a:=1+floor(random()*9)::integer;b:=floor(random()*10)::integer;sol:=10*a+b;q:=format('%s tiere + %s enere = ?',a,b);
  end case;
  exit when q is distinct from p.prompt or k=5;
 end loop;
 if k=5 then
  -- Choose three distinct smaller numbers. At least four values are required.
  sol:=greatest(3,sol);
  select array_agg(x order by random()) into choices from (select sol as x union all select x from (select x from generate_series(0,sol-1) x order by random() limit 3) d) all_options;
 else
  -- Distractors are nearby, nonnegative and within the age-appropriate range.
  n:=case when k=7 then 99 else lim end;
  select array_agg(x order by random()) into choices from (
   select sol as x union all
   select x from (select x from generate_series(greatest(0,sol-5),least(n,sol+5)) x where x<>sol order by random() limit 3) d
  ) all_options;
 end if;
 update mortplash_private.learn_profiles set question_id=gen_random_uuid(),skill=k,prompt=q,options=choices,answer=sol,selected=null,feedback_correct=null,unlocked_now=null where id=_id;
end $$;

create or replace function mortplash_private.learn_view(_id uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('profile',jsonb_build_object('id',id,'name',name,'correct',correct_count,'attempts',attempts,'difficulty',difficulty,'avatar',avatar_id,'unlocked',mortplash_private.learn_unlocked(correct_count),'thresholds',mortplash_private.learn_thresholds()),
 'question',jsonb_build_object('id',question_id,'prompt',prompt,'options',options) ||
 case when selected is not null then jsonb_build_object('selected',selected,'correct',feedback_correct,'answer',answer,'unlockedNow',unlocked_now) else '{}'::jsonb end)
 from mortplash_private.learn_profiles where id=_id
$$;

create or replace function mortplash_private.learn_api(_request jsonb,_host_token text,_player_token text,_client_ip text)
returns jsonb language plpgsql set search_path='' as $$
declare action text:=_request->>'action'; now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 host_name text; n text; pw text; s text; tok text; ip_key text; name_key text; pid uuid; profile mortplash_private.learn_profiles%rowtype;
 detail jsonb; choice integer; new_count integer; before_count integer; new_difficulty integer;
begin
 if action in ('learn_admin_list','learn_admin_create','learn_admin_reset','learn_admin_enabled') then
  select host_user into host_name from mortplash_private.web_sessions where token_hash=encode(extensions.digest(coalesce(_host_token,''),'sha256'),'hex') and expires_at>now_ms;
  if host_name is distinct from 'Mort1' then return mortplash_private.error_response(403,'Learn is reserved for Mort1.');end if;
  if action='learn_admin_create' then
   n:=trim(coalesce(_request->>'name',''));pw:=coalesce(_request->>'password','');
   if char_length(n) not between 1 and 18 or n ~ '[[:cntrl:]]' or octet_length(pw) not between 6 and 72 then return mortplash_private.error_response(400,'Use a name (1–18 characters) and a password (6–72 bytes).');end if;
   perform pg_advisory_xact_lock(770001);
   if (select count(*) from mortplash_private.learn_profiles)>=12 then return mortplash_private.error_response(409,'Profile limit reached.');end if;
   begin
    insert into mortplash_private.learn_profiles(name,password_hash) values(n,extensions.crypt(pw,extensions.gen_salt('bf',10)));
   exception when unique_violation then return mortplash_private.error_response(409,'That player name is already taken.');end;
  elsif action in ('learn_admin_reset','learn_admin_enabled') then
   select id into pid from mortplash_private.learn_profiles where id::text=_request->>'id' for update;
   if pid is null then return mortplash_private.error_response(404,'Profile not found.');end if;
   if action='learn_admin_reset' then
    pw:=coalesce(_request->>'password','');
    if octet_length(pw) not between 6 and 72 then return mortplash_private.error_response(400,'Password must contain 6–72 bytes.');end if;
    update mortplash_private.learn_profiles set password_hash=extensions.crypt(pw,extensions.gen_salt('bf',10)) where id=pid;
   else
    if jsonb_typeof(_request->'enabled') is distinct from 'boolean' then return mortplash_private.error_response(400,'Invalid profile setting.');end if;
    update mortplash_private.learn_profiles set enabled=(_request->>'enabled')::boolean where id=pid;
   end if;
   delete from mortplash_private.learn_sessions where profile_id=pid;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'enabled',enabled,'correct',correct_count,'attempts',attempts,'difficulty',difficulty,'avatar',avatar_id,'unlocked',mortplash_private.learn_unlocked(correct_count)) order by lower(name)),'[]'::jsonb) into detail from mortplash_private.learn_profiles;
  return jsonb_build_object('status',200,'data',jsonb_build_object('profiles',detail));
 end if;
 if action='learn_login' then
  n:=trim(coalesce(_request->>'name',''));pw:=coalesce(_request->>'password','');
  if char_length(n) not between 1 and 18 or octet_length(pw) not between 6 and 72 then return mortplash_private.error_response(401,'Feil navn eller passord.');end if;
  ip_key:='learn:ip:'||encode(extensions.digest(left(coalesce(_client_ip,'unknown'),256),'sha256'),'hex');
  name_key:='learn:name:'||encode(extensions.digest(lower(n),'sha256'),'hex');
  if not mortplash_private.web_login_limit(ip_key,12) or not mortplash_private.web_login_limit(name_key,8) then return mortplash_private.error_response(429,'For mange forsøk. Vent i ti minutter.');end if;
  select * into profile from mortplash_private.learn_profiles where lower(name)=lower(n) for update;
  -- Nonexistent accounts take the same bcrypt work; no public profile directory.
  s:=coalesce(profile.password_hash,extensions.gen_salt('bf',10));
  if extensions.crypt(pw,s) is distinct from profile.password_hash or profile.id is null or not profile.enabled then return mortplash_private.error_response(401,'Feil navn eller passord.');end if;
  delete from mortplash_private.web_login_limits where key in (ip_key,name_key) or (left(key,6)='learn:' and reset_at<now_ms-600000);
  delete from mortplash_private.learn_sessions where expires_at<=now_ms;
  tok:=encode(extensions.gen_random_bytes(32),'hex');
  insert into mortplash_private.learn_sessions values(encode(extensions.digest(tok,'sha256'),'hex'),profile.id,now_ms+2592000000);
  if profile.question_id is null then perform mortplash_private.learn_generate(profile.id);end if;
  return jsonb_build_object('status',200,'data',mortplash_private.learn_view(profile.id)||jsonb_build_object('learnToken',tok));
 end if;

 if action not in ('learn_state','learn_answer','learn_next','learn_avatar','learn_logout') then return mortplash_private.error_response(400,'Unknown Learn action.');end if;
 if coalesce(_player_token,'') !~ '^[a-f0-9]{64}$' then return mortplash_private.error_response(401,'Logg inn for å fortsette.');end if;
 s:=encode(extensions.digest(_player_token,'sha256'),'hex');
 select profile_id into pid from mortplash_private.learn_sessions where token_hash=s and expires_at>now_ms;
 if pid is null then return mortplash_private.error_response(401,'Logg inn for å fortsette.');end if;
 select * into profile from mortplash_private.learn_profiles where id=pid for update;
 -- Re-check the session after acquiring the shared profile lock (password reset/disable).
 if not profile.enabled or not exists(select 1 from mortplash_private.learn_sessions where token_hash=s and expires_at>now_ms) then return mortplash_private.error_response(401,'Logg inn for å fortsette.');end if;
 if action='learn_logout' then
  delete from mortplash_private.learn_sessions where token_hash=s;
  return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
 end if;
 if profile.question_id is null then perform mortplash_private.learn_generate(pid);end if;
 if action='learn_answer' and profile.question_id::text=_request->>'questionId' and profile.selected is null then
  if jsonb_typeof(_request->'choice') is distinct from 'number' or coalesce(_request->>'choice','') !~ '^[0-9]{1,3}$' then return mortplash_private.error_response(400,'Velg et svar.');end if;
  choice:=(_request->>'choice')::integer;
  if not(choice=any(profile.options)) then return mortplash_private.error_response(400,'Velg et svar.');end if;
  before_count:=mortplash_private.learn_unlocked(profile.correct_count);
  new_count:=profile.correct_count+case when choice=profile.answer then 1 else 0 end;
  new_difficulty:=case when choice=profile.answer and profile.correct_run>=4 then least(3,profile.difficulty+1) when choice<>profile.answer and profile.wrong_run>=1 then greatest(1,profile.difficulty-1) else profile.difficulty end;
  update mortplash_private.learn_profiles set attempts=attempts+1,correct_count=new_count,difficulty=new_difficulty,
   correct_run=case when choice=answer and new_difficulty=difficulty then least(4,correct_run+1) else 0 end,
   wrong_run=case when choice<>answer and new_difficulty=difficulty then least(1,wrong_run+1) else 0 end,
   selected=choice,feedback_correct=(choice=answer),
   unlocked_now=case when mortplash_private.learn_unlocked(new_count)>before_count then before_count else null end
   where id=pid;
 elsif action='learn_next' and profile.question_id::text=_request->>'questionId' and profile.selected is not null then
  perform mortplash_private.learn_generate(pid,case when not profile.feedback_correct then profile.skill else null end);
 elsif action='learn_avatar' then
  if jsonb_typeof(_request->'avatar') is distinct from 'number' or coalesce(_request->>'avatar','') !~ '^[0-9]{1,2}$' then return mortplash_private.error_response(400,'Invalid avatar.');end if;
  choice:=(_request->>'avatar')::integer;
  if choice>=mortplash_private.learn_unlocked(profile.correct_count) then return mortplash_private.error_response(403,'Denne figuren er låst.');end if;
  update mortplash_private.learn_profiles set avatar_id=choice where id=pid;
 end if;
 return jsonb_build_object('status',200,'data',mortplash_private.learn_view(pid));
end $$;
revoke all on function mortplash_private.learn_thresholds(),mortplash_private.learn_unlocked(integer),mortplash_private.learn_generate(uuid,integer),mortplash_private.learn_view(uuid),mortplash_private.learn_api(jsonb,text,text,text) from public,anon,authenticated;
grant execute on function mortplash_private.learn_thresholds(),mortplash_private.learn_unlocked(integer),mortplash_private.learn_generate(uuid,integer),mortplash_private.learn_view(uuid),mortplash_private.learn_api(jsonb,text,text,text) to service_role;

-- Insert an isolated private dispatch before the old web gateway strips passwords.
-- Keep every non-Learn action byte-for-byte identical; avoid replacing the live gateway.
do $migration$
declare d text; marker text:='  if action=''logout'' then';
begin
 select pg_get_functiondef('public.mortplash_web_api(jsonb,text,text,text)'::regprocedure) into d;
 if position('-- learn-private-dispatch-770' in d)=0 then
  if position(marker in d)=0 then raise exception 'Mortplash web gateway insertion point missing';end if;
  d:=replace(d,marker,$guard$  -- learn-private-dispatch-770
  if left(action,6)='learn_' then return mortplash_private.learn_api(_request,_host_token,_player_token,_client_ip);end if;
$guard$||marker);
  execute d;
 end if;
 if has_function_privilege('anon','public.mortplash_web_api(jsonb,text,text,text)','execute') or has_function_privilege('authenticated','public.mortplash_web_api(jsonb,text,text,text)','execute') then raise exception 'Mortplash web gateway is not restricted';end if;
end $migration$;
