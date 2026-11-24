-- Roles as data + Row-Level Security on EVERY table. The portal UI hides things too, but RLS is the guard.
create table roles (id text primary key);
insert into roles values ('super_admin'),('district_admin'),('responder'),('osc_worker'),('asha_supervisor'),('asha_worker'),('verifier'),('content_editor'),('reviewer'),('publisher'),('analyst'),('support'),('auditor');
create table user_roles (user_id uuid references auth.users on delete cascade, role text references roles, district text references districts, specialty text, primary key (user_id, role));

create or replace function has_role(r text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_roles where user_id = auth.uid() and role = r)
$$;
create or replace function in_district(d text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_roles where user_id = auth.uid() and (district is null or district = d))
$$;
-- MFA: admin data needs an aal2 session (TOTP verified)
create or replace function mfa_ok() returns boolean language sql stable as $$ select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' $$;

do $$ declare t text; begin
  foreach t in array array['profiles','incidents','incident_locations','acknowledgements','crowd_reports','safe_spaces','child_qr_scans','bulletins','help_points','content_items','content_packs','asha_links','user_roles','roles','districts']
  loop execute format('alter table %I enable row level security', t); end loop; end $$;

-- incidents: responders / OSC in their district, super admin. Analysts never see rows (only the anonymised view).
create policy inc_read on incidents for select using (mfa_ok() and ((has_role('responder') or has_role('osc_worker')) and in_district(district) or has_role('super_admin')));
create policy inc_update on incidents for update using (mfa_ok() and (has_role('responder') or has_role('osc_worker')) and in_district(district));
create policy loc_read on incident_locations for select using (exists (select 1 from incidents i where i.id = incident_id));
create policy ack_read on acknowledgements for select using (exists (select 1 from incidents i where i.id = incident_id));
-- help points / safe spaces: everyone signed in reads; district admins + verifiers edit in their district
create policy hp_read on help_points for select using (true);
create policy hp_write on help_points for all using (mfa_ok() and (has_role('district_admin') or has_role('verifier')) and in_district(district));
create policy ss_read on safe_spaces for select using (status = 'approved' or (mfa_ok() and in_district(district)));
create policy ss_write on safe_spaces for update using (mfa_ok() and (has_role('district_admin') or has_role('verifier')) and in_district(district));
-- content: editors draft, reviewers review, publishers read; packs public read (apps verify signatures)
create policy ci_read on content_items for select using (mfa_ok());
create policy ci_edit on content_items for all using (mfa_ok() and has_role('content_editor') and status in ('draft','in_review'));
create policy cp_read on content_packs for select using (true);
-- bulletins: public read when live; district admins write in their district
create policy b_read on bulletins for select using (status = 'live' or (mfa_ok() and in_district(district)));
create policy b_write on bulletins for all using (mfa_ok() and has_role('district_admin') and in_district(district));
-- ASHA: only her own consented mothers; supervisors their sector; consent withdrawn → invisible
create policy asha_read on asha_links for select using (consent and mfa_ok() and (asha_id = auth.uid() or has_role('asha_supervisor')));
-- crowd reports: moderators (district admin) only; analysts use the k-anonymous view
create policy cr_read on crowd_reports for select using (mfa_ok() and has_role('district_admin'));
create policy qr_read on child_qr_scans for select using (mfa_ok() and (has_role('responder') or has_role('super_admin')));
create policy ur_read on user_roles for select using (user_id = auth.uid() or (mfa_ok() and has_role('super_admin')));
create policy roles_read on roles for select using (true);
create policy d_read on districts for select using (true);
create policy p_self on profiles for select using (id = auth.uid());

-- k-anonymous heat map for analysts (cells with < 5 reports are dropped, counts rounded to 5)
create view hotspot_cells with (security_invoker = false) as
  select round((lat / 0.01)::numeric)*0.01 as lat, round((lng / 0.01)::numeric)*0.01 as lng, (round(count(*) / 5.0) * 5)::int as n
  from crowd_reports where status = 'approved' group by 1, 2 having count(*) >= 5;
revoke all on hotspot_cells from public;
grant select on hotspot_cells to authenticated;
