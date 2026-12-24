-- Apply once, transactionally. No changes to Cloud accounts, sync or remote config.
begin;
create schema pa_board;
revoke all on schema pa_board from public, anon, authenticated;
grant usage on schema pa_board to service_role;

create table pa_board.reports (
 id integer generated always as identity primary key,
 created timestamptz not null default now(),
 author text not null, name text not null, kind text not null check(kind in ('bug','idea')),
 title text not null, category text not null, description text not null,
 steps text, device text, android text, version text, frequency text,
 status text not null default 'Pending' check(status in
 ('Pending','Open','Investigating','In progress','Fix ready','Resolved','Hidden','Merged')),
 release text, priority text check(priority in ('Low','Medium','High','Critical')),
 target integer references pa_board.reports
);
create index reports_status on pa_board.reports(status,id desc);
create table pa_board.attachments (
 report integer primary key references pa_board.reports on delete cascade,
 images jsonb not null
);
create table pa_board.comments (
 id integer generated always as identity primary key,
 report integer not null references pa_board.reports on delete cascade,
 created timestamptz not null default now(),
 name text not null, body text not null, official boolean not null,
 flagged boolean not null default false, hidden boolean not null default false
);
create index discussion on pa_board.comments(report,id);
create table pa_board.votes (
 report integer references pa_board.reports on delete cascade, voter text, primary key(report,voter)
);
create table pa_board.limits (
 bucket text primary key, expires timestamptz not null, hits integer not null
);
create index expiry on pa_board.limits(expires);
alter table pa_board.reports enable row level security;
alter table pa_board.attachments enable row level security;
alter table pa_board.comments enable row level security;
alter table pa_board.votes enable row level security;
alter table pa_board.limits enable row level security;
grant select,insert,update,delete on all tables in schema pa_board to service_role;
grant usage on all sequences in schema pa_board to service_role;

-- Only the project operator can issue a developer session in the SQL editor.
create table pa_board.operator_session (
 singleton boolean primary key default true check(singleton),
 fingerprint text not null,
 expires timestamptz not null
);
alter table pa_board.operator_session enable row level security;
revoke all on pa_board.operator_session from public, anon, authenticated, service_role;
grant select on pa_board.operator_session to service_role;
create function pa_board.issue_key() returns text language plpgsql security invoker
set search_path = pg_catalog, pa_board as $$
declare token text := gen_random_uuid()::text || gen_random_uuid()::text;
begin
 insert into pa_board.operator_session(fingerprint,expires)
 values(encode(sha256(convert_to(token,'UTF8')),'hex'),now()+interval '12 hours')
 on conflict(singleton) do update set fingerprint=excluded.fingerprint,expires=excluded.expires;
 return token;
end $$;
revoke all on function pa_board.issue_key() from public,anon,authenticated,service_role;

-- The Edge Function constructs these arguments. Never grant client roles execute.
create function public.pa_community(payload jsonb, visitor text, network text, operator_hash text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, pa_board as $$
declare
 moderator boolean := false;
 op text := payload->>'op';
 rid int := (payload->>'id')::int;
 cid int := (payload->>'comment')::int;
 dest int := (payload->>'target')::int;
 r pa_board.reports;
 cap int;
 hits_now int;
 result jsonb;
 needle text := lower(coalesce(payload->>'q',''));
 ordering text := payload->>'sort';
 start_at int := coalesce((payload->>'offset')::int,0);
begin
 if operator_hash is not null then
   select exists(select 1 from pa_board.operator_session where fingerprint=operator_hash and expires>now()) into moderator;
   if not moderator then return '{"error":"Invalid or expired developer key."}'; end if;
 end if;
 if op in ('list','detail') then
   select coalesce(jsonb_agg(item),'[]') into result from (
     select jsonb_build_object(
       'id',a.id,'title',a.title,'category',a.category,'kind',a.kind,'created',a.created,
       'status',a.status,'release',a.release,'name',a.name,'votes',v.total,'voted',coalesce(v.mine,false),
       'comments',c.total,'mine',a.author=visitor
     ) || case when moderator then jsonb_build_object('flags',c.flags,'priority',a.priority,
       'urgent',a.category in ('Crashes','Data loss') or a.description ~* 'data loss|security|crash') else '{}'::jsonb end
     || case when op='detail' then jsonb_build_object('description',a.description,'steps',a.steps,
       'version',a.version,'device',a.device,'android',a.android,'frequency',a.frequency,'target',a.target)
       else '{}'::jsonb end as item
     from pa_board.reports a
     cross join lateral (select count(*) total,bool_or(voter=visitor) mine from pa_board.votes where report=a.id) v
     cross join lateral (select count(*) filter(where not hidden) total,
       count(*) filter(where flagged and not hidden) flags from pa_board.comments where report=a.id) c
     where (moderator or a.status not in ('Pending','Hidden','Merged') or
       (a.author=visitor and a.status in ('Pending','Merged')))
     and (case when op='detail' then a.id=rid else
       (case ordering when 'Review' then moderator and (a.status='Pending' or c.flags>0)
        when 'Resolved' then a.status='Resolved' when 'My reports' then a.author=visitor
        when 'All' then moderator else a.status not in ('Resolved','Hidden','Merged') end)
       and (payload->>'kind' is null or a.kind=payload->>'kind')
       and (needle='' or strpos(lower(a.title||' '||a.category||' pa-'||a.id),needle)>0)
     end)
     order by case when ordering='Most affected' then v.total end desc,
       case when ordering='Trending' then (v.total+least(c.total,10)*0.25) /
         (1+extract(epoch from (now()-a.created))/604800) end desc, a.id desc
     limit 21 offset (case when op='list' then start_at else 0 end)
   ) s;
   if op='list' then return jsonb_build_object('items',result); end if;
   if jsonb_array_length(result)=0 then return '{"error":"Report unavailable."}'; end if;
   return (result->0) || jsonb_build_object('thread',(
      select coalesce(jsonb_agg(t),'[]') from (
        select id,created,name,body,official,moderator and flagged as flagged
        from pa_board.comments where report=rid and not hidden order by id limit 51 offset start_at
      ) t
   )) || case when moderator then jsonb_build_object('images',
     (select images from pa_board.attachments where report=rid)) else '{}'::jsonb end;
 end if;

 if not moderator then
   cap := case op when 'submit' then 5 when 'comment' then 30 when 'flag' then 15 when 'vote' then 100 else 0 end;
   if cap=0 then return '{"error":"Developer access required."}'; end if;
   delete from pa_board.limits where expires<now();
   insert into pa_board.limits as lim values(network||op,now()+interval '1 hour',1)
     on conflict(bucket) do update set hits=lim.hits+1 returning hits into hits_now;
   if hits_now>cap then return '{"error":"Too many requests. Try again in an hour."}'; end if;
 end if;
 if op='submit' then
   insert into pa_board.reports(author,name,kind,title,category,description,steps,device,android,version,frequency)
     values(visitor,payload->>'name',payload->>'kind',payload->>'title',payload->>'category',
       payload->>'description',payload->>'steps',payload->>'device',payload->>'android',
       payload->>'version',payload->>'frequency') returning id into rid;
   insert into pa_board.votes values(rid,visitor);
   if jsonb_array_length(payload->'images')>0 then
     insert into pa_board.attachments values(rid,payload->'images');
   end if;
   return jsonb_build_object('id',rid);
 end if;

 if op='merge' and moderator then
   perform 1 from pa_board.reports where id in (rid,dest) order by id for update;
 end if;
 select * into r from pa_board.reports where id=rid for update;
 if not found or (not moderator and r.status in ('Pending','Hidden','Merged')) then
   return '{"error":"Report unavailable."}';
 end if;
 if op='vote' then
   if (payload->>'active')::boolean then
     insert into pa_board.votes values(rid,visitor) on conflict do nothing;
   elsif visitor<>r.author then
     delete from pa_board.votes where report=rid and voter=visitor;
   end if;
 elsif op='comment' then
   insert into pa_board.comments(report,name,body,official) values(rid,
     case when moderator then 'Podium Air' else payload->>'name' end,payload->>'body',moderator);
 elsif op='flag' then
   update pa_board.comments set flagged=true where report=rid and id=cid and not official and not hidden;
 elsif moderator and op in ('remove','dismiss') then
   update pa_board.comments set flagged=false,hidden=(op='remove') where report=rid and id=cid;
 elsif moderator and op='update' and r.status<>'Merged' then
   update pa_board.reports set status=payload->>'status',release=payload->>'release',
     priority=payload->>'priority' where id=rid;
 elsif moderator and op='merge' and rid<>dest and r.status<>'Merged'
    and exists(select 1 from pa_board.reports where id=dest and kind=r.kind and status not in ('Pending','Hidden','Merged')) then
   insert into pa_board.votes select dest,voter from pa_board.votes where report=rid on conflict do nothing;
   delete from pa_board.votes where report=rid;
   update pa_board.comments set report=dest where report=rid;
   update pa_board.reports set status='Merged',target=dest where id=rid;
   update pa_board.reports set target=dest where target=rid;
 else return '{"error":"Action unavailable. Check the destination and status."}';
 end if;
 return jsonb_build_object('id',rid);
end $$;
revoke all on function public.pa_community(jsonb,text,text,text) from public,anon,authenticated;
grant execute on function public.pa_community(jsonb,text,text,text) to service_role;
commit;
