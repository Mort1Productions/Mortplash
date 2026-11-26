-- Mort-family bot names. Human names and finished-game history are preserved.
begin;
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


do $rename$
declare p record;n text;
begin
 for p in select player.id,player.room_code from mortplash_private.players player join mortplash_private.rooms r on r.code=player.room_code where player.is_bot and player.nickname !~* 'mort' and r.phase<>'finished' order by player.room_code,player.slot loop
  perform 1 from mortplash_private.rooms where code=p.room_code for update;
  n:=mortplash_private.flow_bot_name(p.room_code);
  update mortplash_private.players set nickname=n,nickname_key=lower(n) where id=p.id;
 end loop;
end;$rename$;
revoke all on function mortplash_private.flow_bot_name(text),mortplash_private.flow_sync_bot(text) from public,anon,authenticated;
grant execute on function mortplash_private.flow_bot_name(text),mortplash_private.flow_sync_bot(text) to service_role;
notify pgrst,'reload schema';
commit;
