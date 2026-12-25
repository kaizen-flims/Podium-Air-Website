-- Apply after community.sql. Only the Edge Function can call this RPC.
create extension if not exists pgcrypto with schema extensions;
create table pa_board.developer_password (
  singleton boolean primary key default true check(singleton),
  verifier text not null
);
alter table pa_board.developer_password enable row level security;
revoke all on pa_board.developer_password from public, anon, authenticated;
grant select, insert, update on pa_board.developer_password to service_role;
grant insert, update, delete on pa_board.operator_session to service_role;
create index if not exists reports_merge_target on pa_board.reports(target);

-- A recovery code must be created by a project operator. It is independent
-- of the browser session, single-use and never sufficient to read reports.
create table pa_board.password_setup (
  singleton boolean primary key default true check(singleton),
  fingerprint text not null, expires timestamptz not null
);
alter table pa_board.password_setup enable row level security;
revoke all on pa_board.password_setup from public, anon, authenticated;
grant select, delete on pa_board.password_setup to service_role;
create or replace function pa_board.issue_key() returns text language plpgsql security invoker
set search_path = pg_catalog, pa_board as $$
declare token text := gen_random_uuid()::text || gen_random_uuid()::text;
begin
  insert into pa_board.password_setup(fingerprint,expires)
    values(encode(sha256(convert_to(token,'UTF8')),'hex'),now()+interval '30 minutes')
  on conflict(singleton) do update set fingerprint=excluded.fingerprint,expires=excluded.expires;
  return token;
end $$;
revoke all on function pa_board.issue_key() from public,anon,authenticated,service_role;

create function public.pa_developer(action text, network text, credential text, proof text, session_hash text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,pa_board as $$
declare
  stored text;
  hits_now int;
  b text;
begin
  if action='logout' then
    delete from pa_board.operator_session where fingerprint=proof;
    return '{"ok":true}';
  end if;
  if action not in ('login','setup') or action is null or credential is null
     or credential !~ '^[a-f0-9]{64}$' or session_hash is null or session_hash !~ '^[a-f0-9]{64}$'
     or network is null then return '{"error":"Invalid request."}'; end if;

  -- Bound expensive password verification across callers and per network.
  delete from pa_board.limits where expires<=now();
  foreach b in array array['dev:'||action||':all','dev:'||action||':'||network] loop
    insert into pa_board.limits as lim values(b,now()+interval '10 minutes',1)
      on conflict(bucket) do update set hits=lim.hits+1 returning hits into hits_now;
    if hits_now > (case when b like '%:all' then 40 else 8 end) then
      return '{"error":"Too many attempts. Try again in 10 minutes."}';
    end if;
  end loop;

  if action='setup' then
    delete from pa_board.password_setup where fingerprint=proof and expires>now();
    if not found then return '{"error":"Invalid or expired setup code."}'; end if;
    insert into pa_board.developer_password(verifier)
      values(extensions.crypt(credential,extensions.gen_salt('bf',12)))
      on conflict(singleton) do update set verifier=excluded.verifier;
  else
    select verifier into stored from pa_board.developer_password where singleton for share;
    if stored is null or extensions.crypt(credential,stored) is distinct from stored then
      return '{"error":"Incorrect developer password."}';
    end if;
  end if;
  delete from pa_board.limits where bucket='dev:'||action||':'||network;
  insert into pa_board.operator_session(fingerprint,expires)
    values(session_hash,now()+interval '12 hours')
    on conflict(singleton) do update set fingerprint=excluded.fingerprint,expires=excluded.expires;
  return '{"ok":true}';
end $$;
revoke all on function public.pa_developer(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.pa_developer(text,text,text,text,text) to service_role;
