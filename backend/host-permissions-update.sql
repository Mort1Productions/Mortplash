-- Restricted host accounts can manage rooms without accessing word administration.
begin;
alter table mortplash_private.web_hosts add column if not exists can_manage_words boolean not null default true;
do $patch$
declare definition text; marker text;
begin
 definition:=pg_get_functiondef('mortplash_private.studio_api(jsonb,text)'::regprocedure);
 if position('-- restricted-host-wordbank' in definition)=0 then
  marker:=' if action=''public_word_suggest'' then';
  if position(marker in definition)=0 then raise exception 'Studio permission insertion point missing';end if;
  definition:=replace(definition,marker,$guard$
 -- restricted-host-wordbank
 if host_name is not null and action in ('word_admin','word_import','word_moderate','word_delete','remix_config','suggest_word','public_word_suggest')
    and not coalesce((select can_manage_words from mortplash_private.web_hosts where username=host_name),false) then
  return mortplash_private.error_response(403,'This account does not have access to the word bank.');
 end if;
 if action='public_word_suggest' then$guard$);
  if position('''studio'',1' in definition)=0 then raise exception 'Studio capability insertion point missing';end if;
  definition:=replace(definition,'''studio'',1','''studio'',1,''wordBank'',coalesce((select can_manage_words from mortplash_private.web_hosts where username=host_name),false)');
  execute definition;
 end if;
end;
$patch$;
notify pgrst,'reload schema';
commit;
