CREATE OR REPLACE FUNCTION public.mortplash_web_api(_request jsonb, _host_token text, _player_token text, _client_ip text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
  action text:=_request->>'action';
  host_name text;
  login_name text;
  supplied_password text;
  stored_hash text;
  secret_token text;
  hashed_token text;
  ip_key text;
  gateway_key text;
  verified_request jsonb;
begin
  if jsonb_typeof(_request)<>'object' or action is null then return mortplash_private.error_response(400,'Invalid request.'); end if;
  hashed_token:=encode(extensions.digest(coalesce(_host_token,''),'sha256'),'hex');
  if action='logout' then
    delete from mortplash_private.web_sessions where token_hash=hashed_token;
    return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true));
  end if;
  if action='login' then
    if jsonb_typeof(_request->'username') is distinct from 'string' or jsonb_typeof(_request->'password') is distinct from 'string' then
      return mortplash_private.error_response(401,'Incorrect username or password.');
    end if;
    login_name:=_request->>'username'; supplied_password:=_request->>'password';
    if char_length(login_name)>64 or octet_length(supplied_password)>72 then return mortplash_private.error_response(401,'Incorrect username or password.'); end if;
    select password_hash into stored_hash from mortplash_private.web_hosts where username=login_name;
    if stored_hash is null then return mortplash_private.error_response(401,'Incorrect username or password.'); end if;
    ip_key:='ip:'||encode(extensions.digest(left(coalesce(_client_ip,'unknown'),256),'sha256'),'hex');
    if not mortplash_private.web_login_limit(ip_key,8) then return mortplash_private.error_response(429,'Too many login attempts. Wait ten minutes and try again.'); end if;
    if not mortplash_private.web_login_limit('host:'||login_name,30) then return mortplash_private.error_response(429,'Too many login attempts. Wait ten minutes and try again.'); end if;
    if extensions.crypt(supplied_password,stored_hash)<>stored_hash then return mortplash_private.error_response(401,'Incorrect username or password.'); end if;
    delete from mortplash_private.web_login_limits where key=ip_key or reset_at<now_ms-600000;
    delete from mortplash_private.web_sessions where expires_at<=now_ms;
    secret_token:=encode(extensions.gen_random_bytes(32),'hex');
    insert into mortplash_private.web_sessions(token_hash,host_user,expires_at)
    values(encode(extensions.digest(secret_token,'sha256'),'hex'),login_name,now_ms+28800000);
    return jsonb_build_object('status',200,'data',jsonb_build_object('ok',true,'hostToken',secret_token));
  end if;
  select host_user into host_name from mortplash_private.web_sessions where token_hash=hashed_token and expires_at>now_ms;
  select value into gateway_key from mortplash_private.settings where key='web_gateway_key';
  if gateway_key is null then return mortplash_private.error_response(503,'The game is getting ready. Please try again shortly.'); end if;
  -- Neither host identity nor a player identity can be supplied in JSON.
  -- The host comes from a valid server-side session, players from their token.
  verified_request:=(_request-'host'-'hostToken'-'playerToken'-'password')||jsonb_build_object('host',host_name,'playerToken',coalesce(_player_token,''));
  return public.mortplash_api(verified_request,gateway_key);
end;
$function$

