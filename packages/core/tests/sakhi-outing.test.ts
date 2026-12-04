// Sakhi's everyday outings: "suggest some good places near me" opens the Safe Map's real place search (find_places),
// never invents places, ratings or showtimes, and never takes over a safety message.
import { describe, it, expect } from 'vitest';
import { createSakhi } from '../src/sakhi/brain.ts';
import { TOOLS } from '../src/sakhi/tools.ts';

const say = (q: string, lang: 'en' | 'te' | 'hi' = 'en') => createSakhi({ lang }).respond(q) as unknown as { intent: string; text: string; action?: { tool: string; args: Record<string, unknown> } };

describe('Sakhi outings', () => {
  it('opens the map search for places near her, by kind, in three languages', () => {
    expect(say('Hey Sakhi, suggest some good places near me')).toMatchObject({ intent: 'outing', action: { tool: 'find_places', args: { category: 'cafe' } } });
    expect(say('any movie theatre near me').action?.args).toEqual({ category: 'cinema' });
    expect(say('restaurant nearby for dinner').action?.args).toEqual({ category: 'restaurant' });
    expect(say('పార్క్ దగ్గరలో ఉందా', 'te').action?.args).toEqual({ category: 'park' });
    expect(say('मेरे पास अच्छी जगह बताओ', 'hi').intent).toBe('outing');
  });
  it('is honest about what it does not have', () => {
    expect(say('is there a cafe nearby?').text).toMatch(/don't have ratings/);
    expect(say('cinema near me').text).toMatch(/don't have showtimes/);
  });
  it('never takes over safety messages or plain off-topic chat', () => {
    expect(say('a man is following me near the park').intent).toBe('danger_now');
    expect(say('the cab driver is going a different way near the mall, I am scared').intent).toBe('danger_now');
    expect(say('recommend a movie').intent).toBe('out_of_scope');
    expect(say('nearest police station').action?.tool).not.toBe('find_places');
  });
  it('map requests: directions, travel times and sharing her own location go to the right tool', () => {
    expect(say('Find a cinema and show the route.').action).toMatchObject({ tool: 'find_places', args: { category: 'cinema' } });
    expect(say('Compare travel time.')).toMatchObject({ intent: 'directions', action: { tool: 'open_screen', args: { feature: 'route' } } });
    expect(say('Share my location with Amma.')).toMatchObject({ intent: 'share_location', action: { tool: 'share_live_location' } });
    expect(say('my husband shares my location without asking me').intent).not.toBe('share_location'); // someone else tracking her is not a share request
    expect(say('the driver took a different route and I am scared').intent).toBe('danger_now');
  });
  it('the tool only accepts known categories and needs no extra confirmation (it only opens a search)', () => {
    expect(TOOLS.find_places.params.category.enum).toEqual(['cafe', 'restaurant', 'cinema', 'park', 'pharmacy', 'transit', 'store']);
    expect(TOOLS.find_places.executor).toBe('app');
  });
});
