alter table mortplash_private.learn_profiles
 add column if not exists age_level integer not null default 7 check(age_level between 5 and 9),
 add column if not exists subject text not null default 'math' check(subject in ('math','english')),
 add column if not exists labels text[],
 add column if not exists retry_word text;
create or replace function mortplash_private.learn_generate(_id uuid,_repeat integer default null)
returns void language plpgsql set search_path='' as $$
declare p mortplash_private.learn_profiles%rowtype; k integer; lim integer; a integer; b integer; c integer; step integer; sol integer; q text; choices integer[]; n integer; i integer; words text[]; words_tmp text[]; translations text[]; target integer;
begin
 select * into strict p from mortplash_private.learn_profiles where id=_id for update;
 if p.subject='english' then
  words:=array['katt','hund','sol','fisk','bil','hus','rød','blå','ko','egg','sko','ball',
  'melk','fugl','bok','eple','trestamme','hest','gul','seng','mus','and','grønn','vann',
  'skole','vindu','stol','blyant','hånd','hode','kanin','brød','blomst','liten','stor','venn',
  'frokost','regn','sommer','himmel','måne','fjell','vinter','søster','bror','kjøkken','hage','sykkel',
  'sommerfugl','jordbær','bibliotek','skilpadde','regnbue','sulten','tørst','onsdag','svømme','skrive','lese','hoppe'];
  translations:=array['cat','dog','sun','fish','car','house','red','blue','cow','egg','shoe','ball',
  'milk','bird','book','apple','tree trunk','horse','yellow','bed','mouse','duck','green','water',
  'school','window','chair','pencil','hand','head','rabbit','bread','flower','small','big','friend',
  'breakfast','rain','summer','sky','moon','mountain','winter','sister','brother','kitchen','garden','bicycle',
  'butterfly','strawberry','library','turtle','rainbow','hungry','thirsty','Wednesday','swim','write','read','jump'];
  n:=(p.age_level-4)*12;
  select x into target from generate_series(1,n) x where words[x] is distinct from p.prompt
   order by (words[x] is not distinct from p.retry_word) desc,random() limit 1;
  select array_agg(translations[x] order by random()) into words_tmp from
   (select target x union all select x from (select x from generate_series(1,n) x where x<>target order by random() limit 3) d) choiceset;
  update mortplash_private.learn_profiles set question_id=gen_random_uuid(),skill=8,prompt=words[target],
   options=array[1,2,3,4],labels=words_tmp,answer=array_position(words_tmp,translations[target]),
   retry_word=case when p.feedback_correct=false then p.prompt end,
   selected=null,feedback_correct=null,unlocked_now=null where id=_id;
  return;
 end if;
 lim:=case p.age_level when 5 then 5 when 6 then 10 when 7 then case when p.difficulty=1 then 10 else 20 end when 8 then 50 else 100 end;
 k:=coalesce(_repeat,1+floor(random()*case when p.difficulty=1 then 5 when p.difficulty=2 then 6 else 7 end)::integer);
 if p.difficulty<3 and k=7 then k:=1;end if;
 if p.difficulty=1 and k=6 then k:=2;end if;
 if p.age_level=5 and k>2 then k:=5;end if;
 if p.age_level=6 and k>5 then k:=3;end if;
 if p.age_level>=8 and _repeat is null and random()<0.35 then k:=case when p.age_level=9 and random()<0.5 then 10 else 9 end;end if;
 for i in 1..8 loop
  case k
   when 9,10 then
    a:=1+floor(random()*10)::integer;b:=1+floor(random()*case when p.age_level=8 then 5 else 10 end)::integer;
    if k=9 then sol:=a*b;q:=format('%s × %s = ?',a,b);
    else sol:=a;q:=format('%s ÷ %s = ?',a*b,b);end if;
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
 select jsonb_build_object('profile',jsonb_build_object('id',id,'name',name,'correct',correct_count,'attempts',attempts,'difficulty',difficulty,'avatar',avatar_id,'unlocked',mortplash_private.learn_unlocked(correct_count),'age',age_level,'subject',subject,'coins',correct_count::bigint*750,'thresholds',mortplash_private.learn_thresholds()),
 'question',jsonb_build_object('id',question_id,'prompt',prompt,'options',options,'labels',labels) ||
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

 if action not in ('learn_settings','learn_state','learn_answer','learn_next','learn_avatar','learn_logout') then return mortplash_private.error_response(400,'Unknown Learn action.');end if;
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
 if action='learn_settings' then
  if coalesce(_request->>'age','') !~ '^[5-9]$' or coalesce(_request->>'subject','') not in ('math','english') then
   return mortplash_private.error_response(400,'Ugyldig valg.');end if;
  if profile.question_id::text=_request->>'questionId' and
    (profile.age_level<>(_request->>'age')::integer or profile.subject<>_request->>'subject') then
   update mortplash_private.learn_profiles set age_level=(_request->>'age')::integer,subject=_request->>'subject',
    difficulty=1,wrong_run=0,correct_run=0,labels=null,retry_word=null,feedback_correct=null where id=pid;
   perform mortplash_private.learn_generate(pid);
  end if;
 elsif action='learn_answer' and profile.question_id::text=_request->>'questionId' and profile.selected is null then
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
