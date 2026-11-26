 elsif action='vote' then
  if me.id is null then return mortplash_private.error_response(401,'Please join the room first.');end if;
  if mid is null or r.phase<>'vote' or coalesce(_request->>'expectedRound','')<>r.round::text or coalesce(_request->>'matchupId','')<>mid::text then return mortplash_private.error_response(409,'That matchup has ended. Refresh the game and try again.');end if;
  if (k not in ('all','reverse','comeback','partners') and exists(select 1 from mortplash_private.party_writers where matchup_id=mid and player_id=me.id)) or (k='comeback' and me.id::text=r.remix_data->>'trailer') then return mortplash_private.error_response(403,'You cannot vote in this matchup.');end if;
  begin answer_id:=(_request->>'answerId')::uuid;exception when invalid_text_representation then return mortplash_private.error_response(400,'Invalid answer.');end;
  if not exists(select 1 from mortplash_private.party_answers a join mortplash_private.party_matchups m on m.id=a.matchup_id where a.id=answer_id and a.matchup_id=mid and a.player_id<>me.id and not exists(select 1 from mortplash_private.party_writers w where w.matchup_id=mid and w.player_id=a.player_id and w.partner=me.id) and (not(m.context?'finalists') or m.context->'finalists'?a.id::text)) then return mortplash_private.error_response(400,'Choose another player’s answer.');end if;
  lim:=case when k in ('all','reverse') then 2 else 1 end;
  if (select count(*) from mortplash_private.remix_votes where matchup_id=mid and voter_id=me.id)>=lim then return mortplash_private.error_response(409,'Your votes are already in.');end if;
  insert into mortplash_private.remix_votes values(mid,me.id,answer_id) on conflict do nothing;
  get diagnostics n=row_count;if n=0 then return mortplash_private.error_response(409,'Choose a different favourite.');end if;
  perform mortplash_private.remix_advance(code);
 elsif action='bonus' then return mortplash_private.error_response(409,'Minigames now have their own shared break.');
