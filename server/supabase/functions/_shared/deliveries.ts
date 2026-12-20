// Records server messages in message_deliveries (migration 0013). Claim first, send second: the unique
// idempotency key means two overlapping syncs can never both send to the same person.
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { EXPIRY_MS, idempotencyKey, maskNumber, recipientHash, type Channel, type DeliveryState, type Purpose, type SendOutcome } from './messaging.ts';

export interface Claim { id: string; key: string }
/** null = this message was already claimed (sent, in flight, or finished): do not send again. */
export async function claimDelivery(admin: SupabaseClient, p: { channel: Channel; purpose: Purpose; scope: string; to: string; provider: string; userId?: string | null; incidentId?: string | null; contactId?: string | null }): Promise<Claim | null> {
  const key = await idempotencyKey(p);
  const { data, error } = await admin.from('message_deliveries').insert({
    idempotency_key: key, channel: p.channel, purpose: p.purpose, provider: p.provider, user_id: p.userId ?? null, incident_id: p.incidentId ?? null,
    contact_id: p.contactId ?? null, recipient_masked: maskNumber(p.to), recipient_hash: await recipientHash(p.to), state: 'queued_server',
    expires_at: new Date(Date.now() + EXPIRY_MS[p.purpose]).toISOString(),
  }).select('id').maybeSingle();
  if (error) return null; // unique violation = duplicate; any other error = do not risk a double send
  return data ? { id: data.id as string, key } : null;
}

export async function finishDelivery(admin: SupabaseClient, claim: Claim, out: SendOutcome & { attempts?: number }): Promise<DeliveryState> {
  await admin.from('message_deliveries').update({
    state: out.state, provider_ref: out.ref ?? null, provider_status: out.providerStatus ?? null, attempts: out.attempts ?? 1,
    last_error: out.error ?? null, updated_at: new Date().toISOString(), delivered_at: out.state === 'delivered' ? new Date().toISOString() : null,
  }).eq('id', claim.id);
  await admin.from('message_delivery_events').insert({ delivery_id: claim.id, state: out.state, provider_status: out.providerStatus ?? null, error_code: out.error?.slice(0, 40) ?? null, provider_event_id: `send:${out.attempts ?? 1}` });
  return out.state;
}
