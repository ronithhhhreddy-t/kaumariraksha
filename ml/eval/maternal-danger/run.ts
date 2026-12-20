// R2.4: 20-Scenario Maternal Danger-Sign Evaluation Sheet Generator
// NOTE: Runs the deterministic rule engine across 20 clinical scenarios aligned with MoHFW MCP Card.
// Faculty medical review is explicitly marked PENDING (never fabricated).
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assessDangerSigns, type SymptomAnswer, type DangerSeverity } from '../../../packages/core/src/maternal.ts';

interface Scenario {
  id: string;
  description: string;
  answers: Record<string, SymptomAnswer>;
  expectedSeverity: DangerSeverity;
  expectedPhcAdvice: boolean;
}

const SCENARIOS: Scenario[] = [
  { id: 'S01', description: 'Vaginal bleeding in 2nd trimester', answers: { 'p-bleed': 'yes' }, expectedSeverity: 'critical_emergency', expectedPhcAdvice: true },
  { id: 'S02', description: 'Heavy bleeding after delivery', answers: { 'p-bleed': 'yes' }, expectedSeverity: 'critical_emergency', expectedPhcAdvice: true },
  { id: 'S03', description: 'Swelling of face and hands', answers: { 'p-swell': 'yes' }, expectedSeverity: 'urgent_phc', expectedPhcAdvice: true },
  { id: 'S04', description: 'High fever in pregnancy', answers: { 'p-fever': 'yes' }, expectedSeverity: 'urgent_phc', expectedPhcAdvice: true },
  { id: 'S05', description: 'Reduced fetal movement', answers: { 'p-move': 'yes' }, expectedSeverity: 'urgent_phc', expectedPhcAdvice: true },
  { id: 'S06', description: 'Severe headache only', answers: { 'p-head': 'yes' }, expectedSeverity: 'urgent_phc', expectedPhcAdvice: true },
  { id: 'S07', description: 'Blurred vision / seeing spots', answers: { 'p-vision': 'yes' }, expectedSeverity: 'critical_emergency', expectedPhcAdvice: true },
  { id: 'S08', description: 'Convulsions / fits', answers: { 'p-fits': 'yes' }, expectedSeverity: 'critical_emergency', expectedPhcAdvice: true },
  { id: 'S09', description: 'Shortness of breath / difficulty breathing', answers: { 'p-breath': 'yes' }, expectedSeverity: 'critical_emergency', expectedPhcAdvice: true },
  { id: 'S10', description: 'Severe anaemia with breathlessness', answers: { 'p-anaemia': 'yes' }, expectedSeverity: 'critical_emergency', expectedPhcAdvice: true },
  { id: 'S11', description: 'Severe belly pain', answers: { 'p-pain': 'yes' }, expectedSeverity: 'urgent_phc', expectedPhcAdvice: true },
  { id: 'S12', description: 'Water leaking before labour pains', answers: { 'p-water': 'yes' }, expectedSeverity: 'critical_emergency', expectedPhcAdvice: true },
  { id: 'S13', description: 'Labour pains > 12 hours', answers: { 'p-labour': 'yes' }, expectedSeverity: 'critical_emergency', expectedPhcAdvice: true },
  { id: 'S14', description: 'Multiple: severe headache + face swelling (preeclampsia risk)', answers: { 'p-head': 'yes', 'p-swell': 'yes' }, expectedSeverity: 'critical_emergency', expectedPhcAdvice: true },
  { id: 'S15', description: 'Multiple: fever + reduced fetal movement', answers: { 'p-fever': 'yes', 'p-move': 'yes' }, expectedSeverity: 'critical_emergency', expectedPhcAdvice: true },
  { id: 'S16', description: 'Multiple: bleeding + severe pain', answers: { 'p-bleed': 'yes', 'p-pain': 'yes' }, expectedSeverity: 'critical_emergency', expectedPhcAdvice: true },
  { id: 'S17', description: 'Unsure about fetal movement', answers: { 'p-move': 'unsure' }, expectedSeverity: 'uncertain_check', expectedPhcAdvice: true },
  { id: 'S18', description: 'Unsure about swelling + no other symptoms', answers: { 'p-swell': 'unsure', 'p-bleed': 'no', 'p-fever': 'no' }, expectedSeverity: 'uncertain_check', expectedPhcAdvice: true },
  { id: 'S19', description: 'No symptoms reported (explicitly all no)', answers: { 'p-bleed': 'no', 'p-swell': 'no', 'p-fever': 'no', 'p-move': 'no', 'p-fits': 'no', 'p-breath': 'no' }, expectedSeverity: 'routine', expectedPhcAdvice: false },
  { id: 'S20', description: 'Empty checklist (no answers)', answers: {}, expectedSeverity: 'routine', expectedPhcAdvice: false },
];

const results = SCENARIOS.map((s) => {
  const actual = assessDangerSigns(s.answers, { lat: 17.6868, lng: 83.2185 });
  const pass = actual.severity === s.expectedSeverity && actual.adviseGoToPhc === s.expectedPhcAdvice;
  return {
    id: s.id,
    description: s.description,
    expectedSeverity: s.expectedSeverity,
    actualSeverity: actual.severity,
    actualHeadline: actual.headline.en,
    callNumber: actual.callNumber,
    nearestPhc: actual.nearestPhc?.name.en ?? null,
    pass,
    facultyReview: 'PENDING',
  };
});

const passed = results.filter((r) => r.pass).length;
const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(here, 'out'), { recursive: true });
writeFileSync(join(here, 'out', 'latest.json'), JSON.stringify({ generatedAt: new Date().toISOString(), total: results.length, passed, facultyApprovalStatus: 'PENDING_REVIEW', results }, null, 2));

console.log(`=== R2.4 Maternal Danger-Sign Evaluation ===`);
console.log(`Passed: ${passed}/${results.length} (target >= 18/20)`);
for (const r of results) {
  console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.id}: ${r.description} -> ${r.actualSeverity} (${r.callNumber ?? 'none'})`);
}
if (passed < 18) process.exit(1);
