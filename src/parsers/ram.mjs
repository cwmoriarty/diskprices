import { cleanTitle, detectBrand, normalizeCondition, parseWarranty, roundPrice, sanitizeImageUrl, stripHtml } from './common.mjs';

const RAM_SIGNAL_RE = /\b(ddr[2345]l?|rdimm|r-dimm|lrdimm?|lr-dimm|udimm|u-dimm|c?so-?dimm|pc[2345]l?-\d{4,5}|memory\s+(?:kit|module|upgrade)|server\s+ram|desktop\s+memory|laptop\s+memory|workstation\s+memory)\b/i;

const RAM_REJECT_RE = new RegExp([
  '\\b(ssd|solid\\s*state|nvme|hard\\s*drive|hdd|micro\\s*sd|sdxc|sdhc|cfexpress|cfast|flash\\s+drive|usb\\s+flash)\\b',
  '\\b(motherboard|server\\s+design\\s+lab|1u\\s+server|2u\\s+server|tower\\s+server|laptop\\s+computer|mini\\s+pc\\s+bundle)\\b',
  '\\b(graphics\\s+card|rtx\\s*\\d+|rx\\s*\\d+|heatsink\\s+only|dummy\\s+ram|light\\s+enhancement\\s+kit|blank\\s+dimm|filler)\\b',
  '\\b(enclosure|caddy|adapter|cable|hub|charger|cooler|fan|case|bag)\\b',
  '\\b(optane\\s+persistent|persistent\\s+memory|dcpmm|nma1xxd)\\b',
  '\\b(mixed\\s+lot|assorted\\s+lot|for\\s+parts|not\\s+working|broken|untested|defective)\\b',
].join('|'), 'i');

export const RAM_TYPES = [
  { id: 'ddr5', label: 'DDR5' },
  { id: 'ddr4', label: 'DDR4' },
  { id: 'ddr3', label: 'DDR3' },
  { id: 'ddr2', label: 'DDR2' },
];

export const RAM_FORM_FACTORS = [
  { id: 'udimm', label: 'Desktop (UDIMM)' },
  { id: 'sodimm', label: 'Laptop (SO-DIMM)' },
  { id: 'ecc_udimm', label: 'ECC UDIMM' },
  { id: 'rdimm', label: 'Server RDIMM' },
  { id: 'lrdimm', label: 'Server LRDIMM' },
];

export function extractRamCapacity(text) {
  const s = String(text || '');

  // Pattern A: Total followed by kit breakdown: "64GB (2x32GB)", "1024GB (16x 64GB)", "128GB [64GBx2]", "1TB (16x64GB)"
  const patA1 = s.match(/\b(\d+(?:\.\d+)?)\s*(tb|gb)\s*[\(\[]\s*(\d{1,2})\s*[x×]\s*(\d+(?:\.\d+)?)\s*gb\s*[\)\]]/i);
  if (patA1) {
    const totalGb = patA1[2].toLowerCase() === 'tb' ? Math.round(Number(patA1[1]) * 1024) : Number(patA1[1]);
    const modules = Number(patA1[3]);
    const moduleGb = Number(patA1[4]);
    if (modules >= 1 && modules <= 64 && moduleGb >= 1) {
      return { totalGb: Math.round(modules * moduleGb) === totalGb ? totalGb : modules * moduleGb, modules, moduleGb };
    }
  }

  const patA2 = s.match(/\b(\d+(?:\.\d+)?)\s*(tb|gb)\s*[\(\[]\s*(\d+(?:\.\d+)?)\s*gb\s*[x×]\s*(\d{1,2})\s*[\)\]]/i);
  if (patA2) {
    const modules = Number(patA2[4]);
    const moduleGb = Number(patA2[3]);
    if (modules >= 1 && modules <= 64 && moduleGb >= 1) {
      return { totalGb: modules * moduleGb, modules, moduleGb };
    }
  }

  // Pattern B: Kit notation without prefix: "2x16GB", "2 x 32GB", "16GBx2", "32GB x 4"
  const patB1 = s.match(/\b(\d{1,2})\s*[x×]\s*(\d+(?:\.\d+)?)\s*gb\b/i);
  if (patB1) {
    const modules = Number(patB1[1]);
    const moduleGb = Number(patB1[2]);
    if (modules >= 1 && modules <= 64 && moduleGb >= 1 && moduleGb <= 512) {
      return { totalGb: modules * moduleGb, modules, moduleGb };
    }
  }

  const patB2 = s.match(/\b(\d+(?:\.\d+)?)\s*gb\s*[x×]\s*(\d{1,2})\b/i);
  if (patB2) {
    const moduleGb = Number(patB2[1]);
    const modules = Number(patB2[2]);
    if (modules >= 1 && modules <= 64 && moduleGb >= 1 && moduleGb <= 512) {
      return { totalGb: modules * moduleGb, modules, moduleGb };
    }
  }

  // Pattern C: "32GB Kit (2x16GB)" or "64GB Dual Channel" with explicit module count elsewhere
  const singleTb = s.match(/\b(\d+(?:\.\d+)?)\s*tb\b/i);
  if (singleTb) {
    const tb = Number(singleTb[1]);
    if (tb >= 0.5 && tb <= 8) {
      const totalGb = Math.round(tb * 1024);
      return { totalGb, modules: null, moduleGb: null };
    }
  }

  // Pattern D: Single GB value: "32GB", "64GB", "16GB"
  const gbMatches = [...s.matchAll(/\b(\d+)\s*gb\b/gi)]
    .map((m) => Number(m[1]))
    .filter((n) => n >= 2 && n <= 4096);
  if (gbMatches.length > 0) {
    const totalGb = gbMatches[0];
    const packMatch = s.match(/\b(\d{1,2})\s*[-]?\s*(?:pack|sticks?|modules?)\b/i);
    if (packMatch) {
      const modules = Number(packMatch[1]);
      if (modules >= 2 && modules <= 16 && totalGb >= modules) {
        // Check if "dual pack" / "2-pack" means totalGb is already the kit total (e.g. "32GB Dual Pack")
        if (totalGb % modules === 0) {
          return { totalGb, modules, moduleGb: totalGb / modules };
        }
      }
    }
    return { totalGb, modules: 1, moduleGb: totalGb };
  }

  return null;
}

export function detectRamType(text) {
  const s = String(text || '').toLowerCase();
  if (/\bddr5\b|\bpc5-\d{4,5}/.test(s)) return 'ddr5';
  if (/\bddr4\b|\bpc4-\d{4,5}/.test(s)) return 'ddr4';
  if (/\bddr3l?\b|\bpc3l?-\d{4,5}/.test(s)) return 'ddr3';
  if (/\bddr2\b|\bpc2-\d{4}/.test(s)) return 'ddr2';
  return '';
}

export function detectRamFormFactor(text) {
  const s = String(text || '').toLowerCase();
  const hasEcc = /\becc\b|\bpc[345]l?-\d{4,5}[erl]\b|\brdimm\b|\br-dimm\b|\blrdimm?\b|\blr-dimm\b|\bregistered\b|\bload[\s-]*reduced\b/.test(s)
    && !/\bnon[\s-]*ecc\b/.test(s);

  if (/\bc?so-?dimm\b|\blaptop\b|\bnotebook\b|\bmacbook\b|\bimac\b/.test(s)) {
    return { ramFormFactor: 'sodimm', ecc: hasEcc ? 1 : 0, buffered: 'unbuffered' };
  }
  if (/\blr-?dimm?\b|\bload[\s-]*reduced\b|\bpc[345]l?-\d{4,5}l\b/.test(s)) {
    return { ramFormFactor: 'lrdimm', ecc: 1, buffered: 'load_reduced' };
  }
  if (/\br-?dimm\b|\bregistered\b|\bpc[345]l?-\d{4,5}r\b/.test(s)) {
    return { ramFormFactor: 'rdimm', ecc: 1, buffered: 'registered' };
  }
  if (hasEcc && /\bu-?dimm\b|\bunbuffered\b|\bpc[345]l?-\d{4,5}e\b/.test(s)) {
    return { ramFormFactor: 'ecc_udimm', ecc: 1, buffered: 'unbuffered' };
  }
  if (hasEcc) {
    // Generic server ECC without explicit UDIMM/LRDIMM is usually RDIMM unless marked unbuffered
    if (/\bserver\b|\bworkstation\b|\bpoweredge\b|\bproliant\b|\bxeon\b|\bepyc\b/.test(s)) {
      return { ramFormFactor: 'rdimm', ecc: 1, buffered: 'registered' };
    }
    return { ramFormFactor: 'ecc_udimm', ecc: 1, buffered: 'unbuffered' };
  }
  return { ramFormFactor: 'udimm', ecc: 0, buffered: 'unbuffered' };
}

const PC_TO_MTS = {
  // DDR3
  10600: 1333, 10666: 1333, 12800: 1600, 14900: 1866,
  // DDR4
  17000: 2133, 19200: 2400, 21300: 2666, 21333: 2666, 23400: 2933, 25600: 3200, 28800: 3600,
  // DDR5
  38400: 4800, 41600: 5200, 44800: 5600, 48000: 6000, 51200: 6400, 54400: 6800, 57600: 7200, 60800: 7600, 64000: 8000,
};

export function detectRamSpeedMts(text) {
  const s = String(text || '');
  // Explicit MT/s or MHz
  const explicit = s.match(/\b(\d{4})\s*(?:mt\/s|mhz)\b/i)
    || s.match(/\bddr[345]l?[\s-]+(\d{4})\b/i);
  if (explicit) {
    const n = Number(explicit[1]);
    if (n >= 800 && n <= 12000) return n;
  }
  // PC4-25600, PC5-44800, PC3L-12800
  const pcMatch = s.match(/\bpc[345]l?-(\d{4,5})\b/i);
  if (pcMatch) {
    const code = Number(pcMatch[1]);
    if (PC_TO_MTS[code]) return PC_TO_MTS[code];
    const approx = Math.round(code / 8);
    if (approx >= 800 && approx <= 12000) return approx;
  }
  return null;
}

export function detectCasLatency(text) {
  const s = String(text || '');
  const m = s.match(/\b(?:cl|cas)\s*[-]?\s*(\d{1,2})\b/i);
  if (m) {
    const cl = Number(m[1]);
    if (cl >= 5 && cl <= 64) return cl;
  }
  return null;
}

export function parseRamListing(raw) {
  const title = cleanTitle(raw.title);
  if (!title) return null;

  const productType = cleanTitle(raw.productType || '');
  const tags = Array.isArray(raw.tags) ? raw.tags.join(' ') : String(raw.tags || '');
  const body = stripHtml(raw.body || '');
  const fullText = `${title} ${raw.variantTitle || ''} ${productType} ${tags}`;

  if (RAM_REJECT_RE.test(title)) return null;
  if (!RAM_SIGNAL_RE.test(fullText)) return null;

  const price = Number(raw.price);
  const shipping = Math.max(0, Number(raw.shipping || 0));
  if (!Number.isFinite(price) || price <= 0) return null;
  const totalPrice = roundPrice(price + shipping, 2);
  if (totalPrice < 4 || totalPrice > 35000) return null;

  // Reject ambiguous dual-capacity titles without explicit kit multiplier (e.g. "32GB IBM Lenovo 8GB PC3-14900R")
  const rawCapText = `${title} ${raw.variantTitle || ''}`;
  const hasExplicitKit = /\b\d{1,2}\s*[x×]\s*\d+(?:\.\d+)?\s*gb\b|\b\d+(?:\.\d+)?\s*gb\s*[x×]\s*\d{1,2}\b|\b(?:lot|pack|kit)\b/i.test(rawCapText);
  if (!hasExplicitKit) {
    const distinctGbs = [...new Set([...rawCapText.matchAll(/\b(\d+)\s*gb\b/gi)].map((m) => Number(m[1])).filter((n) => n >= 4 && n <= 4096))];
    if (distinctGbs.length >= 2) return null;
  }

  const cap = extractRamCapacity(rawCapText);
  if (!cap || cap.totalGb < 2 || cap.totalGb > 8192) return null;

  const ramType = detectRamType(fullText);
  if (!ramType) return null;

  const pricePerGb = totalPrice / cap.totalGb;
  if (pricePerGb < 0.2 || pricePerGb > 150) return null;

  const { ramFormFactor, ecc, buffered } = detectRamFormFactor(fullText);
  const speedMts = detectRamSpeedMts(fullText);
  const casLatency = detectCasLatency(fullText);

  const kitLabel = cap.modules && cap.moduleGb
    ? `${cap.modules}×${cap.moduleGb} GB`
    : `${cap.totalGb} GB`;

  const condition = normalizeCondition(
    `${raw.condition || ''} ${title} ${tags}`,
    raw.defaultCondition || 'new'
  );
  const warranty = parseWarranty(`${title} ${tags} ${body}`, raw.defaultWarranty || '');

  return {
    id: `${raw.retailer}:${raw.externalId}`,
    category: 'ram',
    retailer: raw.retailer,
    retailer_name: raw.retailerName,
    locale: raw.locale || 'us',
    currency: raw.currency || 'USD',
    title,
    url: raw.url,
    image_url: sanitizeImageUrl(raw.imageUrl),
    brand: detectBrand(title, raw.vendor),
    sku: cleanTitle(raw.sku || ''),
    price: roundPrice(price, 2),
    shipping: roundPrice(shipping, 2),
    total_price: totalPrice,
    capacity_gb: roundPrice(cap.totalGb, 2),
    price_per_gb: roundPrice(pricePerGb, 2),
    price_per_tb: roundPrice(pricePerGb * 1000, 2),
    condition,
    warranty,
    in_stock: raw.inStock !== false,
    buying_option: raw.buyingOption || 'buy_now',
    seller: cleanTitle(raw.seller || ''),
    seller_rating: raw.sellerRating != null ? Number(raw.sellerRating) : null,
    disk_type: '',
    form_factor: '',
    technology: '',
    interface: '',
    rpm: null,
    recording_tech: '',
    ram_type: ramType,
    ram_form_factor: ramFormFactor,
    ecc,
    buffered,
    speed_mts: speedMts,
    cas_latency: casLatency,
    modules: cap.modules,
    module_gb: cap.moduleGb,
    kit_label: kitLabel,
    updated_at: raw.updatedAt || new Date().toISOString(),
  };
}
