-- Learn 8.0.0: second-grade-only content, private individual practice scheduling,
-- optional short sessions and advanced multiplication. No multiplayer or earned progress changes.
alter table mortplash_private.learn_profiles
 add column if not exists exercise_key text,
 add column if not exists exercise_visual jsonb,
 add column if not exists exercise_explanation text,
 add column if not exists exercise_audio text,
 add column if not exists exercise_kind text,
 add column if not exists exercise_category integer,
 add column if not exists advanced_math boolean not null default false,
 add column if not exists session_length integer not null default 0 check(session_length in (0,10)),
 add column if not exists session_attempt_start integer not null default 0,
 add column if not exists session_correct_start integer not null default 0;
create table if not exists mortplash_private.learn_practice_history(
 profile_id uuid not null references mortplash_private.learn_profiles(id) on delete cascade,
 level integer not null check(level between 5 and 9),
 category integer not null check(category in (1,2,4)),
 exercise_key text not null,
 streak integer not null default 0,
 last_attempt integer not null,
 due_attempt integer not null,
 due_at timestamptz not null,
 primary key(profile_id,level,category,exercise_key)
);
alter table mortplash_private.learn_practice_history enable row level security;
revoke all on mortplash_private.learn_practice_history from public,anon,authenticated;
grant select,insert,update,delete on mortplash_private.learn_practice_history to service_role;
create or replace function mortplash_private.learn_words_800(_level integer)
returns table(ordinal integer,nb text,en text,picture text)
language sql immutable set search_path='' as $$
 select v.ordinal,v.nb,v.en,v.picture from (values
  (5,1,'katt','cat','cat'),
  (5,2,'hund','dog','dog'),
  (5,3,'fisk','fish','fish'),
  (5,4,'fugl','bird','bird'),
  (5,5,'bil','car','car'),
  (5,6,'hus','house','house'),
  (5,7,'sol','sun','sun'),
  (5,8,'måne','moon','moon'),
  (5,9,'eple','apple','apple'),
  (5,10,'bok','book','book'),
  (5,11,'rød','red','red'),
  (5,12,'blå','blue','blue'),
  (5,13,'gul','yellow','yellow'),
  (5,14,'grønn','green','green'),
  (5,15,'svart','black','black'),
  (5,16,'hvit','white','white'),
  (5,17,'egg','egg','egg'),
  (5,18,'melk','milk','milk'),
  (5,19,'vann','water','water'),
  (5,20,'sko','shoe',null),
  (5,21,'ball','ball',null),
  (5,22,'et tre','tree','tree'),
  (5,23,'en','one',null),
  (5,24,'to','two',null),
  (5,25,'tre','three',null),
  (5,26,'fire','four',null),
  (5,27,'fem','five',null),
  (5,28,'ja','yes',null),
  (5,29,'nei','no',null),
  (5,30,'hei','hello',null),
  (6,1,'kanin','rabbit','rabbit'),
  (6,2,'hest','horse',null),
  (6,3,'ku','cow',null),
  (6,4,'mus','mouse',null),
  (6,5,'and','duck',null),
  (6,6,'blomst','flower','flower'),
  (6,7,'stjerne','star','star'),
  (6,8,'snø','snow','snow'),
  (6,9,'regn','rain','rain'),
  (6,10,'brød','bread',null),
  (6,11,'ost','cheese',null),
  (6,12,'banan','banana',null),
  (6,13,'skole','school','school'),
  (6,14,'blyant','pencil','pencil'),
  (6,15,'sekk','bag','bag'),
  (6,16,'stol','chair','chair'),
  (6,17,'bord','table',null),
  (6,18,'vindu','window',null),
  (6,19,'dør','door',null),
  (6,20,'jakke','jacket',null),
  (6,21,'hatt','hat',null),
  (6,22,'hånd','hand','hand'),
  (6,23,'øye','eye','eye'),
  (6,24,'nese','nose',null),
  (6,25,'munn','mouth',null),
  (6,26,'mamma','mum',null),
  (6,27,'pappa','dad',null),
  (6,28,'søster','sister',null),
  (6,29,'bror','brother',null),
  (6,30,'takk','thank you',null),
  (7,1,'sommerfugl','butterfly',null),
  (7,2,'jordbær','strawberry',null),
  (7,3,'appelsin','orange',null),
  (7,4,'gulrot','carrot','carrot'),
  (7,5,'potet','potato',null),
  (7,6,'middag','dinner',null),
  (7,7,'frokost','breakfast',null),
  (7,8,'kjøkken','kitchen',null),
  (7,9,'bad','bathroom',null),
  (7,10,'soverom','bedroom',null),
  (7,11,'hage','garden',null),
  (7,12,'sykkel','bicycle','bike'),
  (7,13,'paraply','umbrella','umbrella'),
  (7,14,'kjole','dress',null),
  (7,15,'sokker','socks',null),
  (7,16,'genser','sweater',null),
  (7,17,'bukser','trousers',null),
  (7,18,'ører','ears',null),
  (7,19,'føtter','feet',null),
  (7,20,'hår','hair',null),
  (7,21,'tenner','teeth',null),
  (7,22,'liten','small',null),
  (7,23,'stor','big',null),
  (7,24,'glad','happy',null),
  (7,25,'trist','sad',null),
  (7,26,'varm','warm',null),
  (7,27,'kald','cold',null),
  (7,28,'sulten','hungry',null),
  (7,29,'tørst','thirsty',null),
  (7,30,'god morgen','good morning',null),
  (8,1,'mandag','Monday',null),
  (8,2,'tirsdag','Tuesday',null),
  (8,3,'onsdag','Wednesday',null),
  (8,4,'torsdag','Thursday',null),
  (8,5,'fredag','Friday',null),
  (8,6,'lørdag','Saturday',null),
  (8,7,'søndag','Sunday',null),
  (8,8,'sommer','summer',null),
  (8,9,'vinter','winter',null),
  (8,10,'vår','spring',null),
  (8,11,'høst','autumn',null),
  (8,12,'seks','six',null),
  (8,13,'sju','seven',null),
  (8,14,'åtte','eight',null),
  (8,15,'ni','nine',null),
  (8,16,'ti','ten',null),
  (8,17,'elleve','eleven',null),
  (8,18,'tolv','twelve',null),
  (8,19,'å svømme','to swim',null),
  (8,20,'å løpe','to run',null),
  (8,21,'å hoppe','to jump',null),
  (8,22,'å synge','to sing',null),
  (8,23,'å danse','to dance',null),
  (8,24,'å lese','to read',null),
  (8,25,'å skrive','to write',null),
  (8,26,'å tegne','to draw',null),
  (8,27,'å spise','to eat',null),
  (8,28,'å drikke','to drink',null),
  (8,29,'å sove','to sleep',null),
  (8,30,'god natt','good night',null),
  (9,1,'Hva heter du?','What is your name?',null),
  (9,2,'Jeg heter …','My name is …',null),
  (9,3,'Hvordan har du det?','How are you?',null),
  (9,4,'Jeg har det bra.','I am fine.',null),
  (9,5,'Ha det!','Goodbye!',null),
  (9,6,'Vi ses!','See you!',null),
  (9,7,'Unnskyld.','Sorry.',null),
  (9,8,'Vær så snill.','Please.',null),
  (9,9,'Vær så god.','Here you are.',null),
  (9,10,'Jeg liker katter.','I like cats.',null),
  (9,11,'Jeg har en hund.','I have a dog.',null),
  (9,12,'Jeg er sulten.','I am hungry.',null),
  (9,13,'Jeg er tørst.','I am thirsty.',null),
  (9,14,'Jeg er trøtt.','I am tired.',null),
  (9,15,'Jeg kan svømme.','I can swim.',null),
  (9,16,'Jeg kan løpe.','I can run.',null),
  (9,17,'Jeg er sju år.','I am seven.',null),
  (9,18,'Hvor er boka?','Where is the book?',null),
  (9,19,'Åpne døra.','Open the door.',null),
  (9,20,'Lukk boka.','Close the book.',null),
  (9,21,'Sett deg.','Sit down.',null),
  (9,22,'Reis deg.','Stand up.',null),
  (9,23,'Hør etter.','Listen.',null),
  (9,24,'Se på meg.','Look at me.',null),
  (9,25,'Kom hit.','Come here.',null),
  (9,26,'Hva er det?','What is it?',null),
  (9,27,'Det er en katt.','It is a cat.',null),
  (9,28,'Jeg liker epler.','I like apples.',null),
  (9,29,'Kan jeg få vann?','Can I have water?',null),
  (9,30,'Gratulerer med dagen!','Happy birthday!',null)
 ) v(level,ordinal,nb,en,picture) where v.level=_level
$$;
create or replace function mortplash_private.learn_vocabulary(_level integer)
returns table(ordinal integer,nb text,en text) language sql immutable set search_path='' as $$
 select ordinal,nb,en from mortplash_private.learn_words_800(_level)
$$;

-- A bounded, deterministic pool of exact exercise identities. Questions can be
-- replayed with shuffled choices, even across devices and days.
create or replace function mortplash_private.learn_math_pool(_level integer,_advanced boolean)
returns table(key text,skill integer,prompt text,answer integer,visual jsonb,explanation text,kind text)
language sql immutable set search_path='' as $$
 with bounds as (select case _level when 5 then 5 when 6 then 10 when 7 then 20 when 8 then 50 else 100 end as lim),
 sums as (select distinct a,b from bounds cross join generate_series(1,least(lim-1,20)) a cross join lateral generate_series(1,least(lim-a,10)) b),
 differences as (select distinct a,b from bounds cross join generate_series(2,least(lim,30)) a cross join lateral generate_series(1,least(a,10)) b),
 shapes as (select * from (values ('circle',0),('triangle',3),('square',4),('pentagon',5),('hexagon',6)) v(shape,corners)
 where _level>=7 or corners in (0,3,4))
 select 'add:'||a||':'||b,1,format('%s + %s = ?',a,b),a+b,
 case when a+b<=10 then jsonb_build_object('type','add','a',a,'b',b) end,
 format('%s + %s = %s',a,b,a+b),'number' from sums
 union all select 'sub:'||a||':'||b,2,format('%s − %s = ?',a,b),a-b,
 case when a<=10 then jsonb_build_object('type','subtract','a',a,'b',b) end,
 format('%s − %s = %s',a,b,a-b),'number' from differences
 union all select 'bond:'||n||':'||a,3,format('%s + ? = %s',a,n),n-a,null,format('%s + %s = %s',a,n-a,n),'number'
 from bounds cross join lateral generate_series(1,least(lim-1,19)) a cross join lateral (select case when lim<=5 then 5 when lim<=10 then 10 else 20 end n) v where a<n
 union all select 'add-tens:'||a||':'||b,1,format('%s + %s = ?',a,b),a+b,null,format('%s + %s = %s',a,b,a+b),'number'
 from bounds cross join lateral generate_series(10,lim-10,10) a cross join lateral generate_series(10,lim-a,10) b where _level>=8
 union all select 'sub-tens:'||a||':'||b,2,format('%s − %s = ?',a,b),a-b,null,format('%s − %s = %s',a,b,a-b),'number'
 from bounds cross join lateral generate_series(20,lim,10) a cross join lateral generate_series(10,a-10,10) b where _level>=8
 union all select 'count:'||n,11,'Hvor mange epler?',n,jsonb_build_object('type','count','n',n),format('Det er %s epler.',n),'number'
 from bounds cross join lateral generate_series(1,least(lim,15)) n
 union all select 'largest:'||n,5,'Hvilket tall er størst?',n,null,format('%s er størst.',n),'largest'
 from bounds cross join lateral generate_series(3,lim) n
 union all select 'smallest:'||n,5,'Hvilket tall er minst?',n,null,format('%s er minst.',n),'smallest'
 from bounds cross join lateral generate_series(0,lim-3) n where _level>=6
 union all select 'pattern:'||a||':'||s,6,format('%s, %s, ?, %s',a,a+s,a+3*s),a+2*s,null,format('Vi teller %s om gangen: %s, %s, %s, %s.',s,a,a+s,a+2*s,a+3*s),'number'
 from bounds cross join lateral generate_series(1,case when _level<=6 then 1 when _level=7 then 2 else 5 end) s cross join lateral generate_series(0,least(lim-3*s,20)) a
 union all select 'back:'||a||':'||s,6,format('%s, %s, ?, %s',a+3*s,a+2*s,a),a+s,null,format('Vi teller %s bakover: %s, %s, %s, %s.',s,a+3*s,a+2*s,a+s,a),'number'
 from bounds cross join lateral generate_series(1,case when _level<=7 then 2 else 5 end) s cross join lateral generate_series(0,least(lim-3*s,20)) a where _level>=6
 union all select 'parity:'||n,12,case when n%2=0 then 'Hvilket tall er et partall?' else 'Hvilket tall er et oddetall?' end,n,null,
 case when n%2=0 then format('%s kan deles i to like store deler.',n) else format('%s har én til overs når vi deler i to.',n) end,'parity'
 from bounds cross join lateral generate_series(0,lim) n where _level>=6 and lim>=10
 union all select 'place:'||n,7,format('%s tiere + %s enere = ?',n/10,n%10),n,jsonb_build_object('type','place','tens',n/10,'ones',n%10),format('%s + %s = %s',n/10*10,n%10,n),'number'
 from bounds cross join lateral generate_series(10,lim) n where _level>=7
 union all select 'clock:'||h||':'||m,13,'Hva er klokka?',h*2+m,jsonb_build_object('type','clock','hour',h,'minute',m*30),
 case when m=0 then format('Klokka er %s:00.',h) else format('Halv %s (%s:30).',(array['ett','to','tre','fire','fem','seks','sju','åtte','ni','ti','elleve','tolv'])[h%12+1],h) end,'clock'
 from generate_series(1,12) h cross join generate_series(0,case when _level>=7 then 1 else 0 end) m
 union all select 'shape:'||shape,14,'Hvor mange hjørner?',corners,jsonb_build_object('type','shape','shape',shape),format('Figuren har %s hjørner.',corners),'number' from shapes
 union all select 'mul:'||a||':'||b,9,format('%s × %s = ?',a,b),a*b,null,format('%s × %s = %s',a,b,a*b),'number'
 from generate_series(2,5) a cross join generate_series(1,10) b where _advanced and _level>=8
 union all select 'div:'||a||':'||b,10,format('%s ÷ %s = ?',a*b,a),b,null,format('%s ÷ %s = %s',a*b,a,b),'number'
 from generate_series(2,5) a cross join generate_series(1,10) b where _advanced and _level>=8
$$;

create or replace function mortplash_private.learn_generate(_id uuid,_repeat integer default null)
returns void language plpgsql set search_path='' as $$
#variable_conflict use_variable
declare p mortplash_private.learn_profiles%rowtype; item record; c integer; k text; options integer[]; labels text[]; sol integer; visual jsonb; lim integer; audio text; explanation text;
begin
 select * into strict p from mortplash_private.learn_profiles where id=_id for update;
 -- Rotate selected subjects, independently of the history inside each subject.
 select x into c from unnest(array[1,2,4]) x where (x&p.categories)<>0
 order by (x<=coalesce(p.exercise_category,case when p.subject='math' then 1 when p.reverse_word then 4 else 2 end)),x limit 1;
 if c=1 then
  lim:=case p.age_level when 5 then 5 when 6 then 10 when 7 then 20 when 8 then 50 else 100 end;
  select q.* into strict item from mortplash_private.learn_math_pool(p.age_level,p.advanced_math) q
  left join mortplash_private.learn_practice_history h on h.profile_id=p.id and h.level=p.age_level and h.category=c and h.exercise_key=q.key
  where q.key is distinct from p.exercise_key or p.exercise_category is distinct from c
  order by case when h.streak=0 and (h.due_attempt<=p.attempts or h.due_at<=now()) then 0
   when h.due_attempt<=p.attempts or h.due_at<=now() then 1 when h.exercise_key is null then 2
   when h.streak=0 then 3 else 4 end,
   -- Prefer arithmetic, but mix in the other curriculum skills.
   case when h.exercise_key is null then random()*case when q.skill in (1,2,3) then .8 else 1 end else 0 end,
   h.last_attempt nulls last,random() limit 1;
  k:=item.key;sol:=item.answer;visual:=item.visual;explanation:=item.explanation;
  if item.kind='clock' then
   select array_agg(x order by random()) into options from (select sol x union all select x from (select x from generate_series(2,25) x where x<>sol and (p.age_level>=7 or x%2=0) order by random() limit 3) d) z;
   select array_agg(format('%s:%s',x/2,case when x%2=0 then '00' else '30' end) order by ord) into labels from unnest(options) with ordinality u(x,ord);
  else
   select array_agg(x order by random()) into options from (select sol x union all select x from (
     select x from generate_series(0,greatest(lim,sol+5,6)) x where x<>sol and
      case item.kind when 'largest' then x<sol when 'smallest' then x>sol and x<=lim when 'parity' then x%2<>sol%2 and x<=lim else x between greatest(0,sol-5) and greatest(least(lim,sol+5),sol,3) end
     order by random() limit 3) d) z;
  end if;
  update mortplash_private.learn_profiles set subject='math',reverse_word=false,labels=labels,question_id=gen_random_uuid(),skill=item.skill,prompt=item.prompt,options=options,answer=sol,exercise_key=k,exercise_category=c,exercise_visual=visual,exercise_explanation=explanation,exercise_audio=null,exercise_kind=item.kind,selected=null,feedback_correct=null,unlocked_now=null,retry_word=null where id=_id;
 else
  select w.* into strict item from mortplash_private.learn_words_800(p.age_level) w
  left join mortplash_private.learn_practice_history h on h.profile_id=p.id and h.level=p.age_level and h.category=c and h.exercise_key='word:'||w.ordinal
  where not(coalesce(p.exercise_category,0)=c and coalesce(p.exercise_key,'')='word:'||w.ordinal)
  order by case when h.streak=0 and (h.due_attempt<=p.attempts or h.due_at<=now()) then 0
   when h.due_attempt<=p.attempts or h.due_at<=now() then 1 when h.exercise_key is null then 2 when h.streak=0 then 3 else 4 end,
   h.last_attempt nulls last,random() limit 1;
  select array_agg(case when c=2 then en else nb end order by random()) into labels from (
    select nb,en from mortplash_private.learn_words_800(p.age_level) where ordinal=item.ordinal
    union all select nb,en from (select nb,en from mortplash_private.learn_words_800(p.age_level) where ordinal<>item.ordinal order by random() limit 3) d) z;
  sol:=array_position(labels,case when c=2 then item.en else item.nb end);
  visual:=case when item.picture is not null and random()<.6 then jsonb_build_object('type','picture','picture',item.picture) end;
  update mortplash_private.learn_profiles set subject='english',reverse_word=(c=4),question_id=gen_random_uuid(),skill=8,prompt=case when c=2 then item.nb else item.en end,options=array[1,2,3,4],labels=labels,answer=sol,exercise_key='word:'||item.ordinal,exercise_category=c,exercise_visual=visual,exercise_explanation=item.nb||' = '||item.en,exercise_audio=item.en,exercise_kind='word',selected=null,feedback_correct=null,unlocked_now=null,retry_word=null where id=_id;
 end if;
end $$;

-- Learn-only score scale: five coins per correct answer, including existing progress.
-- No table writes, no unlock or question changes, existing privileges preserved.
create or replace function mortplash_private.learn_view(_id uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('profile',jsonb_build_object('id',id,'name',name,'correct',correct_count,'attempts',attempts,'difficulty',difficulty,'avatar',avatar_id,'unlocked',mortplash_private.learn_unlocked(correct_count),'categories',categories,'age',age_level,'subject',subject,'coins',correct_count::bigint*5,'thresholds',mortplash_private.learn_thresholds(),'advanced',advanced_math,'sessionLength',session_length),
 'question',jsonb_build_object('id',question_id,'prompt',prompt,'options',options,'reverse',reverse_word,'labels',labels,'kind',exercise_kind,'visual',exercise_visual) || case when reverse_word and exercise_audio is not null then jsonb_build_object('audio',exercise_audio) else '{}'::jsonb end ||
 case when selected is not null then jsonb_build_object('selected',selected,'correct',feedback_correct,'answer',answer,'unlockedNow',unlocked_now,'explanation',exercise_explanation,'audio',exercise_audio) else '{}'::jsonb end,'session',jsonb_build_object('length',session_length,'answered',greatest(0,attempts-session_attempt_start),'correct',greatest(0,correct_count-session_correct_start)))
 from mortplash_private.learn_profiles where id=_id
$$;


create or replace function mortplash_private.learn_api(_request jsonb,_host_token text,_player_token text,_client_ip text)
returns jsonb language plpgsql set search_path='' as $$
declare action text:=_request->>'action'; now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 pid uuid; profile mortplash_private.learn_profiles%rowtype; detail jsonb;
 choice integer; new_count integer; before_count integer; new_difficulty integer; next_streak integer; advanced boolean; session_len integer;
begin
 if not exists(select 1 from mortplash_private.web_sessions where host_user='Mort1' and
 token_hash=encode(extensions.digest(coalesce(_host_token,''),'sha256'),'hex') and expires_at>now_ms)
 then return mortplash_private.error_response(403,'Learn is reserved for Mort1.');end if;
 -- Older cached clients cannot render clocks/shapes or their choice labels.
 if coalesce(_request->>'learnVersion','')<>'8' then
  return mortplash_private.error_response(409,'Oppdater Mortplash for å fortsette Learn.');end if;
 if action='learn_cards' then
  select coalesce(jsonb_agg(mortplash_private.learn_view(id)->'profile' order by lower(name)),'[]'::jsonb)
  into detail from mortplash_private.learn_profiles where enabled and featured;
  return jsonb_build_object('status',200,'data',jsonb_build_object('profiles',detail));
 end if;
 if action not in ('learn_start','learn_answer','learn_state','learn_avatar','learn_next','learn_continue') then
  return mortplash_private.error_response(400,'Unknown Learn action.');end if;
 select * into profile from mortplash_private.learn_profiles where id::text=_request->>'id' and enabled and featured for update;
 if not found then return mortplash_private.error_response(404,'Profile unavailable.');end if;
 pid:=profile.id;
 if action='learn_start' then
  if coalesce(_request->>'age','') !~ '^[5-9]$' or coalesce(_request->>'categories','') !~ '^[1-7]$' then
   return mortplash_private.error_response(400,'Select a difficulty and category.');end if;
  if (_request ? 'advanced' and jsonb_typeof(_request->'advanced') is distinct from 'boolean') or (_request ? 'sessionLength' and coalesce(_request->>'sessionLength','') not in ('0','10')) then
   return mortplash_private.error_response(400,'Invalid practice settings.');end if;
  advanced:=case when _request ? 'advanced' then (_request->>'advanced')::boolean else profile.advanced_math end;
  session_len:=case when _request ? 'sessionLength' then (_request->>'sessionLength')::integer else 0 end;
  update mortplash_private.learn_profiles set session_length=session_len,session_attempt_start=attempts,session_correct_start=correct_count where id=pid;
  if profile.exercise_key is null or profile.advanced_math<>advanced or profile.age_level<>(_request->>'age')::integer or profile.categories<>(_request->>'categories')::integer then
   update mortplash_private.learn_profiles set advanced_math=advanced,age_level=(_request->>'age')::integer,categories=(_request->>'categories')::integer,
    difficulty=1,wrong_run=0,correct_run=0,retry_word=null,feedback_correct=null where id=pid;
   perform mortplash_private.learn_generate(pid);
  elsif profile.question_id is null or profile.selected is not null then
   perform mortplash_private.learn_generate(pid);
  end if;
 elsif action='learn_continue' then
  if profile.session_length=10 and profile.attempts-profile.session_attempt_start>=10 then
   update mortplash_private.learn_profiles set session_attempt_start=attempts,session_correct_start=correct_count where id=pid;
   if profile.selected is not null then perform mortplash_private.learn_generate(pid);end if;
  end if;
 elsif action='learn_answer' and (profile.session_length=0 or profile.attempts-profile.session_attempt_start<profile.session_length) and profile.question_id::text=_request->>'questionId' and profile.selected is null then
  if jsonb_typeof(_request->'choice') is distinct from 'number' or coalesce(_request->>'choice','') !~ '^[0-9]{1,3}$' then return mortplash_private.error_response(400,'Velg et svar.');end if;
  choice:=(_request->>'choice')::integer;
  if not(choice=any(profile.options)) then return mortplash_private.error_response(400,'Velg et svar.');end if;
  -- Exact exercise history is updated only on the first accepted answer.
  if profile.exercise_key is not null then
   select h.streak into next_streak from mortplash_private.learn_practice_history h where h.profile_id=pid and h.level=profile.age_level and h.category=profile.exercise_category and h.exercise_key=profile.exercise_key;
   next_streak:=case when choice=profile.answer then least(5,coalesce(next_streak,0)+1) else 0 end;
   insert into mortplash_private.learn_practice_history(profile_id,level,category,exercise_key,streak,last_attempt,due_attempt,due_at)
   values(pid,profile.age_level,profile.exercise_category,profile.exercise_key,next_streak,profile.attempts+1,
   profile.attempts+1+case next_streak when 0 then 2 when 1 then 7 when 2 then 18 when 3 then 45 when 4 then 90 else 180 end,
   now()+case next_streak when 0 then interval '12 hours' when 1 then interval '1 day' when 2 then interval '3 days' when 3 then interval '7 days' when 4 then interval '14 days' else interval '30 days' end)
   on conflict(profile_id,level,category,exercise_key) do update set streak=excluded.streak,last_attempt=excluded.last_attempt,due_attempt=excluded.due_attempt,due_at=excluded.due_at;
  end if;
  before_count:=mortplash_private.learn_unlocked(profile.correct_count);
  new_count:=profile.correct_count+case when choice=profile.answer then 1 else 0 end;
  new_difficulty:=case when choice=profile.answer and profile.correct_run>=4 then least(3,profile.difficulty+1) when choice<>profile.answer and profile.wrong_run>=1 then greatest(1,profile.difficulty-1) else profile.difficulty end;
  update mortplash_private.learn_profiles set attempts=attempts+1,correct_count=new_count,difficulty=new_difficulty,
   correct_run=case when choice=answer and new_difficulty=difficulty then least(4,correct_run+1) else 0 end,
   wrong_run=case when choice<>answer and new_difficulty=difficulty then least(1,wrong_run+1) else 0 end,
   selected=choice,feedback_correct=(choice=answer),
   unlocked_now=case when mortplash_private.learn_unlocked(new_count)>before_count then before_count else null end
   where id=pid;
 elsif action='learn_next' and (profile.session_length=0 or profile.attempts-profile.session_attempt_start<profile.session_length) and profile.question_id::text=_request->>'questionId' and profile.selected is not null then
  perform mortplash_private.learn_generate(pid,case when not profile.feedback_correct then profile.skill else null end);
 elsif action='learn_avatar' then
  if jsonb_typeof(_request->'avatar') is distinct from 'number' or coalesce(_request->>'avatar','') !~ '^[0-9]{1,2}$' then return mortplash_private.error_response(400,'Invalid avatar.');end if;
  choice:=(_request->>'avatar')::integer;
  if choice>=mortplash_private.learn_unlocked(profile.correct_count) then return mortplash_private.error_response(403,'Denne figuren er låst.');end if;
  update mortplash_private.learn_profiles set avatar_id=choice where id=pid;
 end if;
 return jsonb_build_object('status',200,'data',mortplash_private.learn_view(pid));
end $$;

revoke all on function mortplash_private.learn_words_800(integer),mortplash_private.learn_math_pool(integer,boolean) from public,anon,authenticated;
grant execute on function mortplash_private.learn_words_800(integer),mortplash_private.learn_math_pool(integer,boolean) to service_role;
