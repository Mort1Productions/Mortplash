-- Each bot gets a fresh, private attempt schedule per minigame. Poll frequency
-- cannot change its outcome, and bots follow the same 0/10/20/30 and 300 cap.
begin;
create or replace function mortplash_private.prepare_mini_bots(_code text) returns void
language plpgsql security invoker set search_path='' as $$
declare r mortplash_private.rooms%rowtype; bot record; plans jsonb; events jsonb;
 skill double precision; roll double precision; elapsed integer; at_ms integer;
 points integer; step integer; streak integer; award integer;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if r.phase<>'mini' then return;end if;
 plans:=coalesce(r.remix_data->'miniBotPlans','{}'::jsonb);
 elapsed:=greatest(0,floor(extract(epoch from clock_timestamp())*1000)::bigint-(r.remix_data->>'miniStart')::bigint);
 for bot in select p.id,s.points,s.step,s.streak from mortplash_private.players p
 join mortplash_private.remix_mini_scores s on s.player_id=p.id and s.room_code=_code
 where p.room_code=_code and p.is_bot and not(plans?p.id::text) loop
  skill:=0.3+random()*0.6; at_ms:=elapsed+900+floor(random()*1400)::integer;
  points:=bot.points;step:=bot.step;streak:=bot.streak;events:='[]'::jsonb;
  while at_ms<=45000 and points<300 loop
   roll:=random();
   award:=case when roll>skill then 0 when roll<skill*0.25 then 30 when roll<skill*0.65 then 20 else 10 end;
   if award>0 and streak>=3 then award:=least(30,award+10);end if;
   points:=least(300,points+award);step:=step+1;streak:=case when award>0 then streak+1 else 0 end;
   events:=events||jsonb_build_array(jsonb_build_object('at',at_ms,'points',points,'step',step,'streak',streak));
   at_ms:=at_ms+750+floor(random()*1800)::integer;
  end loop;
  plans:=plans||jsonb_build_object(bot.id::text,events);
 end loop;
 if plans is distinct from r.remix_data->'miniBotPlans' then
  update mortplash_private.rooms set remix_data=jsonb_set(remix_data,'{miniBotPlans}',plans) where code=_code;
 end if;
end;$$;

create or replace function mortplash_private.tick_mini_bots(_code text) returns void
language plpgsql security invoker set search_path='' as $$
declare r mortplash_private.rooms%rowtype; elapsed integer; finish_at integer; winner uuid;
begin
 perform mortplash_private.prepare_mini_bots(_code);
 select * into r from mortplash_private.rooms where code=_code;
 if r.phase<>'mini' then return;end if;
 elapsed:=least(45000,floor(extract(epoch from clock_timestamp())*1000)::bigint-(r.remix_data->>'miniStart')::bigint);
 if elapsed<0 then return;end if;
 -- If polling skipped over a finish, stop all bots at the first actual finish.
 select b.key::uuid,(e->>'at')::integer into winner,finish_at
 from jsonb_each(coalesce(r.remix_data->'miniBotPlans','{}')) b
 cross join lateral jsonb_array_elements(b.value) e
 where (e->>'points')::integer=300 and (e->>'at')::integer<=elapsed
 order by (e->>'at')::integer,b.key limit 1;
 elapsed:=least(elapsed,coalesce(finish_at,elapsed));
 update mortplash_private.remix_mini_scores s
 set points=greatest(s.points,(v.event->>'points')::integer),
     step=greatest(s.step,(v.event->>'step')::integer),streak=(v.event->>'streak')::integer,
     last_at=(r.remix_data->>'miniStart')::bigint+(v.event->>'at')::integer
 from mortplash_private.players p
 cross join lateral (select e event from jsonb_array_elements(coalesce(r.remix_data->'miniBotPlans'->p.id::text,'[]')) e
  where (e->>'at')::integer<=elapsed order by (e->>'at')::integer desc limit 1) v
 where p.id=s.player_id and p.room_code=_code and p.is_bot and s.room_code=_code
 and (v.event->>'step')::integer>s.step;
 if winner is not null then
  update mortplash_private.rooms set remix_data=jsonb_set(remix_data,'{miniWinner}',to_jsonb(winner::text)) where code=_code;
 end if;
end;$$;

do $patch$ declare d text;old text;begin
 d:=pg_get_functiondef('mortplash_private.remix_mini_begin(text)'::regprocedure);
 if position('prepare_mini_bots' in d)=0 then
  d:=replace(d,'remix_data=remix_data||jsonb_build_object(''mini'',kind',
   'remix_data=(remix_data-''miniBotPlans'')||jsonb_build_object(''mini'',kind');
  if position('remix_data-''miniBotPlans''' in d)=0 then raise exception 'Minigame setup insertion point missing';end if;
  d:=replace(d,'end;', 'perform mortplash_private.prepare_mini_bots(_code); end;');
  execute d;
 end if;
 d:=pg_get_functiondef('mortplash_private.remix_tick(text)'::regprocedure);
 if position('tick_mini_bots' in d)=0 then
  old:='update mortplash_private.remix_mini_scores s set points=greatest(0,least(300,((now_ms-(r.remix_data->>''miniStart'')::bigint)/1800)::integer*10)) from mortplash_private.players p where p.id=s.player_id and p.is_bot and s.room_code=_code;';
  if position(old in d)=0 then raise exception 'Bot minigame scoring insertion point missing';end if;
  d:=replace(d,old,'perform mortplash_private.tick_mini_bots(_code);');execute d;
 end if;
end;$patch$;
revoke all on function mortplash_private.prepare_mini_bots(text),mortplash_private.tick_mini_bots(text) from public,anon,authenticated;
grant execute on function mortplash_private.prepare_mini_bots(text),mortplash_private.tick_mini_bots(text) to service_role;
notify pgrst,'reload schema';
commit;
