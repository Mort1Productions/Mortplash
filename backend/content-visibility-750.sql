-- Keep the existing 384 public Quiz questions; future questions default to private.
-- The snapshot is explicit, not a blanket approval of future rows.
begin;
alter table mortplash_private.quiz_questions add column if not exists visibility text not null default 'private' check (visibility in ('private','public'));
do $migration$
declare d text; marker text; replacement text;
begin
 select pg_get_functiondef('mortplash_private.quiz_start(text)'::regprocedure) into d;
 if position('visibility=''public''' in d)=0 then
  update mortplash_private.quiz_questions set visibility='public'
  where id in (
  'closest-740-centimetres','closest-740-century-hours','closest-740-chess','closest-740-cube','closest-740-deck','closest-740-dice','closest-740-mara','closest-740-minute-year',
  'closest-740-octagon','closest-740-seconds-day','closest-740-speedlight','closest-740-week-minutes','general-1','general-10','general-11','general-12',
  'general-13','general-14','general-15','general-16','general-17','general-18','general-19','general-2',
  'general-20','general-21','general-22','general-23','general-24','general-25','general-26','general-27',
  'general-28','general-29','general-3','general-30','general-31','general-32','general-33','general-34',
  'general-35','general-36','general-37','general-38','general-39','general-4','general-40','general-41',
  'general-42','general-43','general-44','general-45','general-46','general-47','general-48','general-49',
  'general-5','general-50','general-6','general-7','general-8','general-9','t0-1','t0-2',
  't0-3','t0-4','t0-5','t0-6','t1-1','t1-2','t1-3','t1-4',
  't1-5','t1-6','t10-1','t10-2','t10-3','t10-4','t10-5','t10-6',
  't11-1','t11-2','t11-3','t11-4','t11-5','t11-6','t12-1','t12-2',
  't12-3','t12-4','t12-5','t12-6','t13-1','t13-2','t13-3','t13-4',
  't13-5','t13-6','t14-1','t14-2','t14-3','t14-4','t14-5','t14-6',
  't15-1','t15-2','t15-3','t15-4','t15-5','t15-6','t16-1','t16-2',
  't16-3','t16-4','t16-5','t16-6','t17-1','t17-2','t17-3','t17-4',
  't17-5','t17-6','t18-1','t18-2','t18-3','t18-4','t18-5','t18-6',
  't2-1','t2-2','t2-3','t2-4','t2-5','t2-6','t20-1','t20-2',
  't20-3','t20-4','t20-5','t20-6','t3-1','t3-2','t3-3','t3-4',
  't3-5','t3-6','t4-1','t4-2','t4-3','t4-4','t4-5','t4-6',
  't5-1','t5-2','t5-3','t5-4','t5-5','t5-6','t6-1','t6-2',
  't6-3','t6-4','t6-5','t6-6','t7-1','t7-2','t7-3','t7-4',
  't7-5','t7-6','t8-1','t8-2','t8-3','t8-4','t8-5','t8-6',
  't9-1','t9-2','t9-3','t9-4','t9-5','t9-6','truth-1','truth-10',
  'truth-11','truth-12','truth-13','truth-14','truth-15','truth-16','truth-17','truth-18',
  'truth-19','truth-2','truth-20','truth-21','truth-22','truth-23','truth-24','truth-25',
  'truth-26','truth-27','truth-28','truth-29','truth-3','truth-30','truth-31','truth-32',
  'truth-33','truth-34','truth-35','truth-36','truth-37','truth-38','truth-39','truth-4',
  'truth-40','truth-5','truth-6','truth-7','truth-8','truth-9','verified-721-bearskin-truth','verified-721-brazil-truth',
  'verified-721-david-general','verified-721-eevee-t5','verified-721-faroe-t20','verified-721-gagarin-general','verified-721-gps-t14','verified-721-hottest-general','verified-721-island-general','verified-721-jupiterday-t17',
  'verified-721-lego-t20','verified-721-mark-general','verified-721-marsmoons-truth','verified-721-message-t2','verified-721-octopusblue-truth','verified-721-olympus-general','verified-721-origami-general','verified-721-plans-t2',
  'verified-721-rabbit-truth','verified-721-sharkbone-truth','verified-721-siri-t14','verified-721-sodium-general','verified-721-soundwater-truth','verified-721-squirtle-t5','verified-721-ssd-t14','verified-721-ssd-truth',
  'verified-721-starry-general','verified-721-trench-general','verified-721-uranus-truth','verified-721-water-truth','verified-730-3ds','verified-730-alta','verified-730-aquaman','verified-730-bespin',
  'verified-730-bib','verified-730-butterflyfish','verified-730-capital-0','verified-730-capital-1','verified-730-capital-10','verified-730-capital-11','verified-730-capital-12','verified-730-capital-13',
  'verified-730-capital-14','verified-730-capital-15','verified-730-capital-16','verified-730-capital-17','verified-730-capital-18','verified-730-capital-19','verified-730-capital-2','verified-730-capital-20',
  'verified-730-capital-21','verified-730-capital-22','verified-730-capital-23','verified-730-capital-24','verified-730-capital-25','verified-730-capital-26','verified-730-capital-27','verified-730-capital-28',
  'verified-730-capital-29','verified-730-capital-3','verified-730-capital-30','verified-730-capital-31','verified-730-capital-32','verified-730-capital-33','verified-730-capital-34','verified-730-capital-35',
  'verified-730-capital-4','verified-730-capital-5','verified-730-capital-6','verified-730-capital-7','verified-730-capital-8','verified-730-capital-9','verified-730-colossal','verified-730-colugoglide',
  'verified-730-dragonflylenses','verified-730-ds','verified-730-dungeons','verified-730-earthtilt','verified-730-element-C','verified-730-element-Ca','verified-730-element-Cl','verified-730-element-Cu',
  'verified-730-element-Fe','verified-730-element-He','verified-730-element-I','verified-730-element-K','verified-730-element-Li','verified-730-element-Mg','verified-730-element-N','verified-730-element-O',
  'verified-730-element-P','verified-730-element-Pb','verified-730-element-Pt','verified-730-element-Si','verified-730-element-Sn','verified-730-element-U','verified-730-element-W','verified-730-element-Zn',
  'verified-730-ewok','verified-730-fawkes','verified-730-firstsite','verified-730-fjords','verified-730-flash','verified-730-foureyes','verified-730-gameboy-bundle','verified-730-gamecube',
  'verified-730-geckolick','verified-730-gringottsdragon','verified-730-griphook','verified-730-hoth','verified-730-houseelves','verified-730-jelling','verified-730-kirby','verified-730-kronborg',
  'verified-730-kujataa','verified-730-lando','verified-730-lantern','verified-730-lobot','verified-730-mars-year','verified-730-marsdiameter','verified-730-merafilm','verified-730-mercury-year',
  'verified-730-mercurymagnetic','verified-730-miitomo','verified-730-moonpluto','verified-730-n64','verified-730-naboo','verified-730-neptuneorbit','verified-730-neptuneuranus','verified-730-nes-us',
  'verified-730-reindeereyes','verified-730-ring','verified-730-rjukan','verified-730-roros','verified-730-roskilde','verified-730-saturnfloat','verified-730-snakesglide','verified-730-snape',
  'verified-730-sonic','verified-730-sonic-debut','verified-730-splatoon','verified-730-squideyes','verified-730-squirrelflight','verified-730-staircases','verified-730-stevns','verified-730-surfacegravity',
  'verified-730-switch','verified-730-tarsiereye','verified-730-tolkien-legendarium','verified-730-tolkien-pub','verified-730-tolkien-sequel','verified-730-transfiguration','verified-730-urnes','verified-730-vega',
  'verified-730-venusgravity','verified-730-venuspressure','verified-730-venusspin','verified-730-webinventor','verified-730-wicket','verified-730-wii','verified-730-wiiu','verified-730-xmascard'
  ) and category ~ '^(general|truth|closest|t([0-9]|1[0-8]|20))$';
  marker:='where category~''^t([0-9]|1[0-8]|20)$''';
  if position(marker in d)=0 then raise exception 'Quiz theme selector missing';end if;
  d:=replace(d,marker,marker||' and visibility=''public''');
  marker:='where b.category=cat';
  if position(marker in d)=0 then raise exception 'Quiz question selector missing';end if;
  d:=replace(d,marker,marker||' and b.visibility=''public''');
  marker:='where b.category=''closest''';
  if position(marker in d)=0 then raise exception 'Quiz numerical selector missing';end if;
  d:=replace(d,marker,marker||' and b.visibility=''public''');
  execute d;
 end if;
end
$migration$;
-- Editing approved content withdraws approval. Approval is a separate privileged update.
create or replace function mortplash_private.quiz_content_review() returns trigger
language plpgsql security invoker set search_path='' as $function$
begin
 if tg_op='INSERT' then
  if new.visibility='public' and new.category !~ '^(general|truth|closest|t([0-9]|1[0-8]|20)) is distinct from (old.id,old.category,old.en,old.nb,old.correct) then
  if exists(select 1 from mortplash_private.quiz_schedule s join mortplash_private.rooms r on r.code=s.room_code where s.question_id=old.id and r.phase not in ('lobby','finished')) then
   raise exception 'Cannot edit a question in an active game';
  end if;
  new.visibility:='private';
 end if;
 if new.visibility='public' and new.category !~ '^(general|truth|closest|t([0-9]|1[0-8]|20))$' then
  raise exception 'Internal category cannot be public';
 end if;
 if old.visibility='public' and new.visibility='private' and exists(select 1 from mortplash_private.quiz_schedule s join mortplash_private.rooms r on r.code=s.room_code where s.question_id=old.id and r.phase not in ('lobby','finished')) then
  raise exception 'Cannot withdraw a question in an active game';
 end if;
 return new;
end
$function$;
revoke all on function mortplash_private.quiz_content_review() from public,anon,authenticated;
drop trigger if exists quiz_content_review on mortplash_private.quiz_questions;
create trigger quiz_content_review before insert or update on mortplash_private.quiz_questions for each row execute function mortplash_private.quiz_content_review();
do $check$ begin if (select count(*) from mortplash_private.quiz_questions where visibility='public')<>384 then raise exception 'Existing Quiz bank must remain complete'; end if; end $check$;
commit;
 then raise exception 'Internal category cannot be public';end if;
  return new;
 end if;
 if (new.id,new.category,new.en,new.nb,new.correct) is distinct from (old.id,old.category,old.en,old.nb,old.correct) then
  if exists(select 1 from mortplash_private.quiz_schedule s join mortplash_private.rooms r on r.code=s.room_code where s.question_id=old.id and r.phase not in ('lobby','finished')) then
   raise exception 'Cannot edit a question in an active game';
  end if;
  new.visibility:='private';
 end if;
 if new.visibility='public' and new.category !~ '^(general|truth|closest|t([0-9]|1[0-8]|20))$' then
  raise exception 'Internal category cannot be public';
 end if;
 if old.visibility='public' and new.visibility='private' and exists(select 1 from mortplash_private.quiz_schedule s join mortplash_private.rooms r on r.code=s.room_code where s.question_id=old.id and r.phase not in ('lobby','finished')) then
  raise exception 'Cannot withdraw a question in an active game';
 end if;
 return new;
end
$function$;
revoke all on function mortplash_private.quiz_content_review() from public,anon,authenticated;
drop trigger if exists quiz_content_review on mortplash_private.quiz_questions;
create trigger quiz_content_review before update on mortplash_private.quiz_questions for each row execute function mortplash_private.quiz_content_review();
commit;
