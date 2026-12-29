import { cleanTitle, detectBrand, normalizeCondition, parseWarranty, roundPrice, sanitizeImageUrl, stripHtml } from './common.mjs';
import { lookupCpuBenchmark } from '../data/cpu-benchmarks.mjs';

const REJECT_CPU_RE = new RegExp([
  '\\b(heatsink|heat\\s*sink|cooler|cooling|fan|water\\s*block|radiator|aio|thermal\\s*paste|bracket|mounting\\s*kit|backplate|retention)\\b',
  '\\b(motherboard|mainboard|system\\s*board|daughterboard|backplane|riser|chassis|barebone|enclosure|caddy|tray\\s*only)\\b',
  '\\b(gaming\\s*pc|desktop\\s*pc|custom\\s*(?:gaming|tower|pc)|workstation\\s*pc|mini\\s*pc|laptop|notebook|tablet|macbook|imac|all-in-one)\\b',
  '\\b(1u\\s*server|2u\\s*server|4u\\s*server|rack\\s*server|tower\\s*server|poweredge\\s+r\\d|proliant\\s+dl\\d)\\b',
  '\\b(rtx\\s*\\d{4}|rx\\s*\\d{4}|geforce|radeon\\s+rx|graphics\\s*card|gpu|ssd|hdd|nvme|rdimm|lrdimm|udimm|so-?dimm)\\b',
  '\\b(bundle|combo|kit\\s*with|w\\/\\s*motherboard|with\\s+motherboard|liquid\\s*cooler|idrac|cable|adapter|mixed\\s+models?|assorted\\s+cpus?)\\b',
  '\\b(engineering\\s*sample|qualification\\s*sample|intel\\s+confidential|for\\s+parts|not\\s+working|broken|untested|bent\\s+pins?)\\b',
  '\\b(?:xeon|epyc|ryzen|core)\\b.*\\b(?:es|qs)\\b',
].join('|'), 'i');

const CPU_SIGNAL_RE = /\b(ryzen|epyc|threadripper|xeon|core\s+(?:ultra|i[3579])|pentium\s+gold|celeron\s+g\d|processor|cpu)\b/i;

export const CPU_SOCKETS = [
  'AM5',
  'AM4',
  'LGA1851',
  'LGA1700',
  'LGA1200',
  'LGA1151',
  'sTR5',
  'SP5',
  'SP3',
  'LGA4677',
  'LGA4189',
  'LGA3647',
  'LGA2011-3',
  'LGA2011',
];

export function extractCpuModel(title) {
  const s = String(title || '').replace(/[™®]/g, '').replace(/\s+/g, ' ').trim();
  if (!s) return '';

  // 1. AMD Ryzen Threadripper (PRO)
  let m = s.match(/\b(ryzen\s+)?threadripper\s+(pro\s+)?(\d{4}(?:wx|x)?)\b/i);
  if (m) return `Threadripper ${m[2] ? 'PRO ' : ''}${m[3].toUpperCase()}`;

  // 2. AMD Ryzen desktop/APU (including PRO and R3/R5/R7/R9 shorthand; skip bare "7000 Series" / "7000X" / "9000 Series")
  m = s.match(/\bryzen\s+(?:r)?([3579])\s+(pro\s+)?(?:\d000\s+series\s+)?(\d{4}(?:x3d2?|xt|gt|ge|x|g|f)?)\b/i);
  if (m && !/^[1-9]000x?$/i.test(m[3])) {
    return `Ryzen ${m[1]} ${m[2] ? 'PRO ' : ''}${m[3].toUpperCase()}`;
  }
  if (/\bryzen\s+(?:r)?([3579])\b/i.test(s)) {
    const tier = s.match(/\bryzen\s+(?:r)?([3579])\b/i)[1];
    const isPro = /\bryzen\s+(?:r)?[3579]\s+pro\b/i.test(s);
    const cleaned = s.replace(/\b(?:fc)?(?:lga|socket)\s*\d{3,4}(?:-\d)?\b/gi, ' ');
    for (const sub of cleaned.matchAll(/\b([1-9]\d{3}(?:x3d2?|xt|gt|ge|x|g|f)?)\b/gi)) {
      if (!/^[1-9]000x?$/i.test(sub[1])) {
        return `Ryzen ${tier} ${isPro ? 'PRO ' : ''}${sub[1].toUpperCase()}`;
      }
    }
  }

  // 3. AMD EPYC (including 73F3/7F72/9D64/7R43 and titles like "AMD EPYC Milan 7R43", "EPYC 4005 Series | 4585PX", or "7702p ... SP3")
  m = s.match(/\bepyc\s+(?:(?:naples|rome|milan|genoa|bergamo|siena|turin)\s+)?([4789][0-9a-z]{2}\d[a-z]{0,2})\b/i);
  if (m && !/^(4004|4005|7000|7001|7002|7003|8004|9004|9005)$/i.test(m[1])) {
    return `EPYC ${m[1].toUpperCase()}`;
  }
  if (/\b(?:epyc|sp3|sp5|sp6)\b/i.test(s)) {
    for (const sub of s.matchAll(/\b([4789][0-9a-z]{2}\d(?:px|p|f|x)?)\b/gi)) {
      if (!/^(4004|4005|7000|7001|7002|7003|8004|9004|9005)$/i.test(sub[1]) && /\d.*\d.*\d/.test(sub[1])) {
        return `EPYC ${sub[1].toUpperCase()}`;
      }
    }
  }

  // 4. Intel Core Ultra 200S
  m = s.match(/\bcore\s+ultra\s+([579])\s+(\d{3}[a-z]{0,2})(?:\s+(plus))?\b/i);
  if (m) return `Core Ultra ${m[1]} ${m[2].toUpperCase()}${m[3] ? ' Plus' : ''}`;

  // 5. Intel Core i3/i5/i7/i9 (with or without explicit "Core" word, including sSpec code before i7-14700)
  m = s.match(/\b(?:core\s+|intel\s+(?:[a-z0-9]{4,6}\s+)?)?(i[3579])[\s-]+(\d{4,5}[a-z]{0,2})\b/i);
  if (m) return `Core ${m[1].toLowerCase()}-${m[2].toUpperCase()}`;

  // 6. Intel Xeon Max & Xeon Scalable (Platinum / Gold / Silver / Bronze + shorthand Xeon-P/G/S)
  m = s.match(/\bxeon\s+max\s+(\d{4})\b/i);
  if (m) return `Xeon Max ${m[1]}`;

  m = s.match(/\bxeon[\s-]+(platinum|gold|silver|bronze|p|g|s|b)[\s-]+(\d{4}[a-z+]{0,3})(?!\w)/i);
  if (m) {
    const tierRaw = m[1].toLowerCase();
    const tierMap = { p: 'Platinum', g: 'Gold', s: 'Silver', b: 'Bronze', platinum: 'Platinum', gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
    return `Xeon ${tierMap[tierRaw]} ${m[2].toUpperCase()}`;
  }

  // Shorthand Xeon Scalable without tier word (e.g. "Intel Xeon 8481C")
  m = s.match(/\bxeon\s+([34568][1-5]\d{2}[a-z+]{0,3})(?!\w)/i);
  if (m) {
    const num = m[1].toUpperCase();
    const tier = num.startsWith('8') ? 'Platinum' : (num.startsWith('6') || num.startsWith('5')) ? 'Gold' : num.startsWith('4') ? 'Silver' : 'Bronze';
    return `Xeon ${tier} ${num}`;
  }

  // 7. Intel Xeon E5 / E7 / E3 v2/v3/v4/v5/v6 (with optional "CPU" or omitted "Xeon" after Intel)
  m = s.match(/\b(?:xeon(?:\s+cpu)?|intel)\s+(e[357])[\s-]+(\d{4}[a-z]?)(?:\s*(v[23456]))?\b/i);
  if (m) {
    return `Xeon ${m[1].toUpperCase()}-${m[2].toUpperCase()}${m[3] ? ` ${m[3].toLowerCase()}` : ''}`;
  }

  // 8. Intel Xeon E-2xxx / W-xxxx
  m = s.match(/\bxeon(?:\s+cpu)?\s+([ew])[\s-]+(\d{4}[a-z]?)\b/i);
  if (m) {
    return `Xeon ${m[1].toUpperCase()}-${m[2].toUpperCase()}`;
  }

  // 9. Intel Pentium Gold / Celeron G-series
  m = s.match(/\b(pentium\s+gold|celeron)\s+(g\d{4}[a-z]?)\b/i);
  if (m) {
    const fam = /pentium/i.test(m[1]) ? 'Pentium Gold' : 'Celeron';
    return `${fam} ${m[2].toUpperCase()}`;
  }

  // 10. AMD PRO A-series APU (e.g. PRO A10-8770)
  m = s.match(/\b(?:amd\s+)?(?:pro\s*[-–]?\s*)?(a(?:6|8|10|12)-\d{4}[a-z]?)\b/i);
  if (m) return `AMD ${m[1].toUpperCase()}`;

  return '';
}

export function detectCpuSocket(title, model = '', bench = null) {
  if (bench?.socket) return bench.socket;
  const s = `${title || ''} ${model || ''}`.toLowerCase();

  if (/\bam5\b/.test(s)) return 'AM5';
  if (/\bam4\b/.test(s)) return 'AM4';
  if (/\bstr5\b/.test(s)) return 'sTR5';
  if (/\bstrx4\b|\bswrx8\b/.test(s)) return 'sTRX4';
  if (/\bsp5\b/.test(s)) return 'SP5';
  if (/\bsp3\b/.test(s)) return 'SP3';
  if (/\b(?:fc)?lga\s*1851\b/.test(s)) return 'LGA1851';
  if (/\b(?:fc)?lga\s*1700\b/.test(s)) return 'LGA1700';
  if (/\b(?:fc)?lga\s*1200\b/.test(s)) return 'LGA1200';
  if (/\b(?:fc)?lga\s*1151\b/.test(s)) return 'LGA1151';
  if (/\b(?:fc)?lga\s*4710\b/.test(s)) return 'LGA4710';
  if (/\b(?:fc)?lga\s*4677\b/.test(s)) return 'LGA4677';
  if (/\b(?:fc)?lga\s*4189\b/.test(s)) return 'LGA4189';
  if (/\b(?:fc)?lga\s*3647\b/.test(s)) return 'LGA3647';
  if (/\b(?:fc)?lga\s*2066\b/.test(s)) return 'LGA2066';
  if (/\b(?:fc)?lga\s*2011[\s-]*3\b/.test(s)) return 'LGA2011-3';
  if (/\b(?:fc)?lga\s*2011[\s-]*1\b/.test(s)) return 'LGA2011-1';
  if (/\b(?:fc)?lga\s*2011\b/.test(s)) return 'LGA2011';
  if (/\b(?:fc)?lga\s*1150\b|\bsocket\s*1150\b/.test(s)) return 'LGA1150';
  if (/\b(?:fc)?lga\s*1155\b|\bsocket\s*1155\b/.test(s)) return 'LGA1155';
  if (/\bstr4\b/.test(s)) return 'sTR4';
  if (/\bsp6\b/.test(s)) return 'SP6';

  // Deterministic family inference when socket not explicitly written
  const m = String(model || '').toLowerCase();
  if (/^ryzen\s+[3579]\s+(?:pro\s+)?[789]\d{3}/.test(m) || /^epyc\s+4\d{3}/.test(m)) return 'AM5';
  if (/^ryzen\s+[3579]\s+(?:pro\s+)?[12345]\d{3}/.test(m) || /^amd\s+a\d+-8\d{3}/.test(m)) return 'AM4';
  if (/^threadripper\s+(?:pro\s+)?[79]\d{3}/.test(m)) return 'sTR5';
  if (/^threadripper\s+(?:pro\s+)?[35]\d{3}/.test(m)) return 'sTRX4';
  if (/^threadripper\s+[12]\d{3}/.test(m)) return 'sTR4';
  if (/^epyc\s+9[0-9a-z]{2}\d/.test(m)) return 'SP5';
  if (/^epyc\s+8\d{3}/.test(m)) return 'SP6';
  if (/^epyc\s+7[0-9a-z]{2}\d/.test(m)) return 'SP3';
  if (/^core\s+ultra\s+[579]\s+2\d{2}/.test(m)) return 'LGA1851';
  if (/^core\s+i[3579]-1[234]\d{3}/.test(m) || /^xeon\s+e-24\d{2}/.test(m) || /^(?:pentium\s+gold|celeron)\s+g7\d{3}/.test(m)) return 'LGA1700';
  if (/^core\s+i[3579]-(?:79|99|109)\d{2}xe?$/.test(m) || /^xeon\s+w-2[12]\d{2}/.test(m)) return 'LGA2066';
  if (/^core\s+i7-(?:5820|5930|5960|6800|6850|6900|6950)[kx]/.test(m)) return 'LGA2011-3';
  if (/^xeon\s+w-32\d{2}/.test(m)) return 'LGA3647';
  if (/^core\s+i[3579]-1[01]\d{3}/.test(m) || /^xeon\s+e-23\d{2}/.test(m) || /^(?:pentium\s+gold|celeron)\s+g6\d{3}/.test(m)) return 'LGA1200';
  if (/^core\s+i[3579]-[6789]\d{3}/.test(m) || /^xeon\s+e-2[12]\d{2}/.test(m) || /^(?:pentium\s+gold|celeron)\s+g[45]\d{3}/.test(m)) return 'LGA1151';
  if (/^core\s+i[3579]-[45]\d{3}/.test(m)) return 'LGA1150';
  if (/^core\s+i[3579]-[23]\d{3}/.test(m)) return 'LGA1155';
  if (/^xeon\s+e5-\d{4}[a-z]?\s+v[34]/.test(m)) return 'LGA2011-3';
  if (/^xeon\s+e5-\d{4}[a-z]?(?:\s+v2)?$/.test(m)) return 'LGA2011';
  if (/^xeon\s+e7-\d{4}/.test(m)) return 'LGA2011-1';
  if (/^xeon\s+e3-\d{4}[a-z]?\s+v[56]/.test(m)) return 'LGA1151';
  if (/^xeon\s+e3-\d{4}[a-z]?\s+v[34]/.test(m)) return 'LGA1150';
  if (/^xeon\s+e3-\d{4}[a-z]?(?:\s+v2)?$/.test(m)) return 'LGA1155';
  if (/^xeon\s+max\s+94\d{2}/.test(m)) return 'LGA4677';
  if (/^xeon\s+(?:platinum|gold|silver|bronze)\s+[34568][12]\d{2}/.test(m)) return 'LGA3647';
  if (/^xeon\s+(?:platinum|gold|silver|bronze)\s+[4568]3\d{2}/.test(m)) return 'LGA4189';
  if (/^xeon\s+(?:platinum|gold|silver|bronze)\s+[34568][45]\d{2}/.test(m)) return 'LGA4677';
  return '';
}

export function extractCpuCores(title, bench = null) {
  if (bench?.cores) return bench.cores;
  const s = String(title || '');
  const m = s.match(/\b(\d{1,3})\s*[-]?\s*cores?\b/i) || s.match(/\b(\d{1,3})c\b/i);
  if (m) {
    const n = Number(m[1]);
    if (n >= 2 && n <= 192) return n;
  }
  return null;
}

export function extractCpuClockGhz(title) {
  const m = String(title || '').match(/\b([1-6]\.\d{1,2})\s*ghz\b/i);
  return m ? Number(m[1]) : null;
}

export function extractCpuTdp(title, bench = null) {
  if (bench?.tdp) return bench.tdp;
  const m = String(title || '').match(/\b(\d{2,3})\s*w\b/i);
  if (m) {
    const n = Number(m[1]);
    if (n >= 15 && n <= 550) return n;
  }
  return null;
}

export function parseCpuListing(raw) {
  const title = cleanTitle(raw.title);
  if (!title) return null;

  const productType = cleanTitle(raw.productType || '');
  const tags = Array.isArray(raw.tags) ? raw.tags.join(' ') : String(raw.tags || '');
  const body = stripHtml(raw.body || '');

  // Reject coolers, motherboards, barebone servers, complete PCs, empty boxes/coolers, multi-CPU lots, and bundles
  if (/\b(cooler\s+only|box\s+only|empty\s+box|no\s+(?:cpu|processor)|without\s+(?:cpu|processor)|(?:cpu|processor)\s+not\s+included)\b/i.test(title)) {
    return null;
  }
  if (/\blot\s+of\s+(?:[2-9]|\d{2,})\b|\b(?:[2-9]|\d{2,})\s*[-]?\s*pack\b/i.test(title)) {
    return null;
  }
  if (REJECT_CPU_RE.test(title)) {
    // Allow boxed retail CPUs that mention "w/ Cooler" or "Wraith Stealth Cooler"
    const isBoxedWithStockCooler = /\b(ryzen|core\s+i[3579])\b/i.test(title)
      && /\b(w\/\s*cooler|wraith\s+(?:stealth|prism|spire)\s+cooler)\b/i.test(title)
      && !/\b(bundle|combo|motherboard|rtx|gaming\s*pc|liquid\s*cooler|cooler\s+only|box\s+only|no\s+(?:cpu|processor))\b/i.test(title);
    if (!isBoxedWithStockCooler) return null;
  }
  if (/\b(desktop|laptop|server|motherboard|cooler|heatsink)\b/i.test(productType) && !/\b(cpus?|processors?)\b/i.test(productType)) {
    return null;
  }
  if (!CPU_SIGNAL_RE.test(`${title} ${productType} ${tags}`)) return null;

  const price = Number(raw.price);
  const shipping = Math.max(0, Number(raw.shipping || 0));
  if (!Number.isFinite(price) || price <= 0) return null;
  const totalPrice = roundPrice(price + shipping, 2);
  // Reject placeholder prices like $99999.99 or bogus sub-$1 listings
  if (totalPrice < 1 || totalPrice > 20000) return null;

  const model = extractCpuModel(title);
  const bench = model ? lookupCpuBenchmark(model) : null;
  const socket = detectCpuSocket(title, model, bench);
  const cores = extractCpuCores(title, bench);
  const threads = bench?.threads ?? null;

  // Require a specific recognized model (reject vague "Ryzen 5 7000 Series" titles without an exact SKU)
  if (!model) return null;

  const passmark = bench?.passmark ?? null;
  const passmarkSingle = bench?.passmarkSingle ?? null;
  const gb6Multi = bench?.gb6Multi ?? null;
  const gb6Single = bench?.gb6Single ?? null;

  const pricePerPassmark1k = passmark ? roundPrice((totalPrice / passmark) * 1000, 2) : null;
  const pricePerGb61k = gb6Multi ? roundPrice((totalPrice / gb6Multi) * 1000, 2) : null;
  const pricePerGb6Single1k = gb6Single ? roundPrice((totalPrice / gb6Single) * 1000, 2) : null;
  const pricePerCore = cores ? roundPrice(totalPrice / cores, 2) : null;

  // Use price_per_passmark_1k (or fallback large sentinel) in price_per_gb for unified DB index sorting
  const sortMetric = pricePerPassmark1k ?? pricePerGb61k ?? 999999;

  const condition = normalizeCondition(
    `${raw.condition || ''} ${title} ${tags}`,
    raw.defaultCondition || 'new'
  );
  const warranty = parseWarranty(`${title} ${tags} ${body}`, raw.defaultWarranty || '');
  const brand = detectBrand(`${model} ${title}`, raw.vendor);

  return {
    id: `${raw.retailer}:${raw.externalId}`,
    category: 'cpu',
    retailer: raw.retailer,
    retailer_name: raw.retailerName,
    locale: raw.locale || 'us',
    currency: raw.currency || 'USD',
    title,
    url: raw.url,
    image_url: sanitizeImageUrl(raw.imageUrl),
    brand,
    sku: cleanTitle(raw.sku || ''),
    price: roundPrice(price, 2),
    shipping: roundPrice(shipping, 2),
    total_price: totalPrice,
    capacity_gb: cores || 0,
    price_per_gb: sortMetric,
    price_per_tb: sortMetric,
    condition,
    warranty,
    in_stock: raw.inStock !== false,
    buying_option: raw.buyingOption || 'buy_now',
    seller: cleanTitle(raw.seller || ''),
    seller_rating: raw.sellerRating != null ? Number(raw.sellerRating) : null,
    // Storage/RAM columns empty
    disk_type: '',
    form_factor: '',
    technology: '',
    interface: '',
    rpm: null,
    recording_tech: '',
    ram_type: '',
    ram_form_factor: '',
    ecc: 0,
    buffered: '',
    speed_mts: null,
    cas_latency: null,
    modules: null,
    module_gb: null,
    kit_label: '',
    // CPU-specific columns
    cpu_model: model,
    cpu_socket: socket,
    cpu_cores: cores,
    cpu_threads: threads,
    cpu_base_ghz: extractCpuClockGhz(title),
    cpu_tdp: extractCpuTdp(title, bench),
    passmark_score: passmark,
    passmark_single: passmarkSingle,
    gb6_multi: gb6Multi,
    gb6_single: gb6Single,
    price_per_passmark_1k: pricePerPassmark1k,
    price_per_gb6_1k: pricePerGb61k,
    price_per_gb6_single_1k: pricePerGb6Single1k,
    price_per_core: pricePerCore,
    updated_at: raw.updatedAt || new Date().toISOString(),
  };
}
