-- Learn 8.1: illustrated Norwegian reading and individual practice filters.
-- Additive migration, no resets of scores, avatars, history, or multiplayer state.
alter table mortplash_private.learn_profiles
 add column if not exists math_skills integer[] not null default array[1,2,3,5,6,7,9,10,11,12,13,14],
 add column if not exists reading_skills integer[] not null default array[1,2,3,4],
 add column if not exists option_pictures text[];
alter table mortplash_private.learn_profiles drop constraint if exists learn_profiles_categories_check;
alter table mortplash_private.learn_profiles add constraint learn_profiles_categories_check check(categories between 1 and 15);
alter table mortplash_private.learn_profiles drop constraint if exists learn_profiles_subject_check;
alter table mortplash_private.learn_profiles add constraint learn_profiles_subject_check check(subject in ('math','english','norwegian'));
alter table mortplash_private.learn_practice_history drop constraint if exists learn_practice_history_category_check;
alter table mortplash_private.learn_practice_history add constraint learn_practice_history_category_check check(category in (1,2,4,8));
create or replace function mortplash_private.learn_picture_words(_level integer)
returns table(ordinal integer,nb text,en text,picture text)
language sql immutable set search_path='' as $$
 select v.ordinal,v.nb,v.en,v.picture from (values
 (5,1,'is','ice cream','soft_ice_cream'),
 (5,2,'sol','sun','sun'),
 (5,3,'bil','car','automobile'),
 (5,4,'hus','house','house'),
 (5,5,'mus','mouse','mouse'),
 (5,6,'ku','cow','cow'),
 (5,7,'egg','egg','egg'),
 (5,8,'sko','shoe','running_shoe'),
 (5,9,'bok','book','closed_book'),
 (5,10,'ost','cheese','cheese_wedge'),
 (5,11,'tog','train','train'),
 (5,12,'båt','boat','sailboat'),
 (5,13,'fly','plane','airplane'),
 (5,14,'måne','moon','crescent_moon'),
 (5,15,'katt','cat','cat'),
 (5,16,'hund','dog','dog'),
 (5,17,'fisk','fish','fish'),
 (5,18,'hest','horse','horse'),
 (5,19,'eple','apple','red_apple'),
 (5,20,'ball','ball','soccer_ball'),
 (5,21,'tre','tree','deciduous_tree'),
 (5,22,'snø','snow','snowflake'),
 (5,23,'seng','bed','bed'),
 (5,24,'saks','scissors','scissors'),
 (5,25,'dør','door','door'),
 (5,26,'stol','chair','chair'),
 (5,27,'melk','milk','glass_of_milk'),
 (5,28,'brød','bread','bread'),
 (5,29,'buss','bus','bus'),
 (5,30,'rev','fox','fox'),
 (5,31,'and','duck','duck'),
 (5,32,'bie','bee','honeybee'),
 (5,33,'sau','sheep','ewe'),
 (5,34,'gris','pig','pig'),
 (5,35,'ugle','owl','owl'),
 (5,36,'skje','spoon','spoon'),
 (6,37,'banan','banana','banana'),
 (6,38,'pære','pear','pear'),
 (6,39,'sitron','lemon','lemon'),
 (6,40,'drue','grape','grapes'),
 (6,41,'gulrot','carrot','carrot'),
 (6,42,'potet','potato','potato'),
 (6,43,'tomat','tomato','tomato'),
 (6,44,'kanin','rabbit','rabbit'),
 (6,45,'frosk','frog','frog'),
 (6,46,'panda','panda','panda'),
 (6,47,'tiger','tiger','tiger'),
 (6,48,'løve','lion','lion'),
 (6,49,'sebra','zebra','zebra'),
 (6,50,'bjørn','bear','bear'),
 (6,51,'ape','monkey','monkey'),
 (6,52,'hai','shark','shark'),
 (6,53,'hval','whale','spouting_whale'),
 (6,54,'snegle','snail','snail'),
 (6,55,'krabbe','crab','crab'),
 (6,56,'slange','snake','snake'),
 (6,57,'hatt','hat','top_hat'),
 (6,58,'kopp','cup','hot_beverage'),
 (6,59,'kake','cake','birthday_cake'),
 (6,60,'nøkkel','key','key'),
 (6,61,'klokke','clock','alarm_clock'),
 (6,62,'lyspære','light bulb','light_bulb'),
 (6,63,'pose','bag','shopping_bags'),
 (6,64,'blad','leaf','leaf_fluttering_in_wind'),
 (6,65,'stjerne','star','star'),
 (6,66,'blomst','flower','blossom'),
 (6,67,'fugl','bird','bird'),
 (6,68,'regn','rain','cloud_with_rain'),
 (6,69,'skål','bowl','bowl_with_spoon'),
 (6,70,'sopp','mushroom','mushroom'),
 (6,71,'vindu','window','window'),
 (6,72,'stein','rock','rock'),
 (7,73,'blyant','pencil','pencil'),
 (7,74,'pensel','paintbrush','paintbrush'),
 (7,75,'papir','paper','page_facing_up'),
 (7,76,'linjal','ruler','straight_ruler'),
 (7,77,'ryggsekk','backpack','backpack'),
 (7,78,'sykkel','bicycle','bicycle'),
 (7,79,'paraply','umbrella','umbrella'),
 (7,80,'kjole','dress','dress'),
 (7,81,'sokker','socks','socks'),
 (7,82,'bukser','trousers','jeans'),
 (7,83,'hanske','glove','gloves'),
 (7,84,'skjerf','scarf','scarf'),
 (7,85,'jakke','jacket','coat'),
 (7,86,'briller','glasses','glasses'),
 (7,87,'telefon','phone','mobile_phone'),
 (7,88,'kamera','camera','camera'),
 (7,89,'batteri','battery','battery'),
 (7,90,'gitar','guitar','guitar'),
 (7,91,'tromme','drum','drum'),
 (7,92,'fiolin','violin','violin'),
 (7,93,'elefant','elephant','elephant'),
 (7,94,'sjiraff','giraffe','giraffe'),
 (7,95,'kamel','camel','camel'),
 (7,96,'pingvin','penguin','penguin'),
 (7,97,'delfin','dolphin','dolphin'),
 (7,98,'hamster','hamster','hamster'),
 (7,99,'pinnsvin','hedgehog','hedgehog'),
 (7,100,'papegøye','parrot','parrot'),
 (7,101,'flamingo','flamingo','flamingo'),
 (7,102,'kenguru','kangaroo','kangaroo'),
 (7,103,'ananas','pineapple','pineapple'),
 (7,104,'appelsin','orange','tangerine'),
 (7,105,'jordbær','strawberry','strawberry'),
 (7,106,'avokado','avocado','avocado'),
 (7,107,'agurk','cucumber','cucumber'),
 (7,108,'brokkoli','broccoli','broccoli'),
 (8,109,'vannmelon','watermelon','watermelon'),
 (8,110,'blåbær','blueberries','blueberries'),
 (8,111,'kokosnøtt','coconut','coconut'),
 (8,112,'popcorn','popcorn','popcorn'),
 (8,113,'hamburger','hamburger','hamburger'),
 (8,114,'pannekaker','pancakes','pancakes'),
 (8,115,'sjokolade','chocolate','chocolate_bar'),
 (8,116,'smultring','doughnut','doughnut'),
 (8,117,'kjeks','cookie','cookie'),
 (8,118,'pizza','pizza','pizza'),
 (8,119,'bestikk','cutlery','fork_and_knife'),
 (8,120,'tannbørste','toothbrush','toothbrush'),
 (8,121,'tann','tooth','tooth'),
 (8,122,'såpe','soap','soap'),
 (8,123,'bøtte','bucket','bucket'),
 (8,124,'kost','broom','broom'),
 (8,125,'svamp','sponge','sponge'),
 (8,126,'speil','mirror','mirror'),
 (8,127,'kompass','compass','compass'),
 (8,128,'kart','map','world_map'),
 (8,129,'koffert','suitcase','luggage'),
 (8,130,'hammer','hammer','hammer'),
 (8,131,'skrutrekker','screwdriver','screwdriver'),
 (8,132,'lykt','flashlight','flashlight'),
 (8,133,'rakett','rocket','rocket'),
 (8,134,'traktor','tractor','tractor'),
 (8,135,'ambulanse','ambulance','ambulance'),
 (8,136,'brannbil','fire engine','fire_engine'),
 (8,137,'politibil','police car','police_car'),
 (8,138,'helikopter','helicopter','helicopter'),
 (8,139,'rullebrett','skateboard','skateboard'),
 (8,140,'sparkesykkel','scooter','kick_scooter'),
 (8,141,'snømann','snowman','snowman'),
 (8,142,'regnbue','rainbow','rainbow'),
 (8,143,'vulkan','volcano','volcano'),
 (8,144,'kaktus','cactus','cactus'),
 (9,145,'sommerfugl','butterfly','butterfly'),
 (9,146,'marihøne','ladybug','lady_beetle'),
 (9,147,'edderkopp','spider','spider'),
 (9,148,'skilpadde','turtle','turtle'),
 (9,149,'krokodille','crocodile','crocodile'),
 (9,150,'flodhest','hippopotamus','hippopotamus'),
 (9,151,'blekksprut','octopus','octopus'),
 (9,152,'neshorn','rhinoceros','rhinoceros'),
 (9,153,'siriss','cricket','cricket'),
 (9,154,'flaggermus','bat','bat'),
 (9,155,'peanøtter','peanuts','peanuts'),
 (9,156,'aubergine','eggplant','eggplant'),
 (9,157,'gresskar','pumpkin','jack-o-lantern'),
 (9,158,'solsikke','sunflower','sunflower'),
 (9,159,'juletre','Christmas tree','christmas_tree'),
 (9,160,'palmetre','palm tree','palm_tree'),
 (9,161,'sandwich','sandwich','sandwich'),
 (9,162,'mikroskop','microscope','microscope'),
 (9,163,'teleskop','telescope','telescope'),
 (9,164,'termometer','thermometer','thermometer'),
 (9,165,'magnet','magnet','magnet'),
 (9,166,'timeglass','hourglass','hourglass_done'),
 (9,167,'kalender','calendar','calendar'),
 (9,168,'forstørrelsesglass','magnifying glass','magnifying_glass_tilted_left'),
 (9,169,'postkasse','mailbox','closed_mailbox_with_raised_flag'),
 (9,170,'fjell','mountain','mountain'),
 (9,171,'hodetelefoner','headphones','headphone'),
 (9,172,'datamaskin','computer','laptop'),
 (9,173,'vekt','scale','balance_scale'),
 (9,174,'trompet','trumpet','trumpet'),
 (9,175,'trekkspill','accordion','accordion'),
 (9,176,'basketball','basketball','basketball'),
 (9,177,'tennisball','tennis ball','tennis'),
 (9,178,'sukkertøy','candy','candy'),
 (9,179,'karusell','carousel','carousel_horse')
 ) v(level,ordinal,nb,en,picture) where v.level=_level
$$;
-- Keep all established English words, exact practice identities and history.
-- Available pictures are matched by Norwegian word, not array position.
create or replace function mortplash_private.learn_picture_for_word(_word text)
returns text language sql immutable set search_path='' as $$
 select w.picture from generate_series(5,9) l cross join lateral mortplash_private.learn_picture_words(l) w
 where w.nb=_word or (_word='et tre' and w.nb='tre') limit 1
$$;
create or replace function mortplash_private.learn_generate(_id uuid,_repeat integer default null)
returns void language plpgsql set search_path='' as $$
#variable_conflict use_variable
declare p mortplash_private.learn_profiles%rowtype; item record; c integer; k text; options integer[]; labels text[]; sol integer; visual jsonb; lim integer; audio text; explanation text; pictures text[]; reading_kind integer; clue text;
begin
 select * into strict p from mortplash_private.learn_profiles where id=_id for update;
 -- Rotate selected subjects, independently of the history inside each subject.
 select x into c from unnest(array[1,2,4,8]) x where (x&p.categories)<>0
 order by (x<=coalesce(p.exercise_category,case when p.subject='math' then 1 when p.reverse_word then 4 else 2 end)),x limit 1;
 if c=1 then
  lim:=case p.age_level when 5 then 5 when 6 then 10 when 7 then 20 when 8 then 50 else 100 end;
  select q.* into strict item from mortplash_private.learn_math_pool(p.age_level,p.advanced_math) q
  left join mortplash_private.learn_practice_history h on h.profile_id=p.id and h.level=p.age_level and h.category=c and h.exercise_key=q.key
  where q.skill=any(p.math_skills)
  order by (q.key is not distinct from p.exercise_key and p.exercise_category=c) nulls last,case when h.streak=0 and (h.due_attempt<=p.attempts or h.due_at<=now()) then 0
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
  update mortplash_private.learn_profiles set subject='math',reverse_word=false,labels=labels,question_id=gen_random_uuid(),skill=item.skill,prompt=item.prompt,options=options,answer=sol,exercise_key=k,exercise_category=c,exercise_visual=visual,exercise_explanation=explanation,exercise_audio=null,option_pictures=null,exercise_kind=item.kind,selected=null,feedback_correct=null,unlocked_now=null,retry_word=null where id=_id;
 elsif c=8 then
  -- Four reading formats, all tied to the same curated vocabulary band.
  select w.*,s as reading_kind into strict item from mortplash_private.learn_picture_words(p.age_level) w
   cross join unnest(p.reading_skills) s
   left join mortplash_private.learn_practice_history h on h.profile_id=p.id and h.level=p.age_level and h.category=c and h.exercise_key='reading:'||s||':'||w.ordinal
   where s between 1 and 4 and (p.age_level>=7 or s<>4)
   order by (p.exercise_category=c and p.exercise_key='reading:'||s||':'||w.ordinal),
    case when h.streak=0 and (h.due_attempt<=p.attempts or h.due_at<=now()) then 0
       when h.due_attempt<=p.attempts or h.due_at<=now() then 1 when h.exercise_key is null then 2 when h.streak=0 then 3 else 4 end,
    h.last_attempt nulls last,random() limit 1;
  reading_kind:=item.reading_kind;
  if reading_kind in (1,2,4) then
    select array_agg(z.nb order by z.r),array_agg(z.picture order by z.r) into labels,pictures from (
      select nb,picture,random() r from mortplash_private.learn_picture_words(p.age_level) where ordinal=item.ordinal
      union all select nb,picture,random() from (select nb,picture from mortplash_private.learn_picture_words(p.age_level) where ordinal<>item.ordinal order by random() limit 3) d) z;
    sol:=array_position(labels,item.nb);
    if reading_kind=1 then
      clue:='Hvilket ord passer?'; visual:=jsonb_build_object('type','picture','picture',item.picture);pictures:=null;
    else
      clue:=case when reading_kind=4 then 'Finn bildet av: '||item.nb else item.nb end;
      visual:=null;
    end if;
  else
    -- Choose the initial letter of an illustrated word; other letters cannot
    -- produce a second accepted answer for the pictured object.
    clue:='_'||substring(item.nb from 2);
    select array_agg(x order by random()) into labels from (
      select left(item.nb,1) x union all select x from (select x from unnest(array['a','b','d','e','f','g','h','i','j','k','l','m','n','o','p','r','s','t','u','v','y','ø','å']) x where x<>left(item.nb,1) order by random() limit 3) d) z;
    sol:=array_position(labels,left(item.nb,1));visual:=jsonb_build_object('type','picture','picture',item.picture);pictures:=null;
  end if;
  update mortplash_private.learn_profiles set subject='norwegian',reverse_word=false,question_id=gen_random_uuid(),skill=reading_kind,prompt=clue,options=array[1,2,3,4],labels=labels,answer=sol,exercise_key='reading:'||reading_kind||':'||item.ordinal,exercise_category=c,exercise_visual=visual,exercise_explanation='Riktig ord: '||item.nb,exercise_audio=null,option_pictures=pictures,exercise_kind=case reading_kind when 1 then 'reading_image' when 2 then 'reading_word' when 3 then 'reading_missing' else 'reading_sentence' end,selected=null,feedback_correct=null,unlocked_now=null,retry_word=null where id=_id;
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
  visual:=case when random()<.6 and coalesce(mortplash_private.learn_picture_for_word(item.nb),case when item.picture in ('red','blue','yellow','green','black','white') then item.picture end) is not null then jsonb_build_object('type','picture','picture',coalesce(mortplash_private.learn_picture_for_word(item.nb),item.picture)) end;
  update mortplash_private.learn_profiles set subject='english',reverse_word=(c=4),question_id=gen_random_uuid(),skill=8,prompt=case when c=2 then item.nb else item.en end,options=array[1,2,3,4],labels=labels,answer=sol,exercise_key='word:'||item.ordinal,exercise_category=c,exercise_visual=visual,exercise_explanation=item.nb||' = '||item.en,exercise_audio=null,option_pictures=null,exercise_kind='word',selected=null,feedback_correct=null,unlocked_now=null,retry_word=null where id=_id;
 end if;
end $$;

create or replace function mortplash_private.learn_view(_id uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('profile',jsonb_build_object('id',id,'name',name,'correct',correct_count,'attempts',attempts,'difficulty',difficulty,'avatar',avatar_id,'unlocked',mortplash_private.learn_unlocked(correct_count),'categories',categories,'age',age_level,'subject',subject,'coins',correct_count::bigint*5,'thresholds',mortplash_private.learn_thresholds(),'advanced',advanced_math,'sessionLength',session_length,'mathSkills',math_skills,'readingSkills',reading_skills),
 'question',jsonb_build_object('id',question_id,'prompt',prompt,'options',options,'reverse',reverse_word,'labels',labels,'kind',exercise_kind,'visual',exercise_visual,'optionPictures',option_pictures) ||
 case when selected is not null then jsonb_build_object('selected',selected,'correct',feedback_correct,'answer',answer,'unlockedNow',unlocked_now,'explanation',exercise_explanation) else '{}'::jsonb end,'session',jsonb_build_object('length',session_length,'answered',greatest(0,attempts-session_attempt_start),'correct',greatest(0,correct_count-session_correct_start)))
 from mortplash_private.learn_profiles where id=_id
$$;


create or replace function mortplash_private.learn_api(_request jsonb,_host_token text,_player_token text,_client_ip text)
returns jsonb language plpgsql set search_path='' as $$
declare action text:=_request->>'action'; now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 pid uuid; profile mortplash_private.learn_profiles%rowtype; detail jsonb;
 choice integer; new_count integer; before_count integer; new_difficulty integer; next_streak integer; advanced boolean; session_len integer; chosen_math integer[]; chosen_reading integer[]; chosen_mask integer; chosen_age integer;
begin
 if not exists(select 1 from mortplash_private.web_sessions where host_user='Mort1' and
 token_hash=encode(extensions.digest(coalesce(_host_token,''),'sha256'),'hex') and expires_at>now_ms)
 then return mortplash_private.error_response(403,'Learn is reserved for Mort1.');end if;
 -- Older cached clients cannot render clocks/shapes or their choice labels.
 if coalesce(_request->>'learnVersion','')<>'9' then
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
  if coalesce(_request->>'age','') !~ '^[5-9]$' or coalesce(_request->>'categories','') !~ '^([1-9]|1[0-5])$' then
   return mortplash_private.error_response(400,'Select a difficulty and category.');end if;
  if (_request ? 'advanced' and jsonb_typeof(_request->'advanced') is distinct from 'boolean') or (_request ? 'sessionLength' and coalesce(_request->>'sessionLength','') not in ('0','10')) then
   return mortplash_private.error_response(400,'Invalid practice settings.');end if;
  advanced:=case when _request ? 'advanced' then (_request->>'advanced')::boolean else profile.advanced_math end;
  session_len:=case when _request ? 'sessionLength' then (_request->>'sessionLength')::integer else 0 end;
  chosen_mask:=(_request->>'categories')::integer;chosen_age:=(_request->>'age')::integer;
  if (_request ? 'mathSkills' and jsonb_typeof(_request->'mathSkills') is distinct from 'array') or (_request ? 'readingSkills' and jsonb_typeof(_request->'readingSkills') is distinct from 'array') then
   return mortplash_private.error_response(400,'Invalid exercise settings.');end if;
  if _request ? 'mathSkills' then
   if exists(select 1 from jsonb_array_elements(_request->'mathSkills') v where jsonb_typeof(v)<>'number' or v::text not in ('1','2','3','5','6','7','9','10','11','12','13','14')) then return mortplash_private.error_response(400,'Invalid maths skills.');end if;
   select array_agg(distinct v::integer order by v::integer) into chosen_math from jsonb_array_elements_text(_request->'mathSkills') v;
  else chosen_math:=profile.math_skills;end if;
  if _request ? 'readingSkills' then
   if exists(select 1 from jsonb_array_elements(_request->'readingSkills') v where jsonb_typeof(v)<>'number' or v::text not in ('1','2','3','4')) then return mortplash_private.error_response(400,'Invalid reading skills.');end if;
   select array_agg(distinct v::integer order by v::integer) into chosen_reading from jsonb_array_elements_text(_request->'readingSkills') v;
  else chosen_reading:=profile.reading_skills;end if;
  chosen_math:=coalesce(chosen_math,array[]::integer[]);chosen_reading:=coalesce(chosen_reading,array[]::integer[]);
  if (chosen_mask&1)<>0 and not exists(select 1 from mortplash_private.learn_math_pool(chosen_age,advanced) where skill=any(chosen_math)) then return mortplash_private.error_response(400,'Choose at least one available maths exercise.');end if;
  if (chosen_mask&8)<>0 and not exists(select 1 from unnest(chosen_reading) s where s<>4 or chosen_age>=7) then return mortplash_private.error_response(400,'Choose at least one available reading exercise.');end if;
  update mortplash_private.learn_profiles set session_length=session_len,session_attempt_start=attempts,session_correct_start=correct_count where id=pid;
  if profile.exercise_key is null or profile.exercise_audio is not null or profile.math_skills is distinct from chosen_math or profile.reading_skills is distinct from chosen_reading or profile.advanced_math<>advanced or profile.age_level<>(_request->>'age')::integer or profile.categories<>(_request->>'categories')::integer then
   update mortplash_private.learn_profiles set math_skills=chosen_math,reading_skills=chosen_reading,advanced_math=advanced,age_level=(_request->>'age')::integer,categories=(_request->>'categories')::integer,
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


revoke all on function mortplash_private.learn_picture_words(integer),mortplash_private.learn_picture_for_word(text) from public,anon,authenticated;
grant execute on function mortplash_private.learn_picture_words(integer),mortplash_private.learn_picture_for_word(text) to service_role;
