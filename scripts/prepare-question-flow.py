"""Assemble the versioned question-flow update without remote actions."""
from pathlib import Path
root=Path(__file__).resolve().parents[1]
state=(root/'backend/matchup-core.sql').read_text().split('create or replace function mortplash_private.matchup_state',1)[1]
state='create or replace function mortplash_private.flow_state'+state
state=state.replace('prompt integer; max_points integer;', 'prompt integer; max_points integer; vip_id uuid;')
state=state.replace("  revealed:=", "  vip_id:=r.vip_player_id;\n  revealed:=")
state=state.replace('count(v.id)*100 as score\n    from', '''count(v.id)*100+(select coalesce(sum(cp.points),0) from mortplash_private.cat_points cp where cp.player_id=p.id and cp.round<=r.round) as score,
      p.is_auto_bot as "isAutoBot",p.id=vip_id as "isVip",
      (select coalesce(sum(cp.points),0) from mortplash_private.cat_points cp where cp.player_id=p.id and cp.round<=r.round) as "catPoints",
      case when revealed then count(v.id) filter(where a.round=r.round and (r.result_kind='round' or m.position=r.active_matchup))*100
       +case when r.result_kind='round' then (select coalesce(sum(cp.points),0) from mortplash_private.cat_points cp where cp.player_id=p.id and cp.round=r.round) else 0 end else 0 end as "resultGain"
    from''')
state=state.replace('a.round<=case when revealed then r.round else r.round-1 end','a.round<=r.round')
state=state.replace('    left join mortplash_private.votes v on v.answer_id=a.id\n', '''    left join mortplash_private.matchups m on m.id=a.matchup_id
    left join mortplash_private.votes v on v.answer_id=a.id and (a.round<r.round or r.phase='finished' or r.result_kind='round' or m.position<r.active_matchup or (revealed and m.position=r.active_matchup))
''',1)
start=state.index("  if r.phase='vote' then")
end=state.index('  prompt:=active.prompt_id;',start)
state=state[:start]+'''  select * into active from mortplash_private.matchups where room_code=_code and round=r.round and position=r.active_matchup;
  shown_id:=active.id;
  select count(*) into n_contestants from mortplash_private.matchup_players where matchup_id=active.id;
  eligible:=n_players-n_contestants;
  select count(*) into n_answers from mortplash_private.answers where matchup_id=active.id;
  if r.phase='vote' then select count(*) into n_votes from mortplash_private.votes where matchup_id=active.id;end if;
'''+state[end:]
state=state.replace("'answer',mine_answer,'vote',mine_vote,'matchupId',own_matchup);", """'answer',mine_answer,'vote',mine_vote,'matchupId',own_matchup,
      'canAnswer',r.phase='write' and own_matchup=active.id,
      'canPet',r.phase='write' and mine_answer is not null,
      'catPoints',(select coalesce(sum(cp.points),0) from mortplash_private.cat_points cp where cp.player_id=me.id and cp.round=r.round));""")
state=state.replace('(revealed or a.matchup_id=shown_id)', "((revealed and r.result_kind is distinct from 'question') or a.matchup_id=shown_id)")
state=state.replace("if revealed or (r.phase='write' and (_screen or _host=r.host_user)) then", "if revealed or r.phase='write' then")
state=state.replace('where m.room_code=_code and m.round=r.round;', "where m.room_code=_code and m.round=r.round and ((revealed and r.result_kind is distinct from 'question') or m.id=active.id);")
state=state.replace('where a.room_code=_code and a.round=r.round group by a.player_id', "where a.room_code=_code and a.round=r.round and (r.result_kind is distinct from 'question' or a.matchup_id=active.id) group by a.player_id")
state=state.replace('where p.room_code=_code group by p.id having', "where p.room_code=_code and (r.result_kind is distinct from 'question' or a.matchup_id=active.id) group by p.id having")
state=state.replace("'resultsStartedAt',", """'flowMode',true,'resultKind',r.result_kind,'questionNumber',coalesce(r.active_matchup,n_matchups),'questionCount',n_matchups,
      'questionOrdinal',case when r.round>0 then (r.round-1)*n_matchups+coalesce(r.active_matchup,n_matchups) else 0 end,
      'resultsStartedAt',""")
state=state.replace("'players',players_json,", "'canStart',r.phase='lobby' and n_players>=4 and (_screen or coalesce(_host=r.host_user,false) or me.id=vip_id),'players',players_json,")
state=state.replace("'stats',jsonb_build_object('players',n_players,", "'stats',jsonb_build_object('players',n_players,'writers',n_contestants,'manualBots',(select count(*) from mortplash_private.players p where p.room_code=_code and p.is_bot and not p.is_auto_bot),'autoBots',(select count(*) from mortplash_private.players p where p.room_code=_code and p.is_auto_bot),")
update='-- Mortplash: sequential questions, VIP/TV start, automatic pairing and cat bonus.\nbegin;\n'+(root/'backend/question-flow-core.sql').read_text()+'\n'+state+'\n'+(root/'backend/question-flow-api.sql').read_text()+'''
revoke all on all functions in schema mortplash_private from public,anon,authenticated;
grant execute on all functions in schema mortplash_private to service_role;
revoke all on function public.mortplash_api(jsonb,text) from public,anon,authenticated;
grant execute on function public.mortplash_api(jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
'''
(root/'backend/question-flow-update.sql').write_text(update)
print('Prepared backend/question-flow-update.sql locally.')
