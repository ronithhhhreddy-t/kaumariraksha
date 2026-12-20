// Approved-source registry for Sakhi's knowledge (v7). A URL is "official" only when its host is listed here
// by name — not because it contains "gov" or a ministry's name. Each entry says who runs the site and what
// it may be cited for. Hosts are matched exactly or as a subdomain of a listed root (pmmvy.wcd.gov.in is
// covered by wcd.gov.in). Anything else is "unlisted": Sakhi may show it as a link the user found, but
// never cites it as an official source.

export type SourceTier = 'official' | 'official-partner' | 'unlisted';
export interface ApprovedSource { root: string; owner: string; scope: string; tier: Exclude<SourceTier, 'unlisted'>; state?: string }

export const APPROVED_SOURCES: readonly ApprovedSource[] = [
  // national portals
  { root: 'india.gov.in', owner: 'National Portal of India (NIC)', scope: 'schemes, services, helplines', tier: 'official' },
  { root: 'myscheme.gov.in', owner: 'myScheme (MeitY / NeGD)', scope: 'central and state scheme eligibility', tier: 'official' },
  { root: 'services.india.gov.in', owner: 'National Portal services directory', scope: 'online services', tier: 'official' },
  { root: 'pib.gov.in', owner: 'Press Information Bureau', scope: 'official announcements, scheme changes', tier: 'official' },
  { root: 'indiacode.nic.in', owner: 'India Code (Legislative Department)', scope: 'acts and sections', tier: 'official' },
  { root: 'indiacode.gov.in', owner: 'India Code (Legislative Department, alternate domain)', scope: 'acts and sections', tier: 'official' },
  { root: 'labour.gov.in', owner: 'Ministry of Labour and Employment', scope: 'Maternity Benefit Act, labour welfare', tier: 'official' },
  { root: '112.gov.in', owner: 'Emergency Response Support System (MHA)', scope: '112 emergency helpline', tier: 'official' },
  { root: 'mha.gov.in', owner: 'Ministry of Home Affairs', scope: 'BNS, BNSS, BSA Gazette PDFs', tier: 'official' },
  // women, children, legal aid, cybercrime
  { root: 'wcd.gov.in', owner: 'Ministry of Women and Child Development', scope: 'women and child schemes (PMMVY, Mission Shakti, Vatsalya)', tier: 'official' },
  { root: 'ncw.nic.in', owner: 'National Commission for Women', scope: 'complaints, women’s rights', tier: 'official' },
  { root: 'nalsa.gov.in', owner: 'National Legal Services Authority', scope: 'free legal aid', tier: 'official' },
  { root: 'cybercrime.gov.in', owner: 'National Cyber Crime Reporting Portal (MHA)', scope: 'cybercrime reporting, 1930', tier: 'official' },
  { root: 'stopncii.org', owner: 'StopNCII.org (non-consensual intimate image hash protection)', scope: 'online image takedown prevention', tier: 'official-partner' },
  { root: 'ncs.gov.in', owner: 'National Career Service (Ministry of Labour)', scope: 'jobs, employment', tier: 'official' },
  // health
  { root: 'nhm.gov.in', owner: 'National Health Mission', scope: 'JSY, JSSK, maternal health', tier: 'official' },
  { root: 'mohfw.gov.in', owner: 'Ministry of Health and Family Welfare', scope: 'health programmes (PMSMA)', tier: 'official' },
  { root: 'pmjay.gov.in', owner: 'National Health Authority', scope: 'Ayushman Bharat PM-JAY', tier: 'official' },
  // finance and livelihoods
  { root: 'nsiindia.gov.in', owner: 'National Savings Institute', scope: 'Sukanya Samriddhi', tier: 'official' },
  { root: 'pmuy.gov.in', owner: 'Ministry of Petroleum (PMUY)', scope: 'Ujjwala LPG', tier: 'official' },
  { root: 'standupmitra.in', owner: 'Stand-Up India portal run by SIDBI (a government-owned bank)', scope: 'Stand-Up India loans', tier: 'official-partner' },
  // states
  { root: 'ap.gov.in', owner: 'Government of Andhra Pradesh', scope: 'AP schemes and departments', tier: 'official', state: 'AP' },
  { root: 'wdcw.ap.gov.in', owner: 'AP Women Development & Child Welfare', scope: 'AP women and child schemes', tier: 'official', state: 'AP' },
  { root: 'wdcw.tg.nic.in', owner: 'Telangana Women Development & Child Welfare', scope: 'Telangana women and child schemes', tier: 'official', state: 'TS' },
  { root: 'telanganaepass.cgg.gov.in', owner: 'Telangana ePASS (Centre for Good Governance)', scope: 'Kalyana Lakshmi, scholarships', tier: 'official', state: 'TS' },
];

export function hostOf(url: string): string | null {
  try { const u = new URL(url); return u.protocol === 'https:' || u.protocol === 'http:' ? u.hostname.toLowerCase().replace(/^www\./, '') : null; } catch { return null; }
}

/** Which approved source a URL belongs to, or null. https only; lookalikes such as "wcd.gov.in.example.com" fail. */
export function approvedSourceFor(url: string): ApprovedSource | null {
  if (!/^https:\/\//i.test(url)) return null;
  const h = hostOf(url);
  if (!h) return null;
  // the most specific root wins (wdcw.ap.gov.in before ap.gov.in)
  return [...APPROVED_SOURCES].sort((a, b) => b.root.length - a.root.length).find((s) => h === s.root || h.endsWith(`.${s.root}`)) ?? null;
}
export const sourceTier = (url: string): SourceTier => approvedSourceFor(url)?.tier ?? 'unlisted';

/** 0–1: how much a source may be relied on. Official > official partner > unlisted. Freshness is separate. */
export function sourceReliability(url: string): number {
  const t = sourceTier(url);
  return t === 'official' ? 1 : t === 'official-partner' ? 0.8 : 0.2;
}
