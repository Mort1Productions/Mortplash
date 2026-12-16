-- Staged: apply AFTER question-bank-editor, Classic round-two and gamble migrations.
-- Drafts are never read by gameplay. No seed records or answer keys in this repository.
begin;
create table if not exists mortplash_private.bank_publications_760(
 bank_id text primary key references mortplash_private.question_bank_760(id),
 revision integer not null check(revision>0),
 mode text not null check(mode in ('quiz','classic')),
 pool text not null check(pool in ('general','theme','truth','finale')),
 theme_id text,
 visibility text not null check(visibility in ('public','private')),
 content jsonb not null,
 quiz_id text references mortplash_private.quiz_questions(id),
 active boolean not null default true,
 published_at timestamptz not null default clock_timestamp()
);
alter table mortplash_private.bank_publications_760 enable row level security;
revoke all on mortplash_private.bank_publications_760 from public,anon,authenticated,service_role;
grant select,insert,update on mortplash_private.bank_publications_760 to service_role;
create index if not exists bank_publications_760_select on mortplash_private.bank_publications_760(mode,pool,theme_id,active);

-- Existing schedules read immutable quiz rows by ID. Permit withdrawal of a
-- recognized bank revision from future selection without changing its content.
-- Retain the original active-game protections for every legacy question.
create or replace function mortplash_private.quiz_content_review() returns trigger
language plpgsql security invoker set search_path='' as $function$
begin
 if new.visibility='public' and new.category !~ '^(general|truth|closest|t([0-9]|1[0-8]|20))
returns jsonb language plpgsql security invoker set search_path='' as $publish$
declare b mortplash_private.question_bank_760%rowtype;p mortplash_private.bank_publications_760%rowtype;
 new_id text;cat text;theme text;v_en jsonb;v_nb jsonb;right_index integer:=0;
 action text:=req->>'action';eligible boolean:=false;label_en text;label_nb text;
begin
 if verified_host is distinct from 'Mort1' then return mortplash_private.error_response(403,'Administrator access required.');end if;
 if coalesce(req->>'revision','') !~ '^[0-9]{1,9}$' then return mortplash_private.error_response(400,'Revision required.');end if;
 perform pg_advisory_xact_lock(hashtextextended('mortplash-bank-publication-760',760));
 select * into b from mortplash_private.question_bank_760 where id=req->>'id' for update;
 if not found or b.revision<>(req->>'revision')::integer then return mortplash_private.error_response(409,'Record changed. Reload before publishing.');end if;
 select * into p from mortplash_private.bank_publications_760 where bank_id=b.id for update;
 if action='question_bank_withdraw' then
  if b.status<>'disabled' then return mortplash_private.error_response(400,'Save as disabled before withdrawing.');end if;
  if p.quiz_id is not null then
   update mortplash_private.quiz_questions set visibility='private' where id=p.quiz_id;
   update mortplash_private.quiz_gamble_catalog_760 set enabled=false where question_id=p.quiz_id;
  end if;
  update mortplash_private.bank_publications_760 set active=false where bank_id=b.id;
  return jsonb_build_object('status',200,'data',jsonb_build_object('id',b.id,'active',false));
 end if;
 if action<>'question_bank_publish' or b.status<>'reviewed' then return mortplash_private.error_response(400,'Only saved reviewed records may be published.');end if;
 if trim(coalesce(b.content#>>'{en,question}',''))='' or trim(coalesce(b.content#>>'{nb,question}',''))='' then return mortplash_private.error_response(400,'Both languages are required.');end if;
 if b.pool='theme' then
  select t.id into theme from mortplash_private.themes t where t.id=b.category or lower(t.name)=lower(b.category) order by (t.id=b.category) desc limit 1;
  if theme is null then return mortplash_private.error_response(400,'Use a valid theme ID (t0–t20) or its exact name.');end if;
  if theme='t19' and (b.visibility<>'private' or b.mode<>'classic') then return mortplash_private.error_response(400,'Private theme is Mort1 Classic only.');end if;
 end if;
 if b.mode='quiz' then
  if b.visibility<>'public' then return mortplash_private.error_response(400,'Private Quiz content cannot enter public gameplay.');end if;
  if b.difficulty='unrated' or trim(coalesce(b.content->>'source',''))='' or trim(coalesce(b.content#>>'{en,explanation}',''))='' or trim(coalesce(b.content#>>'{nb,explanation}',''))='' then return mortplash_private.error_response(400,'Reviewed source, explanations and difficulty required.');end if;
  cat:=case when b.pool='theme' then theme else b.pool end;
  if cat not in ('general','truth') and cat !~ '^t([0-9]|1[0-8]|20)$' then return mortplash_private.error_response(400,'Invalid public Quiz pool.');end if;
  eligible:=coalesce(req->>'gambleEligible','false')='true';
  label_en:=trim(coalesce(req->>'gambleCategoryEn',''));label_nb:=trim(coalesce(req->>'gambleCategoryNb',''));
  if eligible and (b.pool<>'truth' or b.difficulty not in ('medium','hard') or char_length(label_en) not between 1 and 80 or char_length(label_nb) not between 1 and 80) then return mortplash_private.error_response(400,'Gamble requires medium/hard True/False and two broad category labels.');end if;
  v_en:=jsonb_build_object('question',b.content#>>'{en,question}','options',jsonb_build_array(b.content#>>'{en,answer}')||(b.content#>'{en,alternatives}'),'explanation',b.content#>>'{en,explanation}');
  v_nb:=jsonb_build_object('question',b.content#>>'{nb,question}','options',jsonb_build_array(b.content#>>'{nb,answer}')||(b.content#>'{nb,alternatives}'),'explanation',b.content#>>'{nb,explanation}');
  if b.pool='truth' then
   v_en:=jsonb_set(v_en,'{options}','["True","False"]'::jsonb);
   v_nb:=jsonb_set(v_nb,'{options}','["Sant","Usant"]'::jsonb);
   right_index:=case when lower(b.content#>>'{en,answer}')='true' then 0 else 1 end;
  end if;
  if jsonb_array_length(v_en->'options')<>case when b.pool='truth' then 2 else 4 end or jsonb_array_length(v_nb->'options')<>jsonb_array_length(v_en->'options') then return mortplash_private.error_response(400,'Invalid Quiz option count.');end if;
  new_id:='qb760:'||b.id||':'||b.revision::text;
  -- Do not introduce an identical fact while another active question has it.
  if exists(select 1 from mortplash_private.quiz_questions q where q.visibility='public' and q.id is distinct from p.quiz_id and q.id<>new_id and mortplash_private.rotation_key(q.en->>'question')=mortplash_private.rotation_key(v_en->>'question')) then
   return mortplash_private.error_response(409,'An active Quiz question already has this wording.');
  end if;
  if exists(select 1 from mortplash_private.quiz_questions q where q.id=new_id and (q.en is distinct from v_en or q.nb is distinct from v_nb or q.category is distinct from cat or q.correct is distinct from right_index)) then
   return mortplash_private.error_response(409,'Published revision is immutable.');
  end if;
 elsif coalesce(req->>'gambleEligible','false')='true' then
  return mortplash_private.error_response(400,'Classic prompts cannot be wager questions.');
 end if;
 -- Retain every old Quiz revision for already-scheduled games. Never delete or
 -- modify its question, options, correct index or explanation.
 if p.quiz_id is not null and p.quiz_id is distinct from new_id then
  update mortplash_private.quiz_questions set visibility='private' where id=p.quiz_id;
  update mortplash_private.quiz_gamble_catalog_760 set enabled=false where question_id=p.quiz_id;
 end if;
 if b.mode='quiz' then
  insert into mortplash_private.quiz_questions(id,category,en,nb,correct,visibility)
  values(new_id,cat,v_en,v_nb,right_index,'public') on conflict(id) do update set visibility='public';
  if eligible then
   insert into mortplash_private.quiz_gamble_catalog_760(question_id,difficulty,category_en,category_nb,enabled)
   values(new_id,b.difficulty,label_en,label_nb,true)
   on conflict(question_id) do update set difficulty=excluded.difficulty,category_en=excluded.category_en,category_nb=excluded.category_nb,enabled=true;
  else update mortplash_private.quiz_gamble_catalog_760 set enabled=false where question_id=new_id;end if;
 end if;
 insert into mortplash_private.bank_publications_760(bank_id,revision,mode,pool,theme_id,visibility,content,quiz_id,active)
 values(b.id,b.revision,b.mode,b.pool,theme,b.visibility,b.content,new_id,true)
 on conflict(bank_id) do update set revision=excluded.revision,mode=excluded.mode,pool=excluded.pool,theme_id=excluded.theme_id,visibility=excluded.visibility,content=excluded.content,quiz_id=excluded.quiz_id,active=true,published_at=clock_timestamp();
 return jsonb_build_object('status',200,'data',jsonb_build_object('id',b.id,'revision',b.revision,'active',true,'gambleEligible',eligible));
end
$publish$;

-- Classic snapshots: choose an unseen stable concept ID, avoid overlap in
-- current and concurrent rooms, and let existing word/special-round logic win.
create or replace function mortplash_private.bank_classic_prompt_760(_mid uuid,_pool text,_theme text,_lang text)
returns text language plpgsql security invoker set search_path='' as $choose$
declare owner_name text;room_id text;chosen record;pool_name text;
begin
 select r.host_user,r.code into owner_name,room_id from mortplash_private.party_matchups m join mortplash_private.rooms r on r.code=m.room_code where m.id=_mid;
 if owner_name is null then return null;end if;
 pool_name:='classic_bank:'||case when _pool='theme' then _theme else _pool end;
 select p.bank_id,p.content->(case when _lang='nb' then 'nb' else 'en' end)->>'question' as prompt into chosen
 from mortplash_private.bank_publications_760 p
 left join mortplash_private.question_history h on h.host_user=owner_name and h.pool=pool_name and h.item_key=p.bank_id
 where p.active and p.mode='classic' and p.pool=_pool and (_pool<>'theme' or p.theme_id=_theme)
  and (p.visibility='public' or owner_name='Mort1')
  and not exists(select 1 from mortplash_private.party_matchups m where m.room_code=room_id and m.context->>'bankId'=p.bank_id)
 order by exists(select 1 from mortplash_private.party_matchups m join mortplash_private.rooms r on r.code=m.room_code where r.host_user=owner_name and r.code<>room_id and r.phase not in ('lobby','finished') and m.context->>'bankId'=p.bank_id),
 h.last_seen_at nulls first,random() limit 1;
 if not found then return null;end if;
 update mortplash_private.party_matchups set context=coalesce(context,'{}'::jsonb)||jsonb_build_object('bankId',chosen.bank_id,'bankPool',pool_name) where id=_mid;
 return chosen.prompt;
end
$choose$;
revoke all on function mortplash_private.bank_publish_760(jsonb,text),mortplash_private.bank_classic_prompt_760(uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function mortplash_private.bank_publish_760(jsonb,text),mortplash_private.bank_classic_prompt_760(uuid,text,text,text) to service_role;

do $patch$
declare d text;target text;a text;b text;
begin
 target:='public.mortplash_web_api(jsonb,text,text,text)';
 a:='select host_user into host_name from mortplash_private.web_sessions where token_hash=hashed_token and expires_at>now_ms;';
 b:=a||$new$
 -- mortplash-bank-publish-760
 if action in ('question_bank_publish','question_bank_withdraw') then
  return mortplash_private.bank_publish_760(_request,host_name);
 end if;$new$;
 select pg_get_functiondef(target::regprocedure) into d;
 if strpos(d,'-- mortplash-bank-publish-760')=0 then
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Publication gateway anchor changed';end if;
  execute replace(d,a,b);
 end if;
 target:='mortplash_private.remix_begin(text,integer)';
 a:=$old$if r.game_theme<>'none' and k in ('duel','all','finale','smuggle') then prompt:=coalesce(mortplash_private.rotating_theme_prompt(mid,r.game_theme,r.question_language),prompt);end if;$old$;
 b:=$new$if r.game_theme<>'none' and k in ('duel','all','finale','smuggle') then
   prompt:=coalesce(mortplash_private.bank_classic_prompt_760(mid,'theme',r.game_theme,r.question_language),mortplash_private.rotating_theme_prompt(mid,r.game_theme,r.question_language),prompt);
  elsif r.game_theme='none' and k in ('duel','all','finale','smuggle') and prompt is not distinct from (select mortplash_private.party_prompt(m.prompt_id,r.question_language,m.final) from mortplash_private.party_matchups m where m.id=mid) then
   prompt:=coalesce(mortplash_private.bank_classic_prompt_760(mid,case when k='finale' then 'finale' else 'general' end,null,r.question_language),prompt);
  end if;$new$;
 select pg_get_functiondef(target::regprocedure) into d;
 if strpos(d,b)=0 then
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Classic bank selection anchor changed';end if;
  execute replace(d,a,b);
 end if;
 target:='mortplash_private.mark_classic_questions(text,integer,boolean)';
 a:=$old$if m.context?'rotationTheme' then pool_name:='classic_theme:'||(m.context->>'rotationTheme');key_name:=m.context->>'rotationKey';$old$;
 b:=$new$if m.context?'bankId' then pool_name:=m.context->>'bankPool';key_name:=m.context->>'bankId';
  elsif m.context?'rotationTheme' then pool_name:='classic_theme:'||(m.context->>'rotationTheme');key_name:=m.context->>'rotationKey';$new$;
 select pg_get_functiondef(target::regprocedure) into d;
 if strpos(d,b)=0 then
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Classic bank rotation anchor changed';end if;
  execute replace(d,a,b);
 end if;
end
$patch$;

-- All revisions of a newly published bank concept share a single history key.
-- Legacy questions retain their original normalized-text keys.
create or replace function mortplash_private.quiz_rotation_key_760(_id text,_question text)
returns text language sql immutable security invoker set search_path='' as $key$
 select case when _id ~ '^qb760:[A-Za-z0-9][A-Za-z0-9_-]{0,95}:[1-9][0-9]*$'
  then 'bank:'||split_part(_id,':',2) else mortplash_private.rotation_key(_question) end
$key$;
revoke all on function mortplash_private.quiz_rotation_key_760(text,text) from public,anon,authenticated,service_role;
grant execute on function mortplash_private.quiz_rotation_key_760(text,text) to service_role;
do $rotation$
declare d text;target text;
begin
 target:='mortplash_private.quiz_start(text)';
 select pg_get_functiondef(target::regprocedure) into d;
 if strpos(d,'quiz_rotation_key_760')=0 then
  -- 5 live qualified references + 3 from Final Gamble, plus one unqualified theme count.
  if (length(d)-length(replace(d,$a$mortplash_private.rotation_key(b.en->>'question')$a$,'')))/length($a$mortplash_private.rotation_key(b.en->>'question')$a$)<>8 then raise exception 'Quiz rotation qualified anchor changed';end if;
  if (length(d)-length(replace(d,$a$mortplash_private.rotation_key(used.en->>'question')$a$,'')))/length($a$mortplash_private.rotation_key(used.en->>'question')$a$)<>2 then raise exception 'Gamble rotation anchor changed';end if;
  if (length(d)-length(replace(d,$a$mortplash_private.rotation_key(en->>'question')$a$,'')))/length($a$mortplash_private.rotation_key(en->>'question')$a$)<>1 then raise exception 'Quiz rotation theme anchor changed';end if;
  d:=replace(d,$a$mortplash_private.rotation_key(b.en->>'question')$a$,$b$mortplash_private.quiz_rotation_key_760(b.id,b.en->>'question')$b$);
  d:=replace(d,$a$mortplash_private.rotation_key(used.en->>'question')$a$,$b$mortplash_private.quiz_rotation_key_760(used.id,used.en->>'question')$b$);
  d:=replace(d,$a$mortplash_private.rotation_key(en->>'question')$a$,$b$mortplash_private.quiz_rotation_key_760(id,en->>'question')$b$);
  execute d;
 end if;
 target:='mortplash_private.quiz_rotation_mark()';
 select pg_get_functiondef(target::regprocedure) into d;
 if strpos(d,'quiz_rotation_key_760')=0 then
  if (length(d)-length(replace(d,$a$mortplash_private.rotation_key(b.en->>'question')$a$,'')))/length($a$mortplash_private.rotation_key(b.en->>'question')$a$)<>1 then raise exception 'Quiz history marking anchor changed';end if;
  execute replace(d,$a$mortplash_private.rotation_key(b.en->>'question')$a$,$b$mortplash_private.quiz_rotation_key_760(b.id,b.en->>'question')$b$);
 end if;
end
$rotation$;
commit;
 then
  raise exception 'Internal category cannot be public';
 end if;
 if tg_op='INSERT' then
  return new;
 end if;
 if (new.id,new.category,new.en,new.nb,new.correct) is distinct from (old.id,old.category,old.en,old.nb,old.correct) then
  if exists(select 1 from mortplash_private.quiz_schedule s join mortplash_private.rooms r on r.code=s.room_code where s.question_id=old.id and r.phase not in ('lobby','finished')) then
   raise exception 'Cannot edit a question in an active game';
  end if;
  new.visibility:='private';
 end if;
 if old.visibility='public' and new.visibility='private'
 and not (old.id ~ '^qb760:[A-Za-z0-9][A-Za-z0-9_-]{0,95}:[1-9][0-9]*(select 1 from mortplash_private.quiz_schedule s join mortplash_private.rooms r on r.code=s.room_code where s.question_id=old.id and r.phase not in ('lobby','finished')) then
  raise exception 'Cannot withdraw a question in an active game';
 end if;
 return new;
end;
$function$;
  and (new.id,new.category,new.en,new.nb,new.correct) is not distinct from (old.id,old.category,old.en,old.nb,old.correct)
  and exists(select 1 from mortplash_private.bank_publications_760 p where p.quiz_id=old.id))
 and exists(select 1 from mortplash_private.quiz_schedule s join mortplash_private.rooms r on r.code=s.room_code where s.question_id=old.id and r.phase not in ('lobby','finished')) then
  raise exception 'Cannot withdraw a question in an active game';
 end if;
 return new;
end;
$function$;

create or replace function mortplash_private.bank_publish_760(req jsonb,verified_host text)
returns jsonb language plpgsql security invoker set search_path='' as $publish$
declare b mortplash_private.question_bank_760%rowtype;p mortplash_private.bank_publications_760%rowtype;
 new_id text;cat text;theme text;v_en jsonb;v_nb jsonb;right_index integer:=0;
 action text:=req->>'action';eligible boolean:=false;label_en text;label_nb text;
begin
 if verified_host is distinct from 'Mort1' then return mortplash_private.error_response(403,'Administrator access required.');end if;
 if coalesce(req->>'revision','') !~ '^[0-9]{1,9}$' then return mortplash_private.error_response(400,'Revision required.');end if;
 perform pg_advisory_xact_lock(hashtextextended('mortplash-bank-publication-760',760));
 select * into b from mortplash_private.question_bank_760 where id=req->>'id' for update;
 if not found or b.revision<>(req->>'revision')::integer then return mortplash_private.error_response(409,'Record changed. Reload before publishing.');end if;
 select * into p from mortplash_private.bank_publications_760 where bank_id=b.id for update;
 if action='question_bank_withdraw' then
  if b.status<>'disabled' then return mortplash_private.error_response(400,'Save as disabled before withdrawing.');end if;
  if p.quiz_id is not null then
   update mortplash_private.quiz_questions set visibility='private' where id=p.quiz_id;
   update mortplash_private.quiz_gamble_catalog_760 set enabled=false where question_id=p.quiz_id;
  end if;
  update mortplash_private.bank_publications_760 set active=false where bank_id=b.id;
  return jsonb_build_object('status',200,'data',jsonb_build_object('id',b.id,'active',false));
 end if;
 if action<>'question_bank_publish' or b.status<>'reviewed' then return mortplash_private.error_response(400,'Only saved reviewed records may be published.');end if;
 if trim(coalesce(b.content#>>'{en,question}',''))='' or trim(coalesce(b.content#>>'{nb,question}',''))='' then return mortplash_private.error_response(400,'Both languages are required.');end if;
 if b.pool='theme' then
  select t.id into theme from mortplash_private.themes t where t.id=b.category or lower(t.name)=lower(b.category) order by (t.id=b.category) desc limit 1;
  if theme is null then return mortplash_private.error_response(400,'Use a valid theme ID (t0–t20) or its exact name.');end if;
  if theme='t19' and (b.visibility<>'private' or b.mode<>'classic') then return mortplash_private.error_response(400,'Private theme is Mort1 Classic only.');end if;
 end if;
 if b.mode='quiz' then
  if b.visibility<>'public' then return mortplash_private.error_response(400,'Private Quiz content cannot enter public gameplay.');end if;
  if b.difficulty='unrated' or trim(coalesce(b.content->>'source',''))='' or trim(coalesce(b.content#>>'{en,explanation}',''))='' or trim(coalesce(b.content#>>'{nb,explanation}',''))='' then return mortplash_private.error_response(400,'Reviewed source, explanations and difficulty required.');end if;
  cat:=case when b.pool='theme' then theme else b.pool end;
  if cat not in ('general','truth') and cat !~ '^t([0-9]|1[0-8]|20)$' then return mortplash_private.error_response(400,'Invalid public Quiz pool.');end if;
  eligible:=coalesce(req->>'gambleEligible','false')='true';
  label_en:=trim(coalesce(req->>'gambleCategoryEn',''));label_nb:=trim(coalesce(req->>'gambleCategoryNb',''));
  if eligible and (b.pool<>'truth' or b.difficulty not in ('medium','hard') or char_length(label_en) not between 1 and 80 or char_length(label_nb) not between 1 and 80) then return mortplash_private.error_response(400,'Gamble requires medium/hard True/False and two broad category labels.');end if;
  v_en:=jsonb_build_object('question',b.content#>>'{en,question}','options',jsonb_build_array(b.content#>>'{en,answer}')||(b.content#>'{en,alternatives}'),'explanation',b.content#>>'{en,explanation}');
  v_nb:=jsonb_build_object('question',b.content#>>'{nb,question}','options',jsonb_build_array(b.content#>>'{nb,answer}')||(b.content#>'{nb,alternatives}'),'explanation',b.content#>>'{nb,explanation}');
  if b.pool='truth' then
   v_en:=jsonb_set(v_en,'{options}','["True","False"]'::jsonb);
   v_nb:=jsonb_set(v_nb,'{options}','["Sant","Usant"]'::jsonb);
   right_index:=case when lower(b.content#>>'{en,answer}')='true' then 0 else 1 end;
  end if;
  if jsonb_array_length(v_en->'options')<>case when b.pool='truth' then 2 else 4 end or jsonb_array_length(v_nb->'options')<>jsonb_array_length(v_en->'options') then return mortplash_private.error_response(400,'Invalid Quiz option count.');end if;
  new_id:='qb760:'||b.id||':'||b.revision::text;
  -- Do not introduce an identical fact while another active question has it.
  if exists(select 1 from mortplash_private.quiz_questions q where q.visibility='public' and q.id is distinct from p.quiz_id and q.id<>new_id and mortplash_private.rotation_key(q.en->>'question')=mortplash_private.rotation_key(v_en->>'question')) then
   return mortplash_private.error_response(409,'An active Quiz question already has this wording.');
  end if;
  if exists(select 1 from mortplash_private.quiz_questions q where q.id=new_id and (q.en is distinct from v_en or q.nb is distinct from v_nb or q.category is distinct from cat or q.correct is distinct from right_index)) then
   return mortplash_private.error_response(409,'Published revision is immutable.');
  end if;
 elsif coalesce(req->>'gambleEligible','false')='true' then
  return mortplash_private.error_response(400,'Classic prompts cannot be wager questions.');
 end if;
 -- Retain every old Quiz revision for already-scheduled games. Never delete or
 -- modify its question, options, correct index or explanation.
 if p.quiz_id is not null and p.quiz_id is distinct from new_id then
  update mortplash_private.quiz_questions set visibility='private' where id=p.quiz_id;
  update mortplash_private.quiz_gamble_catalog_760 set enabled=false where question_id=p.quiz_id;
 end if;
 if b.mode='quiz' then
  insert into mortplash_private.quiz_questions(id,category,en,nb,correct,visibility)
  values(new_id,cat,v_en,v_nb,right_index,'public') on conflict(id) do update set visibility='public';
  if eligible then
   insert into mortplash_private.quiz_gamble_catalog_760(question_id,difficulty,category_en,category_nb,enabled)
   values(new_id,b.difficulty,label_en,label_nb,true)
   on conflict(question_id) do update set difficulty=excluded.difficulty,category_en=excluded.category_en,category_nb=excluded.category_nb,enabled=true;
  else update mortplash_private.quiz_gamble_catalog_760 set enabled=false where question_id=new_id;end if;
 end if;
 insert into mortplash_private.bank_publications_760(bank_id,revision,mode,pool,theme_id,visibility,content,quiz_id,active)
 values(b.id,b.revision,b.mode,b.pool,theme,b.visibility,b.content,new_id,true)
 on conflict(bank_id) do update set revision=excluded.revision,mode=excluded.mode,pool=excluded.pool,theme_id=excluded.theme_id,visibility=excluded.visibility,content=excluded.content,quiz_id=excluded.quiz_id,active=true,published_at=clock_timestamp();
 return jsonb_build_object('status',200,'data',jsonb_build_object('id',b.id,'revision',b.revision,'active',true,'gambleEligible',eligible));
end
$publish$;

-- Classic snapshots: choose an unseen stable concept ID, avoid overlap in
-- current and concurrent rooms, and let existing word/special-round logic win.
create or replace function mortplash_private.bank_classic_prompt_760(_mid uuid,_pool text,_theme text,_lang text)
returns text language plpgsql security invoker set search_path='' as $choose$
declare owner_name text;room_id text;chosen record;pool_name text;
begin
 select r.host_user,r.code into owner_name,room_id from mortplash_private.party_matchups m join mortplash_private.rooms r on r.code=m.room_code where m.id=_mid;
 if owner_name is null then return null;end if;
 pool_name:='classic_bank:'||case when _pool='theme' then _theme else _pool end;
 select p.bank_id,p.content->(case when _lang='nb' then 'nb' else 'en' end)->>'question' as prompt into chosen
 from mortplash_private.bank_publications_760 p
 left join mortplash_private.question_history h on h.host_user=owner_name and h.pool=pool_name and h.item_key=p.bank_id
 where p.active and p.mode='classic' and p.pool=_pool and (_pool<>'theme' or p.theme_id=_theme)
  and (p.visibility='public' or owner_name='Mort1')
  and not exists(select 1 from mortplash_private.party_matchups m where m.room_code=room_id and m.context->>'bankId'=p.bank_id)
 order by exists(select 1 from mortplash_private.party_matchups m join mortplash_private.rooms r on r.code=m.room_code where r.host_user=owner_name and r.code<>room_id and r.phase not in ('lobby','finished') and m.context->>'bankId'=p.bank_id),
 h.last_seen_at nulls first,random() limit 1;
 if not found then return null;end if;
 update mortplash_private.party_matchups set context=coalesce(context,'{}'::jsonb)||jsonb_build_object('bankId',chosen.bank_id,'bankPool',pool_name) where id=_mid;
 return chosen.prompt;
end
$choose$;
revoke all on function mortplash_private.bank_publish_760(jsonb,text),mortplash_private.bank_classic_prompt_760(uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function mortplash_private.bank_publish_760(jsonb,text),mortplash_private.bank_classic_prompt_760(uuid,text,text,text) to service_role;

do $patch$
declare d text;target text;a text;b text;
begin
 target:='public.mortplash_web_api(jsonb,text,text,text)';
 a:='select host_user into host_name from mortplash_private.web_sessions where token_hash=hashed_token and expires_at>now_ms;';
 b:=a||$new$
 -- mortplash-bank-publish-760
 if action in ('question_bank_publish','question_bank_withdraw') then
  return mortplash_private.bank_publish_760(_request,host_name);
 end if;$new$;
 select pg_get_functiondef(target::regprocedure) into d;
 if strpos(d,'-- mortplash-bank-publish-760')=0 then
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Publication gateway anchor changed';end if;
  execute replace(d,a,b);
 end if;
 target:='mortplash_private.remix_begin(text,integer)';
 a:=$old$if r.game_theme<>'none' and k in ('duel','all','finale','smuggle') then prompt:=coalesce(mortplash_private.rotating_theme_prompt(mid,r.game_theme,r.question_language),prompt);end if;$old$;
 b:=$new$if r.game_theme<>'none' and k in ('duel','all','finale','smuggle') then
   prompt:=coalesce(mortplash_private.bank_classic_prompt_760(mid,'theme',r.game_theme,r.question_language),mortplash_private.rotating_theme_prompt(mid,r.game_theme,r.question_language),prompt);
  elsif r.game_theme='none' and k in ('duel','all','finale','smuggle') and prompt is not distinct from (select mortplash_private.party_prompt(m.prompt_id,r.question_language,m.final) from mortplash_private.party_matchups m where m.id=mid) then
   prompt:=coalesce(mortplash_private.bank_classic_prompt_760(mid,case when k='finale' then 'finale' else 'general' end,null,r.question_language),prompt);
  end if;$new$;
 select pg_get_functiondef(target::regprocedure) into d;
 if strpos(d,b)=0 then
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Classic bank selection anchor changed';end if;
  execute replace(d,a,b);
 end if;
 target:='mortplash_private.mark_classic_questions(text,integer,boolean)';
 a:=$old$if m.context?'rotationTheme' then pool_name:='classic_theme:'||(m.context->>'rotationTheme');key_name:=m.context->>'rotationKey';$old$;
 b:=$new$if m.context?'bankId' then pool_name:=m.context->>'bankPool';key_name:=m.context->>'bankId';
  elsif m.context?'rotationTheme' then pool_name:='classic_theme:'||(m.context->>'rotationTheme');key_name:=m.context->>'rotationKey';$new$;
 select pg_get_functiondef(target::regprocedure) into d;
 if strpos(d,b)=0 then
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'Classic bank rotation anchor changed';end if;
  execute replace(d,a,b);
 end if;
end
$patch$;

-- All revisions of a newly published bank concept share a single history key.
-- Legacy questions retain their original normalized-text keys.
create or replace function mortplash_private.quiz_rotation_key_760(_id text,_question text)
returns text language sql immutable security invoker set search_path='' as $key$
 select case when _id ~ '^qb760:[A-Za-z0-9][A-Za-z0-9_-]{0,95}:[1-9][0-9]*$'
  then 'bank:'||split_part(_id,':',2) else mortplash_private.rotation_key(_question) end
$key$;
revoke all on function mortplash_private.quiz_rotation_key_760(text,text) from public,anon,authenticated,service_role;
grant execute on function mortplash_private.quiz_rotation_key_760(text,text) to service_role;
do $rotation$
declare d text;target text;
begin
 target:='mortplash_private.quiz_start(text)';
 select pg_get_functiondef(target::regprocedure) into d;
 if strpos(d,'quiz_rotation_key_760')=0 then
  -- 5 live qualified references + 3 from Final Gamble, plus one unqualified theme count.
  if (length(d)-length(replace(d,$a$mortplash_private.rotation_key(b.en->>'question')$a$,'')))/length($a$mortplash_private.rotation_key(b.en->>'question')$a$)<>8 then raise exception 'Quiz rotation qualified anchor changed';end if;
  if (length(d)-length(replace(d,$a$mortplash_private.rotation_key(used.en->>'question')$a$,'')))/length($a$mortplash_private.rotation_key(used.en->>'question')$a$)<>2 then raise exception 'Gamble rotation anchor changed';end if;
  if (length(d)-length(replace(d,$a$mortplash_private.rotation_key(en->>'question')$a$,'')))/length($a$mortplash_private.rotation_key(en->>'question')$a$)<>1 then raise exception 'Quiz rotation theme anchor changed';end if;
  d:=replace(d,$a$mortplash_private.rotation_key(b.en->>'question')$a$,$b$mortplash_private.quiz_rotation_key_760(b.id,b.en->>'question')$b$);
  d:=replace(d,$a$mortplash_private.rotation_key(used.en->>'question')$a$,$b$mortplash_private.quiz_rotation_key_760(used.id,used.en->>'question')$b$);
  d:=replace(d,$a$mortplash_private.rotation_key(en->>'question')$a$,$b$mortplash_private.quiz_rotation_key_760(id,en->>'question')$b$);
  execute d;
 end if;
 target:='mortplash_private.quiz_rotation_mark()';
 select pg_get_functiondef(target::regprocedure) into d;
 if strpos(d,'quiz_rotation_key_760')=0 then
  if (length(d)-length(replace(d,$a$mortplash_private.rotation_key(b.en->>'question')$a$,'')))/length($a$mortplash_private.rotation_key(b.en->>'question')$a$)<>1 then raise exception 'Quiz history marking anchor changed';end if;
  execute replace(d,$a$mortplash_private.rotation_key(b.en->>'question')$a$,$b$mortplash_private.quiz_rotation_key_760(b.id,b.en->>'question')$b$);
 end if;
end
$rotation$;
commit;
