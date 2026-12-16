-- Staged only. Populate exclusively from reviewed bilingual True/False records.
begin;
create table if not exists mortplash_private.quiz_gamble_catalog_760(
 question_id text primary key references mortplash_private.quiz_questions(id) on delete cascade,
 difficulty text not null check(difficulty in ('medium','hard')),
 category_en text not null check(char_length(trim(category_en)) between 1 and 80),
 category_nb text not null check(char_length(trim(category_nb)) between 1 and 80),
 enabled boolean not null default false
);
alter table mortplash_private.quiz_gamble_catalog_760 enable row level security;
revoke all on mortplash_private.quiz_gamble_catalog_760 from public,anon,authenticated,service_role;
grant select,insert,update on mortplash_private.quiz_gamble_catalog_760 to service_role;
do $patch$
declare target text;definition text;old_text text;new_text text;
begin
 target:='mortplash_private.quiz_start(text)';
 old_text:=$old$closest_id text;closest_ord integer;$old$;
 new_text:=$new$closest_id text;closest_ord integer;gamble_id text;gamble_category jsonb;gamble_preferred text;$new$;
 select pg_get_functiondef(target::regprocedure) into definition;
 if strpos(definition,new_text)=0 then
  if (length(definition)-length(replace(definition,old_text,'')))/length(old_text)<>1 then raise exception 'Gamble anchor changed: %',target;end if;
  execute replace(definition,old_text,new_text);
 end if;
 target:='mortplash_private.quiz_start(text)';
 old_text:=$old$if mods?'gamble' then specials:=specials||jsonb_build_object('15','gamble');end if;$old$;
 new_text:=$new$if mods?'gamble' then
  gamble_preferred:=case when random()<0.7 then 'hard' else 'medium' end;
  select b.id,jsonb_build_object('en',g.category_en,'nb',g.category_nb) into gamble_id,gamble_category
  from mortplash_private.quiz_gamble_catalog_760 g join mortplash_private.quiz_questions b on b.id=g.question_id
  left join mortplash_private.question_history h on h.host_user=host_name and h.pool='quiz' and h.item_key=mortplash_private.rotation_key(b.en->>'question')
  where g.enabled and b.visibility='public' and b.category='truth' and jsonb_array_length(b.en->'options')=2 and jsonb_array_length(b.nb->'options')=2
   and not exists(select 1 from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions used on used.id=s.question_id where s.room_code=_code and s.ordinal<>15 and mortplash_private.rotation_key(used.en->>'question')=mortplash_private.rotation_key(b.en->>'question'))
  order by (g.difficulty=gamble_preferred) desc,
    exists(select 1 from mortplash_private.quiz_schedule s join mortplash_private.quiz_questions used on used.id=s.question_id join mortplash_private.rooms other on other.code=s.room_code
      where other.host_user=host_name and other.code<>_code and other.game_mode='quiz' and other.phase not in ('lobby','finished') and mortplash_private.rotation_key(used.en->>'question')=mortplash_private.rotation_key(b.en->>'question')),
    h.last_seen_at nulls first,random() limit 1;
  -- Preserve the existing final question if the editorial catalogue is not ready.
  -- Never activate draft content or make a room unstartable because of an empty catalogue.
  if gamble_id is not null then
   update mortplash_private.quiz_schedule set question_id=gamble_id,option_order=array[0,1] where room_code=_code and ordinal=15;
  end if;
  specials:=specials||jsonb_build_object('15','gamble');
 end if;$new$;
 select pg_get_functiondef(target::regprocedure) into definition;
 if strpos(definition,new_text)=0 then
  if (length(definition)-length(replace(definition,old_text,'')))/length(old_text)<>1 then raise exception 'Gamble anchor changed: %',target;end if;
  execute replace(definition,old_text,new_text);
 end if;
 target:='mortplash_private.quiz_start(text)';
 old_text:=$old$'specials',specials,'wagers','{}'::jsonb)$old$;
 new_text:=$new$'specials',specials,'wagers','{}'::jsonb,'gambleCategory',gamble_category)$new$;
 select pg_get_functiondef(target::regprocedure) into definition;
 if strpos(definition,new_text)=0 then
  if (length(definition)-length(replace(definition,old_text,'')))/length(old_text)<>1 then raise exception 'Gamble anchor changed: %',target;end if;
  execute replace(definition,old_text,new_text);
 end if;
 target:='mortplash_private.quiz_state(text,text,text,boolean)';
 old_text:=$old$'ordinal',15,'kind','gamble','options','[]'::jsonb$old$;
 new_text:=$new$'ordinal',15,'kind','gamble','gambleCategory',coalesce(r.remix_data->'gambleCategory'->>(case when r.question_language='nb' then 'nb' else 'en' end),case when r.question_language='nb' then 'Sant eller usant' else 'True or False' end),'options','[]'::jsonb$new$;
 select pg_get_functiondef(target::regprocedure) into definition;
 if strpos(definition,new_text)=0 then
  if (length(definition)-length(replace(definition,old_text,'')))/length(old_text)<>1 then raise exception 'Gamble anchor changed: %',target;end if;
  execute replace(definition,old_text,new_text);
 end if;
end
$patch$;
commit;
