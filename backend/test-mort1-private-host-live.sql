-- Rollback-only integration test. Run on an idle test deployment with guest and Mort1.
begin;
do $test$
declare k text; r jsonb; c text;
begin
 select value into k from mortplash_private.settings where key='web_gateway_key';
 r:=public.mortplash_api(jsonb_build_object('action','create','host','guest','gameMode','classic','flowVersion',4),k);
 if r->>'status'<>'403' then raise exception 'Classic denied test failed';end if;
 r:=public.mortplash_api(jsonb_build_object('action','create','host','guest','gameMode','quiz'),k);
 if r->>'status'<>'403' then raise exception 'Legacy route denied test failed';end if;
 r:=public.mortplash_api(jsonb_build_object('action','create','host','guest','gameMode','quiz','flowVersion',4,'theme','t19'),k);
 if r->>'status'<>'403' then raise exception 'Private theme denied test failed';end if;
 r:=public.mortplash_api(jsonb_build_object('action','word_admin','host','guest'),k);
 if r->>'status'<>'403' then raise exception 'Word bank denied test failed';end if;
 r:=public.mortplash_api(jsonb_build_object('action','create','host','guest','gameMode','quiz','flowVersion',4,'questionLanguage','en','botCount',0,'theme','none','rounds',3),k);
 if r->>'status'<>'200' then raise exception 'Quiz create failed: %',r->>'status';end if;
 c:=r->'data'->>'code';
 if not exists(select 1 from mortplash_private.rooms where code=c and host_user='guest' and game_mode='quiz') then raise exception 'Quiz room mode mismatch';end if;
 r:=public.mortplash_api(jsonb_build_object('action','set_game','host','guest','code',c,'gameMode','classic','flowVersion',4),k);
 if r->>'status'<>'403' then raise exception 'Mode switching denied test failed';end if;
 r:=public.mortplash_api(jsonb_build_object('action','set_theme','host','guest','code',c,'theme','t19','flowVersion',4),k);
 if r->>'status'<>'403' then raise exception 'Theme switching denied test failed';end if;
 r:=public.mortplash_api(jsonb_build_object('action','session','host','guest','flowVersion',4),k);
 if r->'data'->'capabilities'->>'quizOnly' is distinct from 'true' then raise exception 'Missing Quiz-only capability';end if;
 r:=public.mortplash_api(jsonb_build_object('action','create','host','Mort1','gameMode','classic','flowVersion',4,'questionLanguage','en','botCount',0,'theme','t19','rounds',3),k);
 if r->>'status'<>'200' then raise exception 'Mort1 Classic creation failed: %',r->>'status';end if;
 c:=r->'data'->>'code';
 if not exists(select 1 from mortplash_private.rooms where code=c and host_user='Mort1' and game_mode='classic' and game_theme='t19') then raise exception 'Mort1 private theme failed';end if;
end
$test$;
select 'Authorization checks passed' as result;
rollback;
