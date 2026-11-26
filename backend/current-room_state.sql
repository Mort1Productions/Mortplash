CREATE OR REPLACE FUNCTION mortplash_private.room_state(_code text, _host text, _token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  r mortplash_private.rooms%rowtype;
  me mortplash_private.players%rowtype;
  revealed boolean; mine_answer text; mine_vote uuid;
  players_json jsonb; answers_json jsonb; me_json jsonb := null;
  n_players integer; n_answers integer; n_votes integer;
begin
  select * into r from mortplash_private.rooms where code=_code;
  select * into me from mortplash_private.players
  where room_code=_code and token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex');
  revealed := r.phase in ('results','finished');
  select coalesce(jsonb_agg(to_jsonb(p) order by p.slot),'[]'::jsonb) into players_json from (
    select p.id,p.slot,p.nickname,count(v.id)*100 as score from mortplash_private.players p
    left join mortplash_private.answers a on a.player_id=p.id
      and a.round<=case when revealed then r.round else r.round-1 end
    left join mortplash_private.votes v on v.answer_id=a.id
    where p.room_code=_code group by p.id
  ) p;
  if me.id is not null then
    select body into mine_answer from mortplash_private.answers where room_code=_code and round=r.round and player_id=me.id;
    select answer_id into mine_vote from mortplash_private.votes where room_code=_code and round=r.round and voter_id=me.id;
    me_json:=jsonb_build_object('id',me.id,'slot',me.slot,'nickname',me.nickname,'answer',mine_answer,'vote',mine_vote);
  end if;
  if r.phase in ('lobby','write') then answers_json:='[]'::jsonb;
  else
    select coalesce(jsonb_agg(
      jsonb_build_object('id',a.id,'text',a.body,'isOwn',coalesce(a.player_id=me.id,false)) ||
      case when revealed then jsonb_build_object('slot',p.slot,'nickname',p.nickname,
        'votes',(select count(*) from mortplash_private.votes v where v.answer_id=a.id))
      else '{}'::jsonb end order by a.sort_key
    ),'[]'::jsonb) into answers_json
    from mortplash_private.answers a join mortplash_private.players p on p.id=a.player_id
    where a.room_code=_code and a.round=r.round;
  end if;
  select count(*) into n_players from mortplash_private.players where room_code=_code;
  select count(*) into n_answers from mortplash_private.answers where room_code=_code and round=r.round;
  select count(*) into n_votes from mortplash_private.votes where room_code=_code and round=r.round;
  return jsonb_build_object(
    'room',jsonb_build_object('code',r.code,'phase',r.phase,'round',r.round,'maxRounds',r.max_rounds,'deadline',r.deadline,'promptId',r.prompt_ids[r.round]),
    'players',players_json,'isHost',coalesce(_host=r.host_user,false),'me',me_json,'answers',answers_json,
    'stats',jsonb_build_object('players',n_players,'answers',n_answers,'votes',n_votes),
    'serverTime',floor(extract(epoch from clock_timestamp())*1000)::bigint
  );
end;
$function$

