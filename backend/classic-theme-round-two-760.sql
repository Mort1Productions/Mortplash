-- Staged 7.6.0. Existing games without marker retain original transitions.
begin;
create or replace function mortplash_private.classic_next_round_760(_code text,_round integer)
returns void language plpgsql security invoker set search_path='' as $next$
declare r mortplash_private.rooms%rowtype;chosen text;now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if not found or r.game_mode<>'classic' then return;end if;
 if r.remix_data->>'classicThemeRound'='2' then
  if _round=2 then
   if r.round<>1 or r.phase not in ('results','mini_results') then return;end if;
   chosen:=r.remix_data->>'reservedTheme';
   if chosen is null or chosen='none' or not exists(select 1 from mortplash_private.themes where id=chosen) then
    chosen:=mortplash_private.draw_theme(r.host_user);
   end if;
   if r.host_user is distinct from 'Mort1' and chosen='t19' then raise exception 'Private Classic theme requires Mort1';end if;
   update mortplash_private.rooms set round=2,active_matchup=null,game_theme=chosen,phase='theme_roll',deadline=now_ms+9000,result_kind=null,results_started_at=null where code=_code;
   return;
  end if;
  update mortplash_private.rooms set game_theme='none' where code=_code;
 end if;
 perform mortplash_private.remix_begin(_code,_round);
end
$next$;
revoke all on function mortplash_private.classic_next_round_760(text,integer) from public,anon,authenticated;
grant execute on function mortplash_private.classic_next_round_760(text,integer) to service_role;
do $patch$
declare definition text;old_text text;new_text text;target text;
begin
 target:='mortplash_private.remix_api(jsonb,text)';
 old_text:=$old$update mortplash_private.rooms set game_theme=case when r.game_theme<>'none' then r.game_theme else mortplash_private.draw_theme(r.host_user) end,phase='theme_roll',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+18000 where rooms.code=code;$old$;
 new_text:=$new$update mortplash_private.rooms set remix_data=coalesce(remix_data,'{}'::jsonb)||jsonb_build_object('classicThemeRound',2,'reservedTheme',r.game_theme),game_theme='none',round=0,phase='theme_roll',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+9000 where rooms.code=code;$new$;
 select pg_get_functiondef(target::regprocedure) into definition;
 if strpos(definition,new_text)=0 then
  if (length(definition)-length(replace(definition,old_text,'')))/length(old_text)<>1 then raise exception 'Classic transition anchor changed: %',target;end if;
  execute replace(definition,old_text,new_text);
 end if;
 target:='mortplash_private.remix_begin(text,integer)';
 old_text:=$old$remix_data=jsonb_build_object('special',special,'specialRound',2+floor(random()*greatest(1,r.max_rounds-2))::integer)$old$;
 new_text:=$new$remix_data=(case when r.remix_data->>'classicThemeRound'='2' then jsonb_build_object('classicThemeRound',2,'reservedTheme',r.remix_data->>'reservedTheme') else '{}'::jsonb end)||jsonb_build_object('special',special,'specialRound',2+floor(random()*greatest(1,r.max_rounds-2))::integer)$new$;
 select pg_get_functiondef(target::regprocedure) into definition;
 if strpos(definition,new_text)=0 then
  if (length(definition)-length(replace(definition,old_text,'')))/length(old_text)<>1 then raise exception 'Classic transition anchor changed: %',target;end if;
  execute replace(definition,old_text,new_text);
 end if;
 target:='mortplash_private.remix_advance(text)';
 old_text:=$old$if r.deadline<=now_ms then perform mortplash_private.remix_begin(_code,1);end if;$old$;
 new_text:=$new$if r.deadline<=now_ms then
   if r.remix_data->>'classicThemeRound'='2' and r.round=2 then
    perform mortplash_private.rotation_seen(r.host_user,'classic_theme_selection',r.game_theme);
    perform mortplash_private.remix_begin(_code,2);
   else perform mortplash_private.remix_begin(_code,1);end if;
  end if;$new$;
 select pg_get_functiondef(target::regprocedure) into definition;
 if strpos(definition,new_text)=0 then
  if (length(definition)-length(replace(definition,old_text,'')))/length(old_text)<>1 then raise exception 'Classic transition anchor changed: %',target;end if;
  execute replace(definition,old_text,new_text);
 end if;
 target:='mortplash_private.remix_advance(text)';
 old_text:=$old$else perform mortplash_private.remix_begin(_code,r.round+1);end if;$old$;
 new_text:=$new$else perform mortplash_private.classic_next_round_760(_code,r.round+1);end if;$new$;
 select pg_get_functiondef(target::regprocedure) into definition;
 if strpos(definition,new_text)=0 then
  if (length(definition)-length(replace(definition,old_text,'')))/length(old_text)<>1 then raise exception 'Classic transition anchor changed: %',target;end if;
  execute replace(definition,old_text,new_text);
 end if;
 target:='mortplash_private.remix_advance(text)';
 old_text:=$old$elsif r.phase='mini_results' and r.deadline<=now_ms then perform mortplash_private.remix_begin(_code,r.round+1);$old$;
 new_text:=$new$elsif r.phase='mini_results' and r.deadline<=now_ms then perform mortplash_private.classic_next_round_760(_code,r.round+1);$new$;
 select pg_get_functiondef(target::regprocedure) into definition;
 if strpos(definition,new_text)=0 then
  if (length(definition)-length(replace(definition,old_text,'')))/length(old_text)<>1 then raise exception 'Classic transition anchor changed: %',target;end if;
  execute replace(definition,old_text,new_text);
 end if;
 target:='mortplash_private.remix_state(text,text,text,boolean)';
 old_text:=$old$jsonb_build_object('theme',r.game_theme)$old$;
 new_text:=$new$jsonb_build_object('theme',r.game_theme,'classicThemeRound',case when r.remix_data->>'classicThemeRound'='2' then 2 else null end)$new$;
 select pg_get_functiondef(target::regprocedure) into definition;
 if strpos(definition,new_text)=0 then
  if (length(definition)-length(replace(definition,old_text,'')))/length(old_text)<>1 then raise exception 'Classic transition anchor changed: %',target;end if;
  execute replace(definition,old_text,new_text);
 end if;
end
$patch$;
commit;
