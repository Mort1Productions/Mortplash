-- Five distinct, reviewed vocabulary bands. No table changes or progress resets.
-- The saved slider level (5–9) selects one band in either direction.
create or replace function mortplash_private.learn_vocabulary(_level integer)
returns table (ordinal integer, nb text, en text)
language sql immutable set search_path='' as $$
 select v.ordinal,v.nb,v.en from (values
  (5,1,'katt','cat'),
  (5,2,'hund','dog'),
  (5,3,'sol','sun'),
  (5,4,'fisk','fish'),
  (5,5,'bil','car'),
  (5,6,'hus','house'),
  (5,7,'rød','red'),
  (5,8,'blå','blue'),
  (5,9,'ku','cow'),
  (5,10,'egg','egg'),
  (5,11,'sko','shoe'),
  (5,12,'ball','ball'),
  (5,13,'melk','milk'),
  (5,14,'fugl','bird'),
  (5,15,'bok','book'),
  (5,16,'eple','apple'),
  (5,17,'hest','horse'),
  (5,18,'gul','yellow'),
  (5,19,'seng','bed'),
  (5,20,'mus','mouse'),
  (5,21,'and','duck'),
  (5,22,'grønn','green'),
  (5,23,'vann','water'),
  (5,24,'tre','tree'),
  (5,25,'stjerne','star'),
  (5,26,'svart','black'),
  (5,27,'hvit','white'),
  (5,28,'nese','nose'),
  (5,29,'øye','eye'),
  (5,30,'hånd','hand'),
  (6,1,'skole','school'),
  (6,2,'vindu','window'),
  (6,3,'stol','chair'),
  (6,4,'blyant','pencil'),
  (6,5,'hode','head'),
  (6,6,'kanin','rabbit'),
  (6,7,'brød','bread'),
  (6,8,'blomst','flower'),
  (6,9,'stor','big'),
  (6,10,'liten','small'),
  (6,11,'venn','friend'),
  (6,12,'regn','rain'),
  (6,13,'snø','snow'),
  (6,14,'måne','moon'),
  (6,15,'sommer','summer'),
  (6,16,'vinter','winter'),
  (6,17,'søster','sister'),
  (6,18,'bror','brother'),
  (6,19,'kjøkken','kitchen'),
  (6,20,'hage','garden'),
  (6,21,'sykkel','bicycle'),
  (6,22,'dør','door'),
  (6,23,'bord','table'),
  (6,24,'jakke','jacket'),
  (6,25,'sokk','sock'),
  (6,26,'kjole','dress'),
  (6,27,'å løpe','to run'),
  (6,28,'å hoppe','to jump'),
  (6,29,'å svømme','to swim'),
  (6,30,'å lese','to read'),
  (7,1,'frokost','breakfast'),
  (7,2,'middag','dinner'),
  (7,3,'himmel','sky'),
  (7,4,'fjell','mountain'),
  (7,5,'sommerfugl','butterfly'),
  (7,6,'jordbær','strawberry'),
  (7,7,'bibliotek','library'),
  (7,8,'skilpadde','turtle'),
  (7,9,'regnbue','rainbow'),
  (7,10,'sulten','hungry'),
  (7,11,'tørst','thirsty'),
  (7,12,'onsdag','Wednesday'),
  (7,13,'tirsdag','Tuesday'),
  (7,14,'torsdag','Thursday'),
  (7,15,'å skrive','to write'),
  (7,16,'å lytte','to listen'),
  (7,17,'å synge','to sing'),
  (7,18,'å tegne','to draw'),
  (7,19,'å finne','to find'),
  (7,20,'å glemme','to forget'),
  (7,21,'grønnsak','vegetable'),
  (7,22,'tannbørste','toothbrush'),
  (7,23,'øyeblikk','moment'),
  (7,24,'lekeplass','playground'),
  (7,25,'bursdag','birthday'),
  (7,26,'ferie','holiday'),
  (7,27,'nøkkel','key'),
  (7,28,'paraply','umbrella'),
  (7,29,'lommelykt','flashlight'),
  (7,30,'foss','waterfall'),
  (8,1,'eventyr','adventure'),
  (8,2,'å oppdage','to discover'),
  (8,3,'å undersøke','to investigate'),
  (8,4,'å huske','to remember'),
  (8,5,'å forklare','to explain'),
  (8,6,'å forestille seg','to imagine'),
  (8,7,'å beskytte','to protect'),
  (8,8,'å samle','to collect'),
  (8,9,'å dele','to share'),
  (8,10,'å velge','to choose'),
  (8,11,'forsiktig','careful'),
  (8,12,'farlig','dangerous'),
  (8,13,'vakker','beautiful'),
  (8,14,'nysgjerrig','curious'),
  (8,15,'modig','brave'),
  (8,16,'vennlig','friendly'),
  (8,17,'rolig','calm'),
  (8,18,'høflig','polite'),
  (8,19,'overrasket','surprised'),
  (8,20,'bekymret','worried'),
  (8,21,'mørke','darkness'),
  (8,22,'skygge','shadow'),
  (8,23,'torden','thunder'),
  (8,24,'lyn','lightning'),
  (8,25,'kyst','coast'),
  (8,26,'øy','island'),
  (8,27,'ørken','desert'),
  (8,28,'skog','forest'),
  (8,29,'reise','journey'),
  (8,30,'gjenstand','object'),
  (9,1,'ansvar','responsibility'),
  (9,2,'mulighet','opportunity'),
  (9,3,'tålmodighet','patience'),
  (9,4,'selvtillit','confidence'),
  (9,5,'nysgjerrighet','curiosity'),
  (9,6,'selvstendighet','independence'),
  (9,7,'forståelse','understanding'),
  (9,8,'erfaring','experience'),
  (9,9,'kunnskap','knowledge'),
  (9,10,'fantasi','imagination'),
  (9,11,'beslutning','decision'),
  (9,12,'konsekvens','consequence'),
  (9,13,'løsning','solution'),
  (9,14,'prestasjon','achievement'),
  (9,15,'samarbeid','cooperation'),
  (9,16,'enighet','agreement'),
  (9,17,'råd','advice'),
  (9,18,'forklaring','explanation'),
  (9,19,'sammenligning','comparison'),
  (9,20,'forskjell','difference'),
  (9,21,'forbedring','improvement'),
  (9,22,'miljø','environment'),
  (9,23,'utrydningstruet','endangered'),
  (9,24,'uforutsigbar','unpredictable'),
  (9,25,'pålitelig','trustworthy'),
  (9,26,'omtenksom','thoughtful'),
  (9,27,'utmattet','exhausted'),
  (9,28,'skuffet','disappointed'),
  (9,29,'besluttsom','determined'),
  (9,30,'takknemlig','grateful')
 ) v(level,ordinal,nb,en) where v.level=_level
$$;
revoke all on function mortplash_private.learn_vocabulary(integer) from public,anon,authenticated;
grant execute on function mortplash_private.learn_vocabulary(integer) to service_role;

create or replace function mortplash_private.learn_generate(_id uuid,_repeat integer default null)
returns void language plpgsql set search_path='' as $$
declare p mortplash_private.learn_profiles%rowtype; k integer; lim integer; a integer; b integer; c integer; step integer; sol integer; q text; choices integer[]; n integer; i integer; words text[]; words_tmp text[]; translations text[]; target integer;
begin
 select * into strict p from mortplash_private.learn_profiles where id=_id for update;
 select x into c from unnest(array[1,2,4]) x where (x & p.categories)<>0
 order by (x=case when p.subject='math' then 1 when p.reverse_word then 4 else 2 end), random() limit 1;
 if c<>1 then
  select array_agg(nb order by ordinal),array_agg(en order by ordinal) into words,translations
  from mortplash_private.learn_vocabulary(p.age_level);
  if c=4 then words_tmp:=words; words:=translations; translations:=words_tmp;end if;
  n:=array_length(words,1);
  select x into target from generate_series(1,n) x where words[x] is distinct from p.prompt
   order by (words[x] is not distinct from p.retry_word) desc,random() limit 1;
  select array_agg(translations[x] order by random()) into words_tmp from
   (select target x union all select x from (select x from generate_series(1,n) x where x<>target order by random() limit 3) d) choiceset;
  update mortplash_private.learn_profiles set subject='english',reverse_word=(c=4),question_id=gen_random_uuid(),skill=8,prompt=words[target],
   options=array[1,2,3,4],labels=words_tmp,answer=array_position(words_tmp,translations[target]),
   retry_word=case when p.subject='english' and p.feedback_correct=false then p.prompt end,
   selected=null,feedback_correct=null,unlocked_now=null where id=_id;
  return;
 end if;
 lim:=case p.age_level when 5 then 5 when 6 then 10 when 7 then case when p.difficulty=1 then 10 else 20 end when 8 then 50 else 100 end;
 k:=coalesce(nullif(_repeat,8),1+floor(random()*case when p.difficulty=1 then 5 when p.difficulty=2 then 6 else 7 end)::integer);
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
 update mortplash_private.learn_profiles set subject='math',reverse_word=false,labels=null,question_id=gen_random_uuid(),skill=k,prompt=q,options=choices,answer=sol,selected=null,feedback_correct=null,unlocked_now=null where id=_id;
end $$;

