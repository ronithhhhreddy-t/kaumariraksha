-- Append-only, hash-chained audit log: insert only (no update / delete policy), each row hashes the previous.
create table audit_log (seq bigserial primary key, at timestamptz not null default now(), actor uuid, role text, action text not null, target text, reason text, ip inet, prev text not null, hash text not null);
alter table audit_log enable row level security;
create policy audit_insert on audit_log for insert with check (auth.uid() = actor);
create policy audit_read on audit_log for select using (mfa_ok() and (has_role('auditor') or has_role('super_admin')));
revoke update, delete on audit_log from authenticated, anon;

create or replace function audit_chain() returns trigger language plpgsql as $$
declare p text;
begin
  select hash into p from audit_log order by seq desc limit 1 for update;
  new.prev := coalesce(p, repeat('0', 64));
  new.hash := encode(extensions.digest(new.prev || coalesce(new.actor::text,'') || new.action || coalesce(new.target,'') || coalesce(new.reason,'') || new.at::text, 'sha256'), 'hex');
  return new;
end $$;
create trigger audit_chain before insert on audit_log for each row execute function audit_chain();

-- verify: returns the first broken seq, or null when the chain is intact
create or replace function audit_verify() returns bigint language plpgsql stable as $$
declare r record; p text := repeat('0', 64);
begin
  for r in select * from audit_log order by seq loop
    if r.prev <> p or r.hash <> encode(extensions.digest(r.prev || coalesce(r.actor::text,'') || r.action || coalesce(r.target,'') || coalesce(r.reason,'') || r.at::text, 'sha256'), 'hex') then return r.seq; end if;
    p := r.hash;
  end loop;
  return null;
end $$;

-- two-person approvals for safety-critical changes
create table approvals (id bigserial primary key, kind text not null, target text not null, after jsonb, requested_by uuid not null, approvers uuid[] not null default '{}', created_at timestamptz default now());
alter table approvals enable row level security;
create policy appr_read on approvals for select using (mfa_ok());
create or replace function approvals_needed(k text) returns int language sql immutable as $$ select case when k in ('helpline','emergency_number') then 2 when k = 'normal' then 0 else 1 end $$;
create or replace function approve_change(id bigint) returns int language plpgsql security definer set search_path = public as $$
declare a approvals;
begin
  select * into a from approvals where approvals.id = approve_change.id for update;
  if a.requested_by = auth.uid() then raise exception 'cannot approve your own change'; end if;
  if auth.uid() = any(a.approvers) then raise exception 'already approved'; end if;
  update approvals set approvers = approvers || auth.uid() where approvals.id = approve_change.id;
  insert into audit_log(actor, action, target) values (auth.uid(), 'change.approve', a.target);
  return coalesce(array_length(a.approvers, 1), 0) + 1;
end $$;
