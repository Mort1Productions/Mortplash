-- 7.6.0 staging migration. Apply only after review and isolated regression tests.
-- No table writes, deletes, permission changes, or changes to word selection.
-- Keep Mort1 word_admin/import/moderate/delete/remix_config intact.
begin;
do $retire$
declare target text;definition text;anchor text;patched text;
begin
 foreach target in array array['public.mortplash_web_api(jsonb,text,text,text)','mortplash_private.studio_api(jsonb,text)','mortplash_private.remix_api(jsonb,text)'] loop
  select pg_get_functiondef(target::regprocedure) into definition;
  if position('-- mortplash-public-word-submissions-retired-760' in definition)>0 then
   if position($guard$if action in ('public_word_suggest','suggest_word') then return mortplash_private.error_response(403,'Word submissions are closed.');end if;$guard$ in definition)=0 then raise exception 'Incomplete word-submission guard: %',target;end if;
   continue;
  end if;
  if target like 'public.%' then anchor:=$anchor$if jsonb_typeof(_request)<>'object' or action is null then return mortplash_private.error_response(400,'Invalid request.'); end if;$anchor$;
  else anchor:=$anchor$if _gateway_key is null or length(_gateway_key)<>64 or not exists(select 1 from mortplash_private.settings where key='gateway_sha256' and value=encode(extensions.digest(_gateway_key,'sha256'),'hex')) then return mortplash_private.error_response(401,'Unauthorized request.');end if;$anchor$;
  end if;
  if (length(definition)-length(replace(definition,anchor,'')))/length(anchor)<>1 then raise exception 'Expected exactly one authorization anchor in %',target;end if;
  patched:=replace(definition,anchor,anchor||E'\n '||$guard$-- mortplash-public-word-submissions-retired-760
 if action in ('public_word_suggest','suggest_word') then return mortplash_private.error_response(403,'Word submissions are closed.');end if;$guard$);
  if position('-- mortplash-public-word-submissions-retired-760' in patched)=0 then raise exception 'Unable to retire public word submission in %',target;end if;
  execute patched;
 end loop;
end
$retire$;
commit;
