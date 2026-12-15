-- Rollback-only: run against an idle deployment.
begin;
do $test$
declare k text; result jsonb; h text; i integer; c text; target text; existing integer; hosts text[];
begin
 select count(*) into existing from mortplash_private.rooms where phase<>'finished';
 if existing<>0 then raise exception 'Capacity verification requires an idle server';end if;
 select value into k from mortplash_private.settings where key='web_gateway_key';
 select array_agg(username order by username) into hosts from (select username from mortplash_private.web_hosts where username<>'Mort1' order by username limit 4) x;
 if cardinality(hosts)<4 then raise exception 'Not enough host accounts for test';end if;
 for i in 1..9 loop
  h:=hosts[1+(i-1)/3];
  result:=public.mortplash_api(jsonb_build_object('action','create','host',h,'gameMode','quiz','flowVersion',4,'questionLanguage','en','botCount',0,'theme','none','rounds',3),k);
  if result->>'status'<>'200' then raise exception 'Quiz room % failed: %',i,result->>'status';end if;
  if i=1 then target:=result->'data'->>'code';end if;
 end loop;
 result:=public.mortplash_api(jsonb_build_object('action','create','host',hosts[4],'gameMode','quiz','flowVersion',4,'theme','none','rounds',3),k);
 if result->>'status'<>'409' then raise exception 'Reserved slot not enforced';end if;
 result:=public.mortplash_api(jsonb_build_object('action','create','host','Mort1','gameMode','classic','flowVersion',4,'theme','none','rounds',3),k);
 if result->>'status'<>'200' then raise exception 'Mort1 reservation failed: %',result->>'status';end if;
 c:=result->'data'->>'code';
 result:=public.mortplash_api(jsonb_build_object('action','create','host','Mort1','gameMode','classic','flowVersion',4,'theme','none','rounds',3),k);
 if result->>'status'<>'409' then raise exception 'Global cap not enforced';end if;
 result:=public.mortplash_api(jsonb_build_object('action','admin_capacity','host','Mort1'),k);
 if (result->'data'->>'activeRooms')::integer<>10 or result->'data'->>'warning'<>'true' then raise exception 'Admin capacity incorrect';end if;
 result:=public.mortplash_api(jsonb_build_object('action','admin_capacity','host',hosts[1]),k);
 if result->>'status'<>'403' then raise exception 'Admin data leaked';end if;
 result:=public.mortplash_api(jsonb_build_object('action','admin_close_abandoned','host','Mort1','code',target),k);
 if result->>'status'<>'409' then raise exception 'Fresh room closure not blocked';end if;
 update mortplash_private.rooms set last_activity_at=floor(extract(epoch from clock_timestamp())*1000)::bigint-960000 where code=target;
 result:=public.mortplash_api(jsonb_build_object('action','admin_close_abandoned','host',hosts[1],'code',target),k);
 if result->>'status'<>'403' then raise exception 'Unprivileged closure not blocked';end if;
 result:=public.mortplash_api(jsonb_build_object('action','admin_close_abandoned','host','Mort1','code',target),k);
 if result->>'status'<>'200' or exists(select 1 from mortplash_private.rooms where code=target) then raise exception 'Abandoned closure failed';end if;
 result:=public.mortplash_api(jsonb_build_object('action','create','host',hosts[4],'gameMode','quiz','flowVersion',4,'theme','none','rounds',3),k);
 if result->>'status'<>'200' then raise exception 'Freed slot unavailable';end if;
end;$test$;
select 'Capacity and authorization tests passed' as verification;
rollback;
