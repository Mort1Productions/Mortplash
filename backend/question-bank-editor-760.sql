-- 7.6.0 PRIVATE editorial bank. Staged only. No gameplay reads, seeds or changes.
begin;
create table if not exists mortplash_private.question_bank_760(
 id text primary key check(id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$'),
 mode text not null check(mode in ('quiz','classic')),
 pool text not null check(pool in ('general','theme','truth','finale')),
 category text not null check(char_length(category) between 1 and 100),
 difficulty text not null check(difficulty in ('easy','medium','hard','unrated')),
 visibility text not null check(visibility in ('public','private')),
 status text not null check(status in ('draft','reviewed','disabled')),
 content jsonb not null check(jsonb_typeof(content)='object' and octet_length(content::text)<=18000),
 revision integer not null default 1 check(revision>0),
 updated_at timestamptz not null default clock_timestamp(),
 check((mode='quiz' and pool in ('general','theme','truth')) or (mode='classic' and pool in ('general','theme','finale')))
);
alter table mortplash_private.question_bank_760 enable row level security;
revoke all on mortplash_private.question_bank_760 from public,anon,authenticated,service_role;
grant select,insert,update on mortplash_private.question_bank_760 to service_role;
create index if not exists question_bank_760_filter on mortplash_private.question_bank_760(mode,pool,status,id);

-- Deliberately invoker-security. Private helper additionally checks the existing
-- server-authenticated host name; the web gateway is the only browser entry.
create or replace function mortplash_private.question_bank_760_api(req jsonb, verified_host text)
returns jsonb language plpgsql security invoker set search_path='' as $qb$
declare a text:=req->>'action'; rec jsonb; data jsonb; oldrev integer;
 saved mortplash_private.question_bank_760%rowtype; lang text; v jsonb; opts jsonb;
 q text; answer_text text; count_expected integer; entry text;
 f_mode text:=coalesce(req->>'mode',''); f_pool text:=coalesce(req->>'pool','');
 f_status text:=coalesce(req->>'status',''); f_diff text:=coalesce(req->>'difficulty','');
 query_text text:=left(coalesce(req->>'search',''),200);
 after_id text:=left(coalesce(req->>'after',''),96); items jsonb; total integer;
begin
 if verified_host is distinct from 'Mort1' then return mortplash_private.error_response(403,'Administrator access required.'); end if;
 if a='question_bank_list' then
  select count(*) into total from mortplash_private.question_bank_760 b
   where (f_mode='' or b.mode=f_mode) and (f_pool='' or b.pool=f_pool)
    and (f_status='' or b.status=f_status) and (f_diff='' or b.difficulty=f_diff)
    and (query_text='' or strpos(lower(concat_ws(' ',b.id,b.category,b.content#>>'{en,question}',b.content#>>'{nb,question}')),lower(query_text))>0);
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) into items from (
   select b.* from mortplash_private.question_bank_760 b
   where b.id>after_id and (f_mode='' or b.mode=f_mode) and (f_pool='' or b.pool=f_pool)
    and (f_status='' or b.status=f_status) and (f_diff='' or b.difficulty=f_diff)
    and (query_text='' or strpos(lower(concat_ws(' ',b.id,b.category,b.content#>>'{en,question}',b.content#>>'{nb,question}')),lower(query_text))>0)
   order by b.id limit (case when req->>'exportPage'='true' then 101 else 26 end)
  ) x;
  return jsonb_build_object('status',200,'data',jsonb_build_object('rows',items,'total',total));
 end if;
 if a='question_bank_import_preview' or a='question_bank_import_apply' then
  -- Each bounded batch is atomic. Preview uses the identical save validator
  -- inside a rolled-back subtransaction; no rows or revisions are changed.
  if jsonb_typeof(req->'records') is distinct from 'array' then return mortplash_private.error_response(400,'Records must be an array.');end if;
  if jsonb_array_length(req->'records') not between 1 and 20 or octet_length((req->'records')::text)>220000 then return mortplash_private.error_response(400,'Import batch limit exceeded.');end if;
  if (select count(distinct z->>'id') from jsonb_array_elements(req->'records') z)<>jsonb_array_length(req->'records') then return mortplash_private.error_response(400,'Duplicate or missing IDs in import batch.');end if;
  declare result jsonb; outcomes jsonb:='[]'::jsonb; candidate jsonb; existing mortplash_private.question_bank_760%rowtype; reason text; state text; current_id text;
  begin
   begin
    for candidate in select value from jsonb_array_elements(req->'records') order by value->>'id' loop
     current_id:=candidate->>'id';
     select * into existing from mortplash_private.question_bank_760 where id=current_id for update;
     if existing.id is not null and candidate->>'revision'=existing.revision::text and
       candidate->>'mode'=existing.mode and candidate->>'pool'=existing.pool and candidate->>'category'=existing.category and
       candidate->>'difficulty'=existing.difficulty and candidate->>'visibility'=existing.visibility and candidate->>'status'=existing.status and candidate->'content'=existing.content then
      outcomes:=outcomes||jsonb_build_array(jsonb_build_object('id',current_id,'change','unchanged','revision',existing.revision));
      continue;
     end if;
     state:=case when existing.id is null then 'add' when candidate->>'status'='disabled' then 'disable' else 'edit' end;
     -- Spreadsheet edits may never silently approve new or changed content.
     if candidate->>'status'='reviewed' then candidate:=jsonb_set(candidate,'{status}','"draft"'::jsonb);end if;
     result:=mortplash_private.question_bank_760_api(jsonb_build_object('action','question_bank_save','record',candidate),verified_host);
     if (result->>'status')::integer<>200 then
      reason:=coalesce(result#>>'{data,error}',result->>'error','Record validation failed.');
      raise exception using errcode='P7601',message='Import rejected';
     end if;
     outcomes:=outcomes||jsonb_build_array(jsonb_build_object('id',current_id,'change',state,'revision',result#>>'{data,revision}'));
    end loop;
    if a='question_bank_import_preview' then raise exception using errcode='P7602',message='Preview rollback';end if;
   exception when sqlstate 'P7601' then
    return jsonb_build_object('status',400,'data',jsonb_build_object('error',concat(current_id,': ',reason)));
   when sqlstate 'P7602' then null;
   end;
   return jsonb_build_object('status',200,'data',jsonb_build_object('outcomes',outcomes));
  end;
 end if;
 if a<>'question_bank_save' then return mortplash_private.error_response(400,'Unknown question bank action.'); end if;
 rec:=req->'record';
 if jsonb_typeof(rec) is distinct from 'object' or octet_length(rec::text)>21000 then return mortplash_private.error_response(400,'Invalid question record.');end if;
 if coalesce(rec->>'id','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$'
 or coalesce(rec->>'mode','') not in ('quiz','classic')
 or coalesce(rec->>'pool','') not in ('general','theme','truth','finale')
 or coalesce(rec->>'difficulty','') not in ('easy','medium','hard','unrated')
 or coalesce(rec->>'visibility','') not in ('public','private')
 or coalesce(rec->>'status','') not in ('draft','reviewed','disabled')
 or char_length(trim(coalesce(rec->>'category',''))) not between 1 and 100
 or coalesce(rec->>'revision','') !~ '^[0-9]{1,9}$'
 or (rec->>'mode'='quiz' and rec->>'pool'='finale')
 or (rec->>'mode'='classic' and rec->>'pool'='truth') then
  return mortplash_private.error_response(400,'Invalid question metadata.');
 end if;
 oldrev:=(rec->>'revision')::integer;
 data:=rec->'content';
 if jsonb_typeof(data) is distinct from 'object' or octet_length(data::text)>18000
 or jsonb_typeof(data->'source') is distinct from 'string'
 or char_length(data->>'source')>2000 then return mortplash_private.error_response(400,'Invalid question content.');end if;
 -- Reconstruct the stored object: reject unexpected shapes, never persist
 -- arbitrary client metadata, and keep quiz answers out of Classic records.
 foreach lang in array array['en','nb'] loop
  v:=data->lang;
  if jsonb_typeof(v) is distinct from 'object'
   or jsonb_typeof(v->'question') is distinct from 'string'
   or jsonb_typeof(v->'answer') is distinct from 'string'
   or jsonb_typeof(v->'explanation') is distinct from 'string'
   or jsonb_typeof(v->'alternatives') is distinct from 'array'
   or char_length(v->>'question')>700 or char_length(v->>'answer')>300
   or char_length(v->>'explanation')>2000 then return mortplash_private.error_response(400,'Invalid language fields.');end if;
  q:=trim(v->>'question'); answer_text:=trim(v->>'answer'); opts:=v->'alternatives';
  if exists(select 1 from jsonb_array_elements(opts) z where jsonb_typeof(z)<>'string' or char_length(z#>>'{}')>300 or trim(z#>>'{}')='') then
   return mortplash_private.error_response(400,'Invalid alternative.');
  end if;
  if lang='en' and q='' then return mortplash_private.error_response(400,'English question is required.'); end if;
  if rec->>'mode'='classic' then
   if answer_text<>'' or jsonb_array_length(opts)<>0 then return mortplash_private.error_response(400,'Classic prompts cannot have quiz answers.');end if;
  elsif q<>'' or answer_text<>'' or jsonb_array_length(opts)>0 then
   count_expected:=case when rec->>'pool'='truth' then 1 else 3 end;
   if q='' or answer_text='' or jsonb_array_length(opts)<>count_expected then return mortplash_private.error_response(400,'Quiz needs a question, answer and distinct alternatives.');end if;
   if (select count(distinct lower(trim(z))) from jsonb_array_elements_text(opts||jsonb_build_array(answer_text)) z)<>count_expected+1 then
    return mortplash_private.error_response(400,'Answer options must be distinct.');
   end if;
   if rec->>'pool'='truth' and ((lang='en' and (lower(answer_text) not in ('true','false') or lower(opts->>0) not in ('true','false'))) or
      (lang='nb' and (lower(answer_text) not in ('sant','usant') or lower(opts->>0) not in ('sant','usant')))) then return mortplash_private.error_response(400,'Use True/False or Sant/Usant.');end if;
  end if;
  if rec->>'status'='reviewed' and (q='' or (rec->>'mode'='quiz' and (answer_text='' or trim(v->>'explanation')='' or trim(data->>'source')='' or rec->>'difficulty'='unrated'))) then
   return mortplash_private.error_response(400,'Reviewed Quiz records need both languages, explanations, source and difficulty.');
  end if;
  data:=jsonb_set(data,array[lang],jsonb_build_object('question',q,'answer',answer_text,'alternatives',opts,'explanation',trim(v->>'explanation')));
 end loop;
 data:=jsonb_build_object('en',data->'en','nb',data->'nb','source',trim(data->>'source'));
 if rec->>'pool'='truth' and data#>>'{nb,question}'<>'' and
   ((lower(data#>>'{en,answer}')='true') is distinct from (lower(data#>>'{nb,answer}')='sant')) then
  return mortplash_private.error_response(400,'True/False answers must agree across languages.');
 end if;
 if oldrev=0 then
  insert into mortplash_private.question_bank_760(id,mode,pool,category,difficulty,visibility,status,content)
   values(rec->>'id',rec->>'mode',rec->>'pool',trim(rec->>'category'),rec->>'difficulty',rec->>'visibility',rec->>'status',data)
   on conflict(id) do nothing returning * into saved;
 else
  update mortplash_private.question_bank_760 set mode=rec->>'mode',pool=rec->>'pool',category=trim(rec->>'category'),
   difficulty=rec->>'difficulty',visibility=rec->>'visibility',status=rec->>'status',content=data,
   revision=revision+1,updated_at=clock_timestamp()
   where id=rec->>'id' and revision=oldrev returning * into saved;
 end if;
 if saved.id is null then return mortplash_private.error_response(409,'Record changed or ID already exists. Reload before saving.');end if;
 return jsonb_build_object('status',200,'data',to_jsonb(saved));
end
$qb$;
revoke all on function mortplash_private.question_bank_760_api(jsonb,text) from public,anon,authenticated,service_role;
grant execute on function mortplash_private.question_bank_760_api(jsonb,text) to service_role;
-- Insert immediately AFTER trusted session lookup; client JSON host is never used.
do $install$
declare definition text; anchor text:=$anchor$select host_user into host_name from mortplash_private.web_sessions where token_hash=hashed_token and expires_at>now_ms;$anchor$;
 marker text:='-- mortplash-question-bank-760'; patch text:=$patch$
 -- mortplash-question-bank-760
 if action in ('question_bank_list','question_bank_save','question_bank_import_preview','question_bank_import_apply') then
  return mortplash_private.question_bank_760_api(_request,host_name);
 end if;$patch$;
begin
 select pg_get_functiondef('public.mortplash_web_api(jsonb,text,text,text)'::regprocedure) into definition;
 if strpos(definition,marker)=0 then
  if (length(definition)-length(replace(definition,anchor,'')))/length(anchor)<>1 then raise exception 'Question bank gateway session anchor changed';end if;
  execute replace(definition,anchor,anchor||patch);
 elsif strpos(definition,'return mortplash_private.question_bank_760_api(_request,host_name);')=0 then
  raise exception 'Incomplete question bank gateway patch';
 elsif strpos(definition,$old$if action in ('question_bank_list','question_bank_save') then$old$)>0 then
  execute replace(definition,$old$if action in ('question_bank_list','question_bank_save') then$old$,$new$if action in ('question_bank_list','question_bank_save','question_bank_import_preview','question_bank_import_apply') then$new$);
 end if;
end
$install$;
commit;
