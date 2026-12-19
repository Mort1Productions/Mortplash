-- Opt-in per newly created room. Older rooms / older hosts retain their old timeline.
begin;
alter table mortplash_private.rooms add column if not exists presentation_762 boolean not null default false;
alter table mortplash_private.rooms add column if not exists action_open_at bigint;

-- Re-anchor the entire input window after question/matchup preparation has finished.
-- Existing score and bot formulas use deadline minus duration and therefore start
-- at action_open_at without any change to their mathematics.
create or replace function mortplash_private.arm_answer_window_762(_code text) returns void
language plpgsql security invoker set search_path='' as $fn$
declare r mortplash_private.rooms%rowtype; open_ms bigint; duration bigint;
begin
 select * into r from mortplash_private.rooms where code=_code for update;
 if not found or not r.presentation_762 then return;end if;
 if r.game_mode='quiz' and r.phase='setup' then duration:=15000;
 elsif r.game_mode='quiz' and r.phase='write' then
  duration:=case when r.kids_mode then case when r.round=3 then 20000 else 30000 end when r.round=3 then 10000 else 20000 end;
 elsif r.game_mode='classic' and r.phase='write' then
  duration:=case when r.round=r.max_rounds then 120000 else 90000 end+case when r.kids_mode then 15000 else 0 end;
 elsif r.game_mode='classic' and r.phase='vote' then duration:=45000;
 else return;
 end if;
 open_ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint+2000;
 update mortplash_private.rooms set action_open_at=open_ms,deadline=open_ms+duration where code=_code;
end;$fn$;
revoke all on function mortplash_private.arm_answer_window_762(text) from public,anon,authenticated;
grant execute on function mortplash_private.arm_answer_window_762(text) to service_role;

-- Fail closed on live function drift. No full function replacement from stale sources.
create or replace function mortplash_private.patch_762(fn text,needle text,replacement text) returns void
language plpgsql security invoker set search_path='' as $fn$
declare d text;
begin
 d:=pg_get_functiondef(fn::regprocedure);
 if strpos(d,replacement)>0 then return;end if;
 if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception '7.6.2 migration anchor mismatch: %',fn;end if;
 execute replace(d,needle,replacement);
end;$fn$;
revoke all on function mortplash_private.patch_762(text,text,text) from public,anon,authenticated,service_role;

select mortplash_private.patch_762('mortplash_private.remix_api(jsonb,text)',
 $a$remix_flow=true,kids_mode=$a$,
 $b$remix_flow=true,presentation_762=coalesce(_request->'presentationVersion'='1'::jsonb,false),kids_mode=$b$);
select mortplash_private.patch_762('mortplash_private.remix_api(jsonb,text)',
 $a$ vip:=r.vip_player_id;$a$,
 $b$ if r.phase in ('write','vote') and r.action_open_at>floor(extract(epoch from clock_timestamp())*1000)::bigint and action in ('answer','vote','open_vote','reveal') then
  return mortplash_private.error_response(409,'Get ready! The answer window opens after the countdown.');
 end if;
 vip:=r.vip_player_id;$b$);
select mortplash_private.patch_762('mortplash_private.quiz_action(jsonb,text,text,boolean)',
 $a$ mods:=mortplash_private.quiz_mods(r.remix_data->'quizMods');k:=mortplash_private.quiz_kind(r.remix_data,r.active_matchup);$a$,
 $b$ if r.phase in ('write','setup') and r.action_open_at>now_ms and act in ('quiz_answer','quiz_wager') then
  return mortplash_private.error_response(409,'Get ready! The answer window opens after the countdown.');
 end if;
 mods:=mortplash_private.quiz_mods(r.remix_data->'quizMods');k:=mortplash_private.quiz_kind(r.remix_data,r.active_matchup);$b$);
-- Every quiz question and wager transition, including theme intros and final gamble.
select mortplash_private.patch_762('mortplash_private.quiz_advance(text)',
 $a$ k:=mortplash_private.quiz_kind(r.remix_data,r.active_matchup);$a$,
 $b$ if r.phase in ('write','setup') and r.action_open_at>now_ms then return;end if;
 k:=mortplash_private.quiz_kind(r.remix_data,r.active_matchup);$b$);
select mortplash_private.patch_762('mortplash_private.quiz_advance(text)',
 $a$deadline=now_ms+duration,results_started_at=null,result_kind=null where code=_code;end if;$a$,
 $b$deadline=now_ms+duration,results_started_at=null,result_kind=null where code=_code;perform mortplash_private.arm_answer_window_762(_code);end if;$b$);
select mortplash_private.patch_762('mortplash_private.quiz_advance(text)',
 $a$set phase='write',deadline=now_ms+duration where code=_code;$a$,
 $b$set phase='write',deadline=now_ms+duration where code=_code;perform mortplash_private.arm_answer_window_762(_code);$b$);
select mortplash_private.patch_762('mortplash_private.quiz_advance(text)',
 $a$set active_matchup=15,phase='setup',deadline=now_ms+15000,result_kind=null,results_started_at=null where code=_code;$a$,
 $b$set active_matchup=15,phase='setup',deadline=now_ms+15000,result_kind=null,results_started_at=null where code=_code;perform mortplash_private.arm_answer_window_762(_code);$b$);
select mortplash_private.patch_762('mortplash_private.quiz_advance(text)',
 $a$set active_matchup=next_ordinal,phase='write',deadline=now_ms+duration,result_kind=null,results_started_at=null where code=_code;end if;$a$,
 $b$set active_matchup=next_ordinal,phase='write',deadline=now_ms+duration,result_kind=null,results_started_at=null where code=_code;perform mortplash_private.arm_answer_window_762(_code);end if;$b$);
-- Arm Classic only after all prompts are selected, including the reviewed Kids pool.
select mortplash_private.patch_762('mortplash_private.remix_begin(text,integer)',
 $a$perform mortplash_private.kids_classic_begin(_code,_round);return;$a$,
 $b$perform mortplash_private.kids_classic_begin(_code,_round);perform mortplash_private.arm_answer_window_762(_code);return;$b$);
select mortplash_private.patch_762('mortplash_private.remix_begin(text,integer)',
 $a$perform mortplash_private.mark_classic_questions(_code,_round);$a$,
 $b$perform mortplash_private.mark_classic_questions(_code,_round);perform mortplash_private.arm_answer_window_762(_code);$b$);
select mortplash_private.patch_762('mortplash_private.remix_open(text,integer)',
 $a$perform mortplash_private.party_open(_code,_position);$a$,
 $b$perform mortplash_private.party_open(_code,_position);perform mortplash_private.arm_answer_window_762(_code);$b$);
select mortplash_private.patch_762('mortplash_private.remix_advance(text)',
 $a$ perform mortplash_private.remix_tick(_code);$a$,
 $b$ if r.phase in ('write','vote') and r.action_open_at>now_ms then return;end if;
 perform mortplash_private.remix_tick(_code);$b$);
select mortplash_private.patch_762('mortplash_private.remix_advance(text)',
 $a$set phase='write',deadline=now_ms+90000 where code=_code;$a$,
 $b$set phase='write',deadline=now_ms+90000 where code=_code;perform mortplash_private.arm_answer_window_762(_code);$b$);
-- Publish only timing metadata, never an answer key or secret.
select mortplash_private.patch_762('mortplash_private.quiz_state(text,text,text,boolean)',
 $a$'deadline',r.deadline,'theme'$a$,
 $b$'deadline',r.deadline,'opensAt',case when r.phase in ('write','setup') then r.action_open_at else null end,'theme'$b$);
select mortplash_private.patch_762('mortplash_private.remix_state(text,text,text,boolean)',
 $a$'theme',r.game_theme,'kidsMode'$a$,
 $b$'theme',r.game_theme,'opensAt',case when r.phase in ('write','vote') then r.action_open_at else null end,'kidsMode'$b$);
drop function mortplash_private.patch_762(text,text,text);
commit;
