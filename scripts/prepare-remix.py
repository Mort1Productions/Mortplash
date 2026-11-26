from pathlib import Path
r=Path(__file__).resolve().parents[1]
s=(r/'backend/party-api.sql').read_text().split('create or replace function public.mortplash_api')[0]
s=s.replace('mortplash_private.party_api(', 'mortplash_private.remix_api(').replace('mortplash_private.party_advance(', 'mortplash_private.remix_advance(').replace('mortplash_private.party_begin(', 'mortplash_private.remix_begin(').replace('mortplash_private.party_open(', 'mortplash_private.remix_open(').replace('mortplash_private.party_state(', 'mortplash_private.remix_state(')
s=s.replace('party_flow=true','party_flow=true,remix_flow=true')
s=s.replace("if r.phase='results' then return","if r.phase in ('results','mini_results') then return")
s=s.replace('  return response;\n end if;', "  if action='session' and response->>'status'='200' then response:=jsonb_set(response,'{data}',response->'data'||jsonb_build_object('capabilities',jsonb_build_object('remix',4)));end if;\n  return response;\n end if;",1)
s=s.replace('response jsonb;body text;',"response jsonb;cfg jsonb;body text;k text;w text;rowid uuid;ids jsonb;sc mortplash_private.remix_mini_scores%rowtype;elapsed bigint;pos numeric;target numeric;quality numeric;award integer;lim integer;")
s=s.replace(" if action='state' then", " k:=r.remix_data->>'kind';\n"+(r/'backend/remix-actions.sql').read_text()+"\n if action='state' then")
s=s.replace("  insert into mortplash_private.party_answers(room_code", "  select secret into w from mortplash_private.party_writers where matchup_id=own_mid and player_id=me.id;\n  if w is not null and not mortplash_private.remix_contains(_request->'lines'->>0,w) then return mortplash_private.error_response(400,case when r.question_language='nb' then 'Husk det hemmelige ordet: ' else 'Include your secret word: ' end||w);end if;\n  insert into mortplash_private.party_answers(room_code")
a=s.index(" elsif action='vote' then")
b=s.index(" elsif action in ('open_vote'",a)
s=s[:a]+(r/'backend/remix-vote.sql').read_text()+s[b:]
route='''
create or replace function public.mortplash_api(_request jsonb,_gateway_key text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r mortplash_private.rooms%rowtype;begin
 if _request->>'action' in ('create','session') then
  if _request->>'flowVersion'='4' then return mortplash_private.remix_api(_request,_gateway_key);elsif _request->>'flowVersion'='3' then return mortplash_private.party_api(_request,_gateway_key);else return mortplash_private.sequential_route(_request,_gateway_key);end if;
 end if;
 select * into r from mortplash_private.rooms where code=upper(coalesce(_request->>'code',''));
 if r.remix_flow or (r.phase='lobby' and _request->>'flowVersion'='4') then return mortplash_private.remix_api(_request,_gateway_key);end if;
 if r.party_flow or (r.phase='lobby' and _request->>'flowVersion'='3') then return mortplash_private.party_api(_request,_gateway_key);end if;
 return mortplash_private.sequential_route(_request,_gateway_key);end;$$;
revoke all on all functions in schema mortplash_private from public,anon,authenticated;
grant execute on all functions in schema mortplash_private to service_role;
revoke all on function public.mortplash_api(jsonb,text) from public,anon,authenticated;
grant execute on function public.mortplash_api(jsonb,text) to service_role;
notify pgrst,'reload schema';
'''
(r/'backend/remix-update.sql').write_text('begin;\n'+(r/'backend/remix-core.sql').read_text()+'\n'+(r/'backend/remix-state.sql').read_text()+'\n'+s+'\n'+route+'commit;\n')
print('Prepared v4 migration')
