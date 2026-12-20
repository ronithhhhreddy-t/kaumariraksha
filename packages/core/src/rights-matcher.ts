// R3.1: Offline Rights Q&A Intent Matcher — zero network calls, zero LLM invention.
// Combines Unicode token overlap, curated keyword hits, romanised aliases, and char 3-gram cosine.
// Returns explicit abstention (`confident: false`) with related topics when confidence is low.
import { RIGHTS_QA, RIGHTS_DISCLAIMER, type RightsQaItem, type RightsCategory, type L3 } from './data/rights-qa.ts';

export interface RightsMatchHit {
  item: RightsQaItem;
  score: number;
}

export interface RightsMatchResult {
  confident: boolean;
  confidence: number;
  best: RightsQaItem | null;
  related: RightsQaItem[];
  message: L3;
}

const STOPWORDS = new Set([
  'the', 'is', 'a', 'an', 'of', 'to', 'in', 'for', 'on', 'at', 'by', 'with', 'and', 'or', 'if', 'my', 'me', 'i', 'can', 'do', 'what', 'how', 'when', 'where', 'who', 'should', 'am', 'are', 'be', 'it', 'that', 'this', 'from', 'about', 'under', 'get',
  'నేను', 'ఏం', 'చేయాలి', 'నాకు', 'నా', 'లో', 'ఒక', 'ఉంటే', 'ఎలా', 'ఏమిటి', 'వస్తుందా', 'ఎవరు', 'కలిగి', 'మరియు', 'ఆ', 'ఈ',
  'मैं', 'क्या', 'कैसे', 'कहाँ', 'मेरे', 'मेरी', 'मेरा', 'में', 'के', 'की', 'का', 'को', 'है', 'हूँ', 'हैं', 'हो', 'से', 'पर', 'अगर', 'तो', 'या', 'और', 'सकती', 'हूं', 'करूँ', 'करूं',
]);

function norm(s: string): string {
  return String(s || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(s: string): string[] {
  return norm(s).split(' ').filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

function trigrams(s: string): Map<string, number> {
  const clean = ` ${norm(s)} `;
  const m = new Map<string, number>();
  for (let i = 0; i <= clean.length - 3; i++) {
    const g = clean.slice(i, i + 3);
    m.set(g, (m.get(g) ?? 0) + 1);
  }
  return m;
}

function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [, v] of a) na += v * v;
  for (const [, v] of b) nb += v * v;
  for (const [k, v] of a) {
    const bv = b.get(k);
    if (bv) dot += v * bv;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

const INDEX = RIGHTS_QA.map((item) => {
  const qText = `${item.question.en} ${item.question.te} ${item.question.hi}`;
  const fullText = `${qText} ${item.keywords.join(' ')} ${item.legalProvision}`;
  return {
    item,
    qNorm: norm(qText),
    qTokens: new Set(tokens(qText)),
    kwNorm: item.keywords.map((k) => norm(k)).filter(Boolean),
    tri: trigrams(fullText),
  };
});

export function matchRightsQuestion(
  query: string,
  options: { category?: RightsCategory; minConfidence?: number; topK?: number } = {},
): RightsMatchResult {
  const qNorm = norm(query);
  const qToks = tokens(query);
  const qTri = trigrams(query);
  const minConf = options.minConfidence ?? 0.32;
  const topK = options.topK ?? 3;

  if (qNorm.length < 2) {
    return {
      confident: false,
      confidence: 0,
      best: null,
      related: RIGHTS_QA.slice(0, topK),
      message: {
        en: 'Please ask a question about women’s rights, workplace safety, maternity leave, cybercrime, or helplines.',
        te: 'దయచేసి మహిళల హక్కులు, పని స్థల భద్రత, ప్రసూతి సెలవు, సైబర్ క్రైమ్ లేదా హెల్ప్‌లైన్ గురించి అడగండి.',
        hi: 'कृपया महिला अधिकार, कार्यस्थल सुरक्षा, मातृत्व अवकाश, साइबर क्राइम या हेल्पलाइन से जुड़ा सवाल पूछें।',
      },
    };
  }

  const hits: RightsMatchHit[] = [];
  for (const row of INDEX) {
    if (options.category && row.item.category !== options.category) continue;

    // 1. Exact question substring
    let score = 0;
    if (row.qNorm.includes(qNorm) || qNorm.includes(norm(row.item.question.en))
      || qNorm.includes(norm(row.item.question.te)) || qNorm.includes(norm(row.item.question.hi))) {
      score += 0.65;
    }

    // 2. Curated multilingual keyword / phrase match
    let kwHits = 0;
    for (const kw of row.kwNorm) {
      if (qNorm.includes(kw)) {
        kwHits += kw.includes(' ') ? 1.5 : 1.0;
      } else if (kw.length >= 4 && qToks.some((t) => t.length >= 4 && (t.startsWith(kw.slice(0, 4)) || kw.startsWith(t.slice(0, 4))))) {
        kwHits += 0.5;
      }
    }
    score += Math.min(0.65, kwHits * 0.28);

    // 3. Token overlap
    if (qToks.length) {
      let overlap = 0;
      for (const t of qToks) {
        if (row.qTokens.has(t)) overlap += 1;
      }
      score += Math.min(0.35, (overlap / qToks.length) * 0.35);
    }

    // 4. Char 3-gram cosine (handles Telugu/Hindi suffixes & small typos)
    score += cosine(qTri, row.tri) * 0.45;

    // Cap to [0, 1]
    score = Math.min(1, Math.round(score * 1000) / 1000);
    hits.push({ item: row.item, score });
  }

  hits.sort((a, b) => b.score - a.score);
  const top = hits[0];
  const confident = Boolean(top && top.score >= minConf);

  if (!confident) {
    return {
      confident: false,
      confidence: top?.score ?? 0,
      best: null,
      related: hits.slice(0, topK).map((h) => h.item),
      message: {
        en: 'I could not confidently match this question offline. Please check the related topics below or call 181 / NALSA 15100 for free legal help.',
        te: 'ఈ ప్రశ్నకు ఖచ్చితమైన సమాధానం ఆఫ్‌లైన్‌లో దొరకలేదు. క్రింది సంబంధిత అంశాలను చూడండి లేదా 181 / 15100 కు కాల్ చేయండి.',
        hi: 'इस सवाल का सटीक उत्तर ऑफ़लाइन नहीं मिला। कृपया नीचे दिए गए संबंधित विषय देखें या 181 / 15100 पर कॉल करें।',
      },
    };
  }

  return {
    confident: true,
    confidence: top.score,
    best: top.item,
    related: hits.slice(1, topK + 1).map((h) => h.item),
    message: RIGHTS_DISCLAIMER,
  };
}
