-- 0011 — trusted-contact invitations: no takeover through a leftover link.
-- Found by server/supabase/live/invitation-security.test.ts (27 Nov 2026): with two open invitations for the same
-- contact, after K accepted the first, a stranger holding the second link could accept it and replace K as the
-- contact (contact_user_id switched to the stranger). Now:
--   · a contact that is already ACTIVE cannot be answered again through any link (she removes and re-adds him
--     to change who it is);
--   · answering one invitation (accept or decline) voids every other open invitation for that contact
--     (accepted_at set, accepted_by left null = "voided, never used").
-- Function replacement only: no table or data change.
create or replace function public.accept_contact_invitation(p_token text, p_accept boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); inv public.contact_invitations; c public.trusted_contacts;
begin
  if me is null then raise exception 'sign in required' using errcode = '42501'; end if;
  select * into inv from public.contact_invitations
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') for update;
  if not found or inv.accepted_at is not null or inv.expires_at < now() then raise exception 'invitation invalid or expired' using errcode = '22023'; end if;
  select * into c from public.trusted_contacts where id = inv.contact_id for update;
  if c.owner_id = me then raise exception 'cannot accept your own invitation' using errcode = '42501'; end if;
  if c.status = 'active' then raise exception 'invitation invalid or expired' using errcode = '22023'; end if;
  update public.contact_invitations set accepted_at = now(), accepted_by = me where id = inv.id;
  update public.contact_invitations set accepted_at = now() where contact_id = c.id and accepted_at is null and id <> inv.id;
  update public.trusted_contacts set contact_user_id = case when p_accept then me end, status = case when p_accept then 'active' else 'declined' end where id = c.id;
  return c.id;
end $$;
revoke execute on function public.accept_contact_invitation(text, boolean) from public, anon;
grant execute on function public.accept_contact_invitation(text, boolean) to authenticated;
