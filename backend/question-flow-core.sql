-- One shared question at a time. Existing in-progress games retain v1.1.
alter table mortplash_private.rooms add column if not exists question_flow boolean not null default false;
alter table mortplash_private.rooms add column if not exists vip_player_id uuid references mortplash_private.players(id) on delete set null;
create index if not exists mortplash_room_vip on mortplash_private.rooms(vip_player_id);
alter table mortplash_private.rooms add column if not exists result_kind text check(result_kind in ('question','round'));
alter table mortplash_private.players add column if not exists is_auto_bot boolean not null default false;
create table if not exists mortplash_private.cat_points(
 room_code text not null references mortplash_private.rooms(code) on delete cascade,
 round integer not null check(round between 1 and 5),
 player_id uuid not null references mortplash_private.players(id) on delete cascade,
 points integer not null default 0 check(points between 0 and 20),
 last_pet_at bigint not null default 0,
 primary key(room_code,round,player_id)
);
create index if not exists mortplash_cat_player on mortplash_private.cat_points(player_id);
alter table mortplash_private.cat_points enable row level security;
revoke all on mortplash_private.cat_points from public,anon,authenticated;
grant select,insert,update,delete on mortplash_private.cat_points to service_role;
do $backup$
begin
 if to_regprocedure('mortplash_private.classic_matchup_api(jsonb,text)') is null then
  execute replace(pg_get_functiondef('public.mortplash_api(jsonb,text)'::regprocedure),'public.mortplash_api(', 'mortplash_private.classic_matchup_api(');
 end if;
end;
$backup$;

create or replace function mortplash_private.flow_bot_name(_code text)
returns text language plpgsql volatile security invoker set search_path='' as $fn$
declare names text[]:=array['Voldemort','Mortini','Morticia','Mortimus','Mortzilla','Mortadella','Mortalicious','Mortinator','Morty','Morth Vader','Mortacus','Mortifer','Mortissimo','Mortellini','Mortastic','Lord Mort','Captain Mort','Mortnado','Mort Goblin','Mortasaurus']; candidate text; tries integer:=0;
begin
 loop
  candidate:=names[1+floor(random()*array_length(names,1))::integer];
  if tries>12 then candidate:=left(candidate,13)||' '||lpad(floor(random()*1000)::text,3,'0'); end if;
  exit when not exists(select 1 from mortplash_private.players p where p.room_code=_code and p.nickname_key=lower(candidate));
  tries:=tries+1;
 end loop;
 return candidate;
end;
$fn$;

create or replace function mortplash_private.flow_sync_bot(_code text)
returns void language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype; n integer; slot_no integer; name text; bot_row record;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if r.phase<>'lobby' then return; end if;
 if r.vip_player_id is null then
  update mortplash_private.rooms set vip_player_id=(select p.id from mortplash_private.players p where p.room_code=_code and not p.is_bot order by p.joined_at,p.slot,p.id limit 1) where code=_code;
 end if;
 select count(*) into n from mortplash_private.players where room_code=_code and not is_auto_bot;
 if n%2=0 then delete from mortplash_private.players where room_code=_code and is_auto_bot;
 elsif not exists(select 1 from mortplash_private.players where room_code=_code and is_auto_bot) then
  select s into slot_no from generate_series(0,11) s where not exists(select 1 from mortplash_private.players p where p.room_code=_code and p.slot=s) order by s limit 1;
  name:=mortplash_private.flow_bot_name(_code);
  insert into mortplash_private.players(room_code,slot,nickname,nickname_key,token_hash,joined_at,avatar_id,is_bot,is_auto_bot)
  values(_code,slot_no,name,lower(name),encode(extensions.digest(encode(extensions.gen_random_bytes(32),'hex'),'sha256'),'hex'),floor(extract(epoch from clock_timestamp())*1000)::bigint,floor(random()*10)::integer,true,true);
 end if;
 for bot_row in select id from mortplash_private.players where room_code=_code and is_bot and nickname !~* 'mort' loop
  name:=mortplash_private.flow_bot_name(_code);
  update mortplash_private.players set nickname=name,nickname_key=lower(name) where id=bot_row.id;
 end loop;
end;
$fn$;

create or replace function mortplash_private.flow_begin_round(_code text,_round integer)
returns void language plpgsql security invoker set search_path='' as $fn$
begin
 perform mortplash_private.begin_matchup_round(_code,_round);
 update mortplash_private.rooms set active_matchup=1,result_kind=null where code=_code;
end;
$fn$;

create or replace function mortplash_private.flow_reveal(_code text,_kind text)
returns void language sql security invoker set search_path='' as $fn$
 update mortplash_private.rooms set phase='results',result_kind=_kind,
 results_started_at=floor(extract(epoch from clock_timestamp())*1000)::bigint,
 deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+10000,
 active_matchup=case when _kind='round' then null else active_matchup end where code=_code;
$fn$;

create or replace function mortplash_private.flow_tick_bots(_code text)
returns void language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype; mid uuid; p record; target uuid; now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 select * into r from mortplash_private.rooms where code=_code;
 select id into mid from mortplash_private.matchups where room_code=_code and round=r.round and position=r.active_matchup;
 if r.phase='write' then
  for p in select player.id from mortplash_private.players player join mortplash_private.matchup_players mp on mp.player_id=player.id and mp.matchup_id=mid
   where player.is_bot and now_ms>=r.deadline-90000+2000+(player.slot*1379+r.round*991)%5000 loop
   insert into mortplash_private.answers(room_code,round,player_id,body,matchup_id) values(_code,r.round,p.id,mortplash_private.bot_answer(r.question_language),mid) on conflict(room_code,round,player_id) do nothing;
  end loop;
 elsif r.phase='vote' then
  for p in select player.id from mortplash_private.players player where player.room_code=_code and player.is_bot
   and now_ms>=r.deadline-45000+1800+(player.slot*1297+r.round*661)%3500
   and not exists(select 1 from mortplash_private.matchup_players mp where mp.matchup_id=mid and mp.player_id=player.id)
   and not exists(select 1 from mortplash_private.votes v where v.matchup_id=mid and v.voter_id=player.id) loop
   select id into target from mortplash_private.answers where matchup_id=mid order by random() limit 1;
   if target is not null then insert into mortplash_private.votes(room_code,round,voter_id,answer_id,matchup_id) values(_code,r.round,p.id,target,mid) on conflict(matchup_id,voter_id) do nothing; end if;
  end loop;
 end if;
end;
$fn$;

create or replace function mortplash_private.flow_open_vote(_code text)
returns void language plpgsql security invoker set search_path='' as $fn$
declare n integer;
begin
 select count(*) into n from mortplash_private.answers a join mortplash_private.matchups m on m.id=a.matchup_id join mortplash_private.rooms r on r.code=m.room_code and r.round=m.round and r.active_matchup=m.position where r.code=_code;
 if n<2 then perform mortplash_private.flow_reveal(_code,'question');
 else update mortplash_private.rooms set phase='vote',deadline=floor(extract(epoch from clock_timestamp())*1000)::bigint+45000 where code=_code; end if;
end;
$fn$;

create or replace function mortplash_private.flow_advance(_code text)
returns void language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype; mid uuid; n integer; eligible integer; pos integer; now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if r.phase='lobby' then perform mortplash_private.flow_sync_bot(_code);return;end if;
 if r.phase='finished' then return;end if;
 select id into mid from mortplash_private.matchups where room_code=_code and round=r.round and position=r.active_matchup;
 perform mortplash_private.flow_tick_bots(_code);
 if r.phase='write' then
  select count(*) into n from mortplash_private.answers where matchup_id=mid;
  if n>=2 or r.deadline<=now_ms then perform mortplash_private.flow_open_vote(_code);end if;
 elsif r.phase='vote' then
  select count(*)-2 into eligible from mortplash_private.players where room_code=_code;
  select count(*) into n from mortplash_private.votes where matchup_id=mid;
  if n>=eligible or r.deadline<=now_ms then perform mortplash_private.flow_reveal(_code,'question');end if;
 elsif r.phase='results' and r.deadline<=now_ms then
  if r.result_kind='question' then
   select min(position) into pos from mortplash_private.matchups where room_code=_code and round=r.round and position>r.active_matchup;
   if pos is null then perform mortplash_private.flow_reveal(_code,'round');
   else update mortplash_private.rooms set phase='write',active_matchup=pos,result_kind=null,results_started_at=null,deadline=now_ms+90000 where code=_code;end if;
  elsif r.round>=r.max_rounds then update mortplash_private.rooms set phase='finished',deadline=null where code=_code;
  else perform mortplash_private.flow_begin_round(_code,r.round+1);end if;
 end if;
end;
$fn$;
