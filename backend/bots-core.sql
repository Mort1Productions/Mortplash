-- Bots pick short phrases without receiving or inspecting any question.
create or replace function mortplash_private.bot_answer(_language text)
returns text language plpgsql volatile security invoker set search_path=''
as $bot$
declare
  phrases text[]:=array['renzo','sploshy','opel corsa','barten til Ole','Mortens venstre hånd','I can haz cheezburger?','Polish Fudge Pilots','Chubba','Chubb','humlepung','Susanne-style','sploshmallows','short shorts','verneforhud','rød melk','brohammad','brodo baggins','brozart','brohannes døperen','haribo sploshybears','pregante?','fillefrans'];
  plain text[]; first integer; second integer; chosen text; variant integer;
begin
  -- Roughly three out of four answers include one or two requested phrases.
  if random()<0.75 then
    first:=1+floor(random()*array_length(phrases,1))::integer;
    chosen:=phrases[first];
    if random()<0.25 then
      second:=1+floor(random()*(array_length(phrases,1)-1))::integer;
      if second>=first then second:=second+1; end if;
      return chosen||' + '||phrases[second];
    end if;
    variant:=floor(random()*4)::integer;
    if variant=0 then return case when _language='en' then 'Blame ' else 'Skyld på ' end||chosen;
    elsif variant=1 then return case when _language='en' then 'Just ' else 'Bare ' end||chosen;
    else return chosen; end if;
  end if;
  if _language='en' then
    plain:=array['An angry waffle.','Invisible mayonnaise.','A tiny hat.','My boss is a banana.','Just another Tuesday.','A potato with plans.','A lost rubber duck.','Free air.','An awkward squeak.','Waffles on the moon.','A nervous toaster.','Socks with ambition.'];
  else
    plain:=array['En sint vaffel.','Usynlig majones.','En bitteliten hatt.','Sjefen er en banan.','Helt vanlig tirsdag.','En potet med planer.','En bortkommen badeand.','Gratis luft.','Et pinlig knepp.','Vafler på månen.','En nervøs brødrister.','Sokker med ambisjoner.'];
  end if;
  return plain[1+floor(random()*array_length(plain,1))::integer];
end;
$bot$;

create or replace function mortplash_private.configure_bots(_code text,_count integer)
returns void language plpgsql security invoker set search_path=''
as $bot$
declare r mortplash_private.rooms%rowtype; current_count integer; human_count integer; candidate integer:=1; bot_nickname text; new_slot integer;
begin
  select * into r from mortplash_private.rooms where code=_code for update;
  if r.phase<>'lobby' or _count not between 0 and 12 then raise exception 'Invalid bot configuration'; end if;
  select count(*) filter(where is_bot),count(*) filter(where not is_bot) into current_count,human_count from mortplash_private.players where room_code=_code;
  if _count+human_count>12 then raise exception 'Too many players'; end if;
  if current_count>_count then
    delete from mortplash_private.players where id in (select p.id from mortplash_private.players p where p.room_code=_code and p.is_bot order by p.slot desc limit current_count-_count);
  end if;
  while current_count<_count loop
    loop
      bot_nickname:='Bot '||candidate;candidate:=candidate+1;
      exit when not exists(select 1 from mortplash_private.players p where p.room_code=_code and p.nickname_key=lower(bot_nickname));
    end loop;
    select s into new_slot from generate_series(0,11) s where not exists(select 1 from mortplash_private.players p where p.room_code=_code and p.slot=s) order by s limit 1;
    insert into mortplash_private.players(room_code,slot,nickname,nickname_key,token_hash,joined_at,avatar_id,is_bot)
    values(_code,new_slot,bot_nickname,lower(bot_nickname),encode(extensions.digest(encode(extensions.gen_random_bytes(32),'hex'),'sha256'),'hex'),floor(extract(epoch from clock_timestamp())*1000)::bigint,floor(random()*10)::integer,true);
    current_count:=current_count+1;
  end loop;
  perform realtime.send('{}'::jsonb,'updated','mortplash:'||_code,false);
end;
$bot$;

create or replace function mortplash_private.tick_bots(_code text)
returns void language plpgsql security invoker set search_path=''
as $bot$
declare r mortplash_private.rooms%rowtype; p record; active_id uuid; chosen uuid;
  now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
  select * into r from mortplash_private.rooms where code=_code for update;
  if r.phase='write' then
    for p in select player.id,mp.matchup_id from mortplash_private.players player
      join mortplash_private.matchup_players mp on mp.player_id=player.id and mp.room_code=_code and mp.round=r.round
      where player.room_code=_code and player.is_bot
      and now_ms>=r.deadline-90000+2000+(player.slot*1379+r.round*991)%5000
      and not exists(select 1 from mortplash_private.answers a where a.player_id=player.id and a.room_code=_code and a.round=r.round)
    loop
      insert into mortplash_private.answers(room_code,round,player_id,body,matchup_id)
      values(_code,r.round,p.id,mortplash_private.bot_answer(r.question_language),p.matchup_id)
      on conflict(room_code,round,player_id) do nothing;
    end loop;
  elsif r.phase='vote' then
    select id into active_id from mortplash_private.matchups where room_code=_code and round=r.round and position=r.active_matchup;
    for p in select player.id from mortplash_private.players player
      where player.room_code=_code and player.is_bot
      and now_ms>=r.deadline-45000+1800+(player.slot*1297+r.round*661)%3500
      and not exists(select 1 from mortplash_private.matchup_players mp where mp.matchup_id=active_id and mp.player_id=player.id)
      and not exists(select 1 from mortplash_private.votes v where v.matchup_id=active_id and v.voter_id=player.id)
    loop
      select a.id into chosen from mortplash_private.answers a where a.matchup_id=active_id order by random() limit 1;
      if chosen is not null then
        insert into mortplash_private.votes(room_code,round,voter_id,answer_id,matchup_id)
        values(_code,r.round,p.id,chosen,active_id) on conflict(matchup_id,voter_id) do nothing;
      end if;
    end loop;
  end if;
end;
$bot$;
