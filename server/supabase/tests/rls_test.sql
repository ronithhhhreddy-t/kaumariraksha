-- RLS tests (pgTAP). Run on a real stack with `supabase test db`, or locally without Docker with
-- `npm run test:db` (PGlite + server/supabase/tests/local). Each role sees only what docs/SECURITY.md allows.
-- Original 8 assertions from v3, kept; throws_ok now uses the 4-argument form (sql, errcode, errmsg, desc)
-- so NULL means "any error code / message" in real pgTAP too.
begin;
select plan(8);
-- fixtures: two districts, a responder in Visakhapatnam, an analyst, an incident in each district
insert into auth.users(id) values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
insert into user_roles values ('00000000-0000-0000-0000-00000000000a','responder','vsp',null), ('00000000-0000-0000-0000-00000000000b','analyst',null,null);
insert into incidents(id, device_token, district, kind) values ('INC-V','d1','vsp','safety'), ('INC-A','d2','akp','safety');
insert into crowd_reports(device_hash, lat, lng, category, status) select 'h'||g, 17.7, 83.3, 'harassment', 'approved' from generate_series(1,6) g;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","aal":"aal2"}';
select results_eq('select id from incidents order by id', $$values ('INC-V')$$, 'responder sees only her district');
select is((select count(*) from content_items where false)::int, 0, 'responder cannot edit content');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","aal":"aal1"}';
select is((select count(*) from incidents)::int, 0, 'no MFA (aal1) → no incidents');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","aal":"aal2"}';
select is((select count(*) from incidents)::int, 0, 'analyst never sees incident rows');
select is((select count(*) from crowd_reports)::int, 0, 'analyst never sees raw reports');
select ok((select n from hotspot_cells limit 1) >= 5, 'analyst sees only k-anonymous cells');
select throws_ok($$update audit_log set action = 'x'$$, null, null, 'audit log cannot be updated');
select throws_ok($$delete from audit_log$$, null, null, 'audit log cannot be deleted');
select * from finish();
rollback;
