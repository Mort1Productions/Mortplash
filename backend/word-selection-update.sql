-- Owner-requested vocabulary cleanup. Keep dismissed entries recoverable.
begin;
update mortplash_private.remix_words
set status='dismissed'
where status in ('accepted','pending') and content ~* '(brohammad|brodo baggins|brozart|brohannes|kurwa|bitch|faenskap|røvpule|\m(faen|helvete|fuck|shit|satan|jævla|jævel|fitta|kuk)\M)';

-- Four tasks previously approved for recategorization. Preserve their wording.
update mortplash_private.remix_words set category='question'
where category<>'question' and content in (
 'Du kommer på jobb og trinnleder møter deg med...',
 'Du står på bussen og noen begynner å jokke på din kjæreste, hva gjør du?',
 'Hvordan liker en lærer at elevene sitter?',
 'Nevn noe som ødelegger maten.'
);

-- Themes require twenty prompts per language. Retain the prompts using Renzo.
update mortplash_private.themes
set prompts=replace(prompts::text,'Brozart','Renzo')::jsonb
where prompts::text like '%Brozart%';

update mortplash_private.rooms r set remix_data=jsonb_set(remix_data,'{bank}',(
 select coalesce(jsonb_agg(x order by ordinal),'[]'::jsonb)
 from jsonb_array_elements(r.remix_data->'bank') with ordinality v(x,ordinal)
 where x->>'content' !~* '(brohammad|brodo baggins|brozart|brohannes|kurwa|bitch|faenskap|røvpule|\m(faen|helvete|fuck|shit|satan|jævla|jævel|fitta|kuk)\M)'
)) where jsonb_typeof(remix_data->'bank')='array';

-- Remove fixed fallback names and prevent the catalog from reseeding them.
do $patch$
declare signature text; definition text; term text;
begin
 foreach signature in array array[
   'mortplash_private.bot_answer(text)',
   'mortplash_private.seed_word_catalog_original(text)',
   'mortplash_private.seed_word_catalog(text)',
   'mortplash_private.remix_begin(text,integer)'
 ] loop
  definition:=pg_get_functiondef(signature::regprocedure);
  if signature='mortplash_private.remix_begin(text,integer)' then
   if position('(array[''renzo'',''sploshy'',''humlepung'',''brozart'',''Chubba''])[1+floor(random()*5)::integer]' in definition)=0
      and position('(array[''renzo'',''sploshy'',''humlepung'',''Chubba''])[1+floor(random()*4)::integer]' in definition)=0 then
    raise exception 'Unexpected secret-word fallback';
   end if;
   definition:=replace(definition,
    '(array[''renzo'',''sploshy'',''humlepung'',''brozart'',''Chubba''])[1+floor(random()*5)::integer]',
    '(array[''renzo'',''sploshy'',''humlepung'',''Chubba''])[1+floor(random()*4)::integer]');
  else
   foreach term in array array['brohammad','brodo baggins','brozart','brohannes døperen'] loop
    definition:=replace(definition,quote_literal(term)||',','');
   end loop;
   definition:=replace(definition,', {"content": "Smørkniven til Brozart.", "category": "phrase"}','');
   definition:=replace(definition,replace(', {"content": "Smørkniven til Brozart.", "category": "phrase"}','"',chr(92)||'"'),'');
  end if;
  if definition ~* '(brohammad|brodo baggins|brozart|brohannes)' then
   raise exception 'Unremoved name in %',signature;
  end if;
  execute definition;
 end loop;
end;
$patch$;
commit;
