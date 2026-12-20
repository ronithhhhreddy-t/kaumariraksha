-- v8 · fix for 0015, forward-only. register_relay_key created a NEW device row with is_demo = true, so a phone that
-- registered its relay key before its first SOS would have every later real SOS flagged as demo (sos_ingest keeps a
-- demo device demo). The app now says whether it is in demo mode, like sos_ingest's first sync does.
drop function if exists public.register_relay_key(text, text, text);
create or replace function public.register_relay_key(p_device_token text, p_public_key text, p_platform text default 'ios', p_demo boolean default true) returns boolean
language plpgsql security definer set search_path = '' as $$
declare dev_id uuid; dev public.devices; h text;
begin
  begin dev_id := split_part(p_device_token, '.', 1)::uuid; exception when others then raise exception 'device token malformed' using errcode = '22023'; end;
  if char_length(split_part(p_device_token, '.', 2)) < 32 then raise exception 'device token malformed' using errcode = '22023'; end if;
  if p_public_key !~ '^[A-Za-z0-9_-]{43}$' then raise exception 'bad key' using errcode = '22023'; end if;
  -- callable without an account, so it is rate limited per caller address and per device
  if not public.rate_limit_hit('relaykey:ip:' || coalesce(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), 'none'), 20, 3600)
     or not public.rate_limit_hit('relaykey:dev:' || dev_id::text, 6, 3600) then
    raise exception 'rate limited' using errcode = '54000';
  end if;
  h := encode(extensions.digest(split_part(p_device_token, '.', 2), 'sha256'), 'hex');
  select * into dev from public.devices where id = dev_id;
  if not found then
    insert into public.devices (id, user_id, secret_hash, platform, is_demo, relay_public_key)
      values (dev_id, auth.uid(), h, case when p_platform in ('ios', 'android') then p_platform else 'ios' end, coalesce(p_demo, true), p_public_key);
  elsif dev.secret_hash <> h or dev.revoked_at is not null then
    raise exception 'device not authorised' using errcode = '42501';
  else
    update public.devices set relay_public_key = p_public_key, last_seen_at = now(), user_id = coalesce(user_id, auth.uid()) where id = dev_id;
  end if;
  return true;
end $$;
revoke execute on function public.register_relay_key(text, text, text, boolean) from public;
grant execute on function public.register_relay_key(text, text, text, boolean) to anon, authenticated, service_role;
