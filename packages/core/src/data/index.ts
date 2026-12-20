// Data packs (help points, helplines, schemes, legal library, MCP-card health data). Each record carries
// verified / source / verified_on. The admin portal publishes newer signed versions as content packs.
export * from './helplines.js';
export * from './help-points.js';
export * from './schemes.js';
export * from './health.js';
export * from './legal-kb.js';
export * from './rights-qa.ts';
export * from './demo-reports.js';
export * from './schemes-extra.ts';
export const EMERGENCY = { police: '112', women: '181', child: '1098', cyber: '1930', ambulance: '108', pregnancy: '102', mental: '14416', legal: '15100' } as const;
