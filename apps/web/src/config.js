// Build-time configuration. Values come from .env (see .env.example).
// No secrets belong here: everything in this file ships to the browser.

const env = import.meta.env || {};

export const config = {
  /** n8n webhook (assistant, SOS dispatch, summaries). Empty = local fallbacks only. */
  n8nUrl: (env.VITE_N8N_URL || '').trim(),
  /** Optional tag sent as a header so n8n can drop unrelated traffic. Not a secret: it is visible in the bundle. */
  n8nClientTag: (env.VITE_N8N_CLIENT_TAG || '').trim(),
  /** Demo mode is on unless explicitly disabled at build time. The Settings switch can change it at runtime. */
  demoDefault: (env.VITE_DEMO_MODE ?? 'true') !== 'false',
  /** Pilot city: Visakhapatnam. */
  city: { name: 'Visakhapatnam', lat: 17.6868, lng: 83.2185, zoom: 13 },
  version: '2.0.0',
};

export const EMERGENCY = { police: '112', women: '181', child: '1098', cyber: '1930', ambulance: '108', mental: '14416', legal: '15100' };
