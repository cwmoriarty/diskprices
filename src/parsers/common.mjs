export function stripHtml(html) {
  if (!html) return '';
  return String(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanTitle(title) {
  return String(title || '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCondition(text, fallback = 'new') {
  const s = String(text || '').toLowerCase();
  if (/(manufacturer[\s-]*recertified|factory[\s-]*recertified|\brecertified\b)/.test(s)) {
    return 'recertified';
  }
  if (/(seller[\s-]*refurbished|certified[\s-]*refurbished|\brefurbished\b|\brenewed\b|\brefurb\b)/.test(s)) {
    return 'refurbished';
  }
  if (/(open[\s-]*box)/.test(s)) {
    return 'open_box';
  }
  if (/(\bused\b|\bpre-owned\b|\bpreowned\b|\bpulled\b|\bclean pull\b|\bsystem pull\b)/.test(s)) {
    return 'used';
  }
  if (/(\bbrand new\b|\bnew\b)/.test(s)) {
    return 'new';
  }
  return fallback;
}

export function parseWarranty(text, fallback = '') {
  const s = String(text || '');
  if (/\blifetime\s*(limited\s*)?warranty\b|\blimited\s*lifetime\b/i.test(s)) {
    return 'Lifetime';
  }
  const yrMatch = s.match(/\b(\d{1,2})\s*[-]?\s*(?:year|yr)s?\s*(?:limited\s*|seller\s*|manufacturer\s*|spd\s*)?warranty\b/i)
    || s.match(/warranty[:\s-]*(\d{1,2})\s*(?:year|yr)s?/i);
  if (yrMatch) {
    const n = Number(yrMatch[1]);
    if (n >= 1 && n <= 15) return `${n} yr${n === 1 ? '' : 's'}`;
  }
  const dayMatch = s.match(/\b(30|60|90|180)\s*[-]?\s*day\s*(?:seller\s*)?warranty\b/i);
  if (dayMatch) {
    return `${dayMatch[1]} days`;
  }
  const moMatch = s.match(/\b(\d{1,2})\s*[-]?\s*month\s*warranty\b/i);
  if (moMatch) {
    const m = Number(moMatch[1]);
    if (m >= 1 && m <= 60) return m % 12 === 0 ? `${m / 12} yr${m === 12 ? '' : 's'}` : `${m} mos`;
  }
  return fallback;
}

const KNOWN_BRANDS = [
  ['Western Digital', /\b(western digital|wd\s+(red|black|blue|gold|purple|ultrastar|elements|my book|my passport|easystore|sn\d+)|wdc|hgst)\b/i],
  ['Seagate', /\b(seagate|exos|ironwolf|barracuda|skyhawk|firecuda|nytro|constellation)\b/i],
  ['Toshiba', /\b(toshiba|kioxia|canvio|n300|x300|mg0\d)\b/i],
  ['Samsung', /\b(samsung|evo|pro\s+nvme|pm\d{4}|sm\d{4}|mz[a-z0-9]{5,})\b/i],
  ['SK hynix', /\b(sk[\s-]*hynix|hynix|gold p\d+|platinum p\d+|hm[a-z0-9]{5,})\b/i],
  ['Micron', /\b(micron|mt[a-z0-9]{6,})\b/i],
  ['Crucial', /\b(crucial)\b/i],
  ['Solidigm', /\b(solidigm)\b/i],
  ['AMD', /\b(amd|ryzen|epyc|threadripper)\b/i],
  ['Intel', /\b(intel|optane|xeon|core\s+(?:ultra|i[3579])|pentium|celeron|dc p\d{4}|dc s\d{4})\b/i],
  ['Kingston', /\b(kingston|fury)\b/i],
  ['SanDisk', /\b(sandisk)\b/i],
  ['Sabrent', /\b(sabrent)\b/i],
  ['Silicon Power', /\b(silicon power)\b/i],
  ['Timetec', /\b(timetec|pinnacle)\b/i],
  ['NEMIX RAM', /\b(nemix)\b/i],
  ['v-color', /\b(v-color|vcolor)\b/i],
  ['Corsair', /\b(corsair|vengeance|dominator)\b/i],
  ['G.SKILL', /\b(g\.?skill|trident|ripjaws|flare x)\b/i],
  ['TeamGroup', /\b(teamgroup|team group|t-force|t-create)\b/i],
  ['Patriot', /\b(patriot|viper)\b/i],
  ['ADATA', /\b(adata|xpg)\b/i],
  ['Lexar', /\b(lexar)\b/i],
  ['PNY', /\b(pny)\b/i],
  ['Transcend', /\b(transcend)\b/i],
  ['Oyen Digital', /\b(oyen digital|oyen)\b/i],
  ['Water Panther', /\b(water panther)\b/i],
  ['LaCie', /\b(lacie)\b/i],
  ['OWC', /\b(\bowc\b|aura)\b/i],
  ['Dell', /\b(dell)\b/i],
  ['HPE', /\b(\bhpe\b|\bhp\b)\b/i],
  ['Lenovo', /\b(lenovo)\b/i],
  ['IBM', /\b(\bibm\b)\b/i],
  ['Mushkin', /\b(mushkin)\b/i],
  ['Netac', /\b(netac)\b/i],
  ['Klevv', /\b(klevv)\b/i],
  ['A-Tech', /\b(a-tech)\b/i],
];

export function detectBrand(title, vendor = '') {
  const combined = `${title || ''} ${vendor || ''}`;
  for (const [name, re] of KNOWN_BRANDS) {
    if (re.test(combined)) return name;
  }
  return cleanTitle(vendor) || '';
}

export function roundPrice(n, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(n * factor) / factor;
}

export function sanitizeImageUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return '';
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (parsed.protocol === 'http:') parsed.protocol = 'https:';
    if (parsed.hostname === 'cdn.shopify.com' && !parsed.searchParams.has('width')) {
      parsed.searchParams.set('width', '400');
    }
    return parsed.href;
  } catch {
    return '';
  }
}
