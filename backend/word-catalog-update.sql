begin;
alter table mortplash_private.remix_words drop constraint if exists remix_words_category_check;
alter table mortplash_private.remix_words add constraint remix_words_category_check check(category in ('noun','verb','phrase','question'));
alter table mortplash_private.remix_words drop constraint if exists remix_words_content_check;
alter table mortplash_private.remix_words add constraint remix_words_content_check check(char_length(content) between 1 and 180);
-- Existing words remain phrases; admins explicitly choose which are game questions.

create or replace function mortplash_private.seed_word_catalog(_owner text) returns void language plpgsql security invoker set search_path='' as $$
declare v text;lang text;begin
 insert into mortplash_private.remix_settings(owner) values(_owner) on conflict do nothing;
 perform 1 from mortplash_private.remix_settings where owner=_owner for update;
 if coalesce((select config->>'catalogSeeded' from mortplash_private.remix_settings where owner=_owner),'false')='true' then return;end if;
 foreach lang in array array['nb','en'] loop
 foreach v in array array['renzo','sploshy','opel corsa','barten til Ole','Mortens venstre hånd','I can haz cheezburger?','Polish Fudge Pilots','Chubba','Chubb','humlepung','Susanne-style','sploshmallows','short shorts','verneforhud','rød melk','brohammad','brodo baggins','brozart','brohannes døperen','haribo sploshybears','pregante?','fillefrans'] loop
 insert into mortplash_private.remix_words(owner,nickname,category,language,content,status) select _owner,'Mortplash','phrase',lang,v,'accepted' where not exists(select 1 from mortplash_private.remix_words where owner=_owner and language=lang and lower(content)=lower(v));
 end loop;
 foreach v in array (case when lang='en' then array['An angry waffle.','Invisible mayonnaise.','A tiny hat.','My boss is a banana.','Just another Tuesday.','A potato with plans.','A lost rubber duck.','Free air.','An awkward squeak.','Waffles on the moon.','A nervous toaster.','Socks with ambition.'] else array['En sint vaffel.','Usynlig majones.','En bitteliten hatt.','Sjefen er en banan.','Helt vanlig tirsdag.','En potet med planer.','En bortkommen badeand.','Gratis luft.','Et pinlig knepp.','Vafler på månen.','En nervøs brødrister.','Sokker med ambisjoner.'] end) loop
 insert into mortplash_private.remix_words(owner,nickname,category,language,content,status) select _owner,'Mortplash','phrase',lang,v,'accepted' where not exists(select 1 from mortplash_private.remix_words where owner=_owner and language=lang and lower(content)=lower(v));
 end loop;end loop;
 update mortplash_private.remix_settings set config=config||'{"catalogSeeded":true}'::jsonb where owner=_owner;
end;$$;
revoke all on function mortplash_private.seed_word_catalog(text) from public,anon,authenticated;
grant execute on function mortplash_private.seed_word_catalog(text) to service_role;

do $patch$ declare d text;begin
 d:=pg_get_functiondef('mortplash_private.studio_api(jsonb,text)'::regprocedure);
 d:=replace(d,'''noun'',''verb'',''phrase''','''noun'',''verb'',''phrase'',''question''');
 d:=replace(d,'between 1 and 80','between 1 and 180');d:=replace(d,'char_length(body)>80','char_length(body)>180');d:=replace(d,'up to 80 characters','up to 180 characters');
 d:=replace(d,'content=coalesce(body,content),owner=', 'content=coalesce(body,content),category=coalesce(_request->>''category'',category),owner=');
 d:=replace(d,'ids:=_request->''ids'';', 'if _request?''category'' and coalesce(_request->>''category'','''') not in (''noun'',''verb'',''phrase'',''question'') then return mortplash_private.error_response(400,''Invalid category.'');end if; ids:=_request->''ids'';');
 d:=replace(d,'if action=''word_admin'' then','if action=''word_admin'' then perform mortplash_private.seed_word_catalog(host_name);');
 execute d;
 d:=pg_get_functiondef('mortplash_private.remix_begin(text,integer)'::regprocedure);
 d:=replace(d,' select * into r from mortplash_private.rooms where code=_code for update;', ' perform mortplash_private.seed_word_catalog((select host_user from mortplash_private.rooms where code=_code)); select * into r from mortplash_private.rooms where code=_code for update;');
 d:=replace(d,'if word is not null then prompt:=case when','if word is not null then prompt:=case when special=''question'' then word when');
 -- Question submissions must not become secret words.
 d:=replace(d,'and x->>''content''~','and x->>''category''<>''question'' and x->>''content''~');
 execute d;
 d:=pg_get_functiondef('mortplash_private.remix_bot(text)'::regprocedure);
 d:=replace(d,'where x->>''language''=r.question_language','where x->>''language''=r.question_language and x->>''category''<>''question''');
 d:=replace(d,'random()<(case when', 'random()<(case when');
 d:=replace(d,'then .8 else .4 end','then 1.0 else 1.0 end');
 d:=replace(d,'mortplash_private.bot_answer(r.question_language)', 'case when r.question_language=''nb'' then ''En Mortbot med planer.'' else ''A Mortbot with plans.'' end');
 execute d;
end;$patch$;
notify pgrst,'reload schema';
commit;
