-- Mortplash v4 premium. No changes to shared public API grants or other games.
alter table mortplash_private.players add column if not exists is_premium boolean not null default false;
create or replace function mortplash_private.premium_award(_points bigint,_premium boolean)
returns integer language sql immutable strict set search_path='' as $award$
 select case when _premium then round(_points::numeric*1.05)::integer else _points::integer end
$award$;
revoke all on function mortplash_private.premium_award(bigint,boolean) from public,anon,authenticated;
do $migration$
declare d text; old_part text; new_part text;
begin
 d:=pg_get_functiondef('mortplash_private.classic_matchup_api(jsonb,text)'::regprocedure);
 old_part:=$old$nickname:=btrim(regexp_replace(coalesce(_request->>'nickname',''),'\s+',' ','g'));$old$;
 new_part:=$new$nickname:=btrim(regexp_replace(case when r.remix_flow or _request->>'flowVersion'='4' then replace(replace(coalesce(_request->>'nickname',''),'🍆'||chr(65039),''),'🍆','') else coalesce(_request->>'nickname','') end,'\s+',' ','g'));$new$;
 if strpos(d,new_part)=0 or strpos(d,old_part)>0 then
  if (length(d)-length(replace(d,old_part,'')))/length(old_part)<>1 then raise exception 'Unexpected source for classic_matchup_api';end if;
  d:=replace(d,old_part,new_part);
 end if;
 old_part:=$old$if r.phase='lobby' and selected_avatar is not null then update mortplash_private.players p set avatar_id=selected_avatar where p.id=me.id; end if;$old$;
 new_part:=$new$if r.phase='lobby' and selected_avatar is not null then update mortplash_private.players p set avatar_id=selected_avatar where p.id=me.id; end if;
      if r.phase='lobby' and (r.remix_flow or _request->>'flowVersion'='4') and strpos(coalesce(_request->>'nickname',''),'🍆')>0 and lower(btrim(regexp_replace(replace(replace(coalesce(_request->>'nickname',''),'🍆'||chr(65039),''),'🍆',''),'\s+',' ','g')))=me.nickname_key then update mortplash_private.players p set is_premium=true where p.id=me.id; end if;$new$;
 if strpos(d,new_part)=0 or strpos(d,old_part)>0 then
  if (length(d)-length(replace(d,old_part,'')))/length(old_part)<>1 then raise exception 'Unexpected source for classic_matchup_api';end if;
  d:=replace(d,old_part,new_part);
 end if;
 old_part:=$old$'ok',true,'existing',true,'avatarId'$old$;
 new_part:=$new$'ok',true,'existing',true,'nickname',me.nickname,'avatarId'$new$;
 if strpos(d,new_part)=0 or strpos(d,old_part)>0 then
  if (length(d)-length(replace(d,old_part,'')))/length(old_part)<>1 then raise exception 'Unexpected source for classic_matchup_api';end if;
  d:=replace(d,old_part,new_part);
 end if;
 old_part:=$old$players(room_code,slot,nickname,nickname_key,token_hash,joined_at,avatar_id)$old$;
 new_part:=$new$players(room_code,slot,nickname,nickname_key,token_hash,joined_at,avatar_id,is_premium)$new$;
 if strpos(d,new_part)=0 or strpos(d,old_part)>0 then
  if (length(d)-length(replace(d,old_part,'')))/length(old_part)<>1 then raise exception 'Unexpected source for classic_matchup_api';end if;
  d:=replace(d,old_part,new_part);
 end if;
 old_part:=$old$now_ms,coalesce(selected_avatar,new_slot%10));$old$;
 new_part:=$new$now_ms,coalesce(selected_avatar,new_slot%10),coalesce((r.remix_flow or _request->>'flowVersion'='4') and strpos(coalesce(_request->>'nickname',''),'🍆')>0,false));$new$;
 if strpos(d,new_part)=0 or strpos(d,old_part)>0 then
  if (length(d)-length(replace(d,old_part,'')))/length(old_part)<>1 then raise exception 'Unexpected source for classic_matchup_api';end if;
  d:=replace(d,old_part,new_part);
 end if;
 execute d;
 d:=pg_get_functiondef('mortplash_private.remix_score(text,uuid,integer)'::regprocedure);
 old_part:=$old$ select coalesce(sum(case when m.final then 200 when m.context->>'kind'='partners' then 50 when m.context->>'kind'='all' then 100 when m.context->>'kind' in ('comeback','reverse') then 200 else 100 end),0)::integer + coalesce((select sum(300) from mortplash_private.party_matchups cm join mortplash_private.rooms cr on cr.code=cm.room_code where cm.room_code=_code and cm.context->>'curator'=_player::text and cm.context?'finalists' and (_round is null or cm.round=_round) and (cm.round<cr.round or cr.phase='finished' or cr.result_kind='round') and exists(select 1 from mortplash_private.remix_votes cv where cv.matchup_id=cm.id)),0)::integer
 from mortplash_private.remix_votes v join mortplash_private.party_answers a on a.id=v.answer_id join mortplash_private.party_matchups m on m.id=a.matchup_id join mortplash_private.rooms r on r.code=m.room_code
 join mortplash_private.party_writers w on w.matchup_id=a.matchup_id and w.player_id=a.player_id
 where m.room_code=_code and (_round is null or m.round=_round) and (a.player_id=_player or (m.context->>'kind'='partners' and w.partner=_player))
 and (m.round<r.round or r.phase='finished' or r.phase in ('mini','mini_results') or r.result_kind='round' or m.position<r.active_matchup or (r.phase='results' and m.position=r.active_matchup));$old$;
 new_part:=$new$ select coalesce(sum(mortplash_private.premium_award(aw.points,coalesce((select p.is_premium from mortplash_private.players p where p.id=_player and p.room_code=_code),false))),0)::integer + coalesce((select sum(mortplash_private.premium_award(300,coalesce((select p.is_premium from mortplash_private.players p where p.id=_player and p.room_code=_code),false))) from mortplash_private.party_matchups cm join mortplash_private.rooms cr on cr.code=cm.room_code where cm.room_code=_code and cm.context->>'curator'=_player::text and cm.context?'finalists' and (_round is null or cm.round=_round) and (cm.round<cr.round or cr.phase='finished' or cr.result_kind='round') and exists(select 1 from mortplash_private.remix_votes cv where cv.matchup_id=cm.id)),0)::integer
 from (select count(*)*(case when m.final then 200 when m.context->>'kind'='partners' then 50 when m.context->>'kind'='all' then 100 when m.context->>'kind' in ('comeback','reverse') then 200 else 100 end) as points
 from mortplash_private.remix_votes v join mortplash_private.party_answers a on a.id=v.answer_id join mortplash_private.party_matchups m on m.id=a.matchup_id join mortplash_private.rooms r on r.code=m.room_code
 join mortplash_private.party_writers w on w.matchup_id=a.matchup_id and w.player_id=a.player_id
 where m.room_code=_code and (_round is null or m.round=_round) and (a.player_id=_player or (m.context->>'kind'='partners' and w.partner=_player))
 and (m.round<r.round or r.phase='finished' or r.phase in ('mini','mini_results') or r.result_kind='round' or m.position<r.active_matchup or (r.phase='results' and m.position=r.active_matchup))
 group by m.id,m.final,m.context) aw;$new$;
 if strpos(d,new_part)=0 or strpos(d,old_part)>0 then
  if (length(d)-length(replace(d,old_part,'')))/length(old_part)<>1 then raise exception 'Unexpected source for remix_score';end if;
  d:=replace(d,old_part,new_part);
 end if;
 execute d;
 d:=pg_get_functiondef('mortplash_private.remix_state(text,text,text,boolean)'::regprocedure);
 old_part:=$old$'isBot',p.is_bot,$old$;
 new_part:=$new$'isBot',p.is_bot,'isPremium',p.is_premium,$new$;
 if strpos(d,new_part)=0 or strpos(d,old_part)>0 then
  if (length(d)-length(replace(d,old_part,'')))/length(old_part)<>2 then raise exception 'Unexpected source for remix_state';end if;
  d:=replace(d,old_part,new_part);
 end if;
 old_part:=$old$mortplash_private.remix_score(_code,p.id)+coalesce(ms.points,0)$old$;
 new_part:=$new$mortplash_private.remix_score(_code,p.id)+mortplash_private.premium_award(coalesce(ms.points,0),p.is_premium)$new$;
 if strpos(d,new_part)=0 or strpos(d,old_part)>0 then
  if (length(d)-length(replace(d,old_part,'')))/length(old_part)<>1 then raise exception 'Unexpected source for remix_state';end if;
  d:=replace(d,old_part,new_part);
 end if;
 old_part:=$old$when r.phase='mini_results' then coalesce(ms.points,0)$old$;
 new_part:=$new$when r.phase='mini_results' then mortplash_private.premium_award(coalesce(ms.points,0),p.is_premium)$new$;
 if strpos(d,new_part)=0 or strpos(d,old_part)>0 then
  if (length(d)-length(replace(d,old_part,'')))/length(old_part)<>1 then raise exception 'Unexpected source for remix_state';end if;
  d:=replace(d,old_part,new_part);
 end if;
 old_part:=$old$when revealed then (select count(*)*case when m.final then 200 when k in ('comeback','reverse') then 200 when k='partners' then 50 else 100 end from mortplash_private.remix_votes v join mortplash_private.party_answers a on a.id=v.answer_id join mortplash_private.party_writers w on w.matchup_id=a.matchup_id and w.player_id=a.player_id where v.matchup_id=m.id and (a.player_id=p.id or (k='partners' and w.partner=p.id))) else 0 end$old$;
 new_part:=$new$when revealed then mortplash_private.premium_award((select count(*)*case when m.final then 200 when k in ('comeback','reverse') then 200 when k='partners' then 50 else 100 end from mortplash_private.remix_votes v join mortplash_private.party_answers a on a.id=v.answer_id join mortplash_private.party_writers w on w.matchup_id=a.matchup_id and w.player_id=a.player_id where v.matchup_id=m.id and (a.player_id=p.id or (k='partners' and w.partner=p.id))),p.is_premium) else 0 end$new$;
 if strpos(d,new_part)=0 or strpos(d,old_part)>0 then
  if (length(d)-length(replace(d,old_part,'')))/length(old_part)<>1 then raise exception 'Unexpected source for remix_state';end if;
  d:=replace(d,old_part,new_part);
 end if;
 execute d;
 d:=pg_get_functiondef('mortplash_private.record_game_highscores()'::regprocedure);
 old_part:=$old$mortplash_private.remix_score(new.code,p.id)+coalesce(ms.points,0)$old$;
 new_part:=$new$mortplash_private.remix_score(new.code,p.id)+mortplash_private.premium_award(coalesce(ms.points,0),p.is_premium)$new$;
 if strpos(d,new_part)=0 or strpos(d,old_part)>0 then
  if (length(d)-length(replace(d,old_part,'')))/length(old_part)<>3 then raise exception 'Unexpected source for record_game_highscores';end if;
  d:=replace(d,old_part,new_part);
 end if;
 execute d;
end
$migration$;
