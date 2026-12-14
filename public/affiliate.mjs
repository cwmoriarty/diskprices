// Shared affiliate link builder and trusted-site URL validator
// Used by both browser UI (public/app.js) and backend/Worker adapters.

export const DEFAULT_AFFILIATE_CONFIG = Object.freeze({
  amazonTag: 'diskprices0e6-20',
  ebayCampaignId: '',
  ebayRotationId: '711-53200-19255-0',
  bestbuyImpactUrl: '',
  bestbuyImpactPartnerId: '',
  bestbuyImpactAdId: '633495',
  bestbuyImpactCampaignId: '10014',
});

const AMAZON_SITES = [
  ['https://www.amazon.com', 'amazon.com'],
  ['https://www.amazon.co.uk', 'amazon.co.uk'],
  ['https://www.amazon.de', 'amazon.de'],
  ['https://www.amazon.ca', 'amazon.ca'],
  ['https://www.amazon.fr', 'amazon.fr'],
  ['https://www.amazon.it', 'amazon.it'],
  ['https://www.amazon.es', 'amazon.es'],
  ['https://www.amazon.in', 'amazon.in'],
  ['https://www.amazon.com.au', 'amazon.com.au'],
  ['https://www.amazon.co.jp', 'amazon.co.jp'],
];

const EBAY_SITES = [
  ['https://www.ebay.com', 'ebay.com'],
  ['https://www.ebay.co.uk', 'ebay.co.uk'],
  ['https://www.ebay.de', 'ebay.de'],
  ['https://www.ebay.ca', 'ebay.ca'],
  ['https://www.ebay.com.au', 'ebay.com.au'],
  ['https://www.ebay.fr', 'ebay.fr'],
  ['https://www.ebay.it', 'ebay.it'],
  ['https://www.ebay.es', 'ebay.es'],
];

const IMPACT_DOMAINS = [
  ['https://bestbuy.7tiv.net', '7tiv.net'],
  ['https://goto.bestbuy.com', 'bestbuy.com'],
  ['https://shop-links.co', 'shop-links.co'],
  ['https://howl.me', 'howl.me'],
  ['https://api.bestbuy.com', 'bestbuy.com'],
];

export function isTrustedHttpsSite(candidateUrl, trustedUrl, registrableDomain) {
  if (typeof candidateUrl !== 'string' || !candidateUrl) return false;
  try {
    if (typeof globalThis !== 'undefined' && 'Origin' in globalThis && typeof globalThis.Origin?.from === 'function') {
      const candidateOrigin = globalThis.Origin.from(candidateUrl);
      const trustedOrigin = globalThis.Origin.from(trustedUrl);
      if (candidateOrigin.opaque) return false;
      return candidateOrigin.isSameSite(trustedOrigin);
    }
    const parsed = new URL(candidateUrl);
    const trusted = new URL(trustedUrl);
    return (
      parsed.origin !== 'null' &&
      parsed.protocol === 'https:' &&
      parsed.protocol === trusted.protocol &&
      (parsed.hostname === registrableDomain || parsed.hostname.endsWith(`.${registrableDomain}`))
    );
  } catch {
    return false;
  }
}

export function normalizeAffiliateConfig(raw = {}) {
  return {
    amazonTag: String(raw?.amazonTag ?? DEFAULT_AFFILIATE_CONFIG.amazonTag).trim(),
    ebayCampaignId: String(raw?.ebayCampaignId ?? '').trim(),
    ebayRotationId: String(raw?.ebayRotationId || DEFAULT_AFFILIATE_CONFIG.ebayRotationId).trim(),
    bestbuyImpactUrl: String(raw?.bestbuyImpactUrl ?? '').trim(),
    bestbuyImpactPartnerId: String(raw?.bestbuyImpactPartnerId ?? '').trim(),
    bestbuyImpactAdId: String(raw?.bestbuyImpactAdId || DEFAULT_AFFILIATE_CONFIG.bestbuyImpactAdId).trim(),
    bestbuyImpactCampaignId: String(raw?.bestbuyImpactCampaignId || DEFAULT_AFFILIATE_CONFIG.bestbuyImpactCampaignId).trim(),
  };
}

export function extractPublicAffiliateConfig(env = {}) {
  return normalizeAffiliateConfig({
    amazonTag: env.AMAZON_PARTNER_TAG || DEFAULT_AFFILIATE_CONFIG.amazonTag,
    ebayCampaignId: env.EBAY_CAMPAIGN_ID || '',
    ebayRotationId: env.EBAY_ROTATION_ID || DEFAULT_AFFILIATE_CONFIG.ebayRotationId,
    bestbuyImpactUrl: env.BESTBUY_IMPACT_BASE_URL || '',
    bestbuyImpactPartnerId: env.BESTBUY_IMPACT_PARTNER_ID || '',
    bestbuyImpactAdId: env.BESTBUY_IMPACT_AD_ID || DEFAULT_AFFILIATE_CONFIG.bestbuyImpactAdId,
    bestbuyImpactCampaignId: env.BESTBUY_IMPACT_CAMPAIGN_ID || DEFAULT_AFFILIATE_CONFIG.bestbuyImpactCampaignId,
  });
}

function isAmazonUrl(urlStr) {
  return AMAZON_SITES.some(([trusted, domain]) => isTrustedHttpsSite(urlStr, trusted, domain));
}

function isEbayUrl(urlStr) {
  return EBAY_SITES.some(([trusted, domain]) => isTrustedHttpsSite(urlStr, trusted, domain));
}

function isBestBuyUrl(urlStr) {
  return isTrustedHttpsSite(urlStr, 'https://www.bestbuy.com', 'bestbuy.com');
}

function isBestBuyImpactHost(urlStr) {
  return IMPACT_DOMAINS.some(([trusted, domain]) => isTrustedHttpsSite(urlStr, trusted, domain));
}

export function buildAmazonAffiliateUrl(targetUrl, rawCfg = DEFAULT_AFFILIATE_CONFIG) {
  const cfg = normalizeAffiliateConfig(rawCfg);
  if (!isAmazonUrl(targetUrl)) return { url: targetUrl, sponsored: false };
  if (!cfg.amazonTag) return { url: targetUrl, sponsored: false };
  try {
    const parsed = new URL(targetUrl);
    parsed.searchParams.set('tag', cfg.amazonTag);
    return { url: parsed.toString(), sponsored: true };
  } catch {
    return { url: targetUrl, sponsored: false };
  }
}

export function buildEbayAffiliateUrl(targetUrl, rawCfg = DEFAULT_AFFILIATE_CONFIG, { customId = '' } = {}) {
  const cfg = normalizeAffiliateConfig(rawCfg);
  if (!isEbayUrl(targetUrl)) return { url: targetUrl, sponsored: false };
  try {
    const parsed = new URL(targetUrl);
    if (parsed.searchParams.has('campid')) {
      return { url: parsed.toString(), sponsored: true };
    }
    if (!cfg.ebayCampaignId) return { url: targetUrl, sponsored: false };
    parsed.searchParams.set('mkevt', '1');
    parsed.searchParams.set('mkcid', '1');
    parsed.searchParams.set('mkrid', cfg.ebayRotationId);
    parsed.searchParams.set('campid', cfg.ebayCampaignId);
    parsed.searchParams.set('toolid', '10001');
    if (customId) parsed.searchParams.set('customid', String(customId).slice(0, 64));
    return { url: parsed.toString(), sponsored: true };
  } catch {
    return { url: targetUrl, sponsored: false };
  }
}

export function buildBestBuyAffiliateUrl(
  targetUrl,
  rawCfg = DEFAULT_AFFILIATE_CONFIG,
  { subId = '', sku = '' } = {}
) {
  const cfg = normalizeAffiliateConfig(rawCfg);
  if (typeof targetUrl !== 'string' || !targetUrl) return { url: targetUrl, sponsored: false };

  // Already a Best Buy Click API or Impact tracking link
  if (
    isTrustedHttpsSite(targetUrl, 'https://api.bestbuy.com', 'bestbuy.com') &&
    targetUrl.includes('/click/')
  ) {
    return { url: targetUrl, sponsored: true };
  }
  if (isTrustedHttpsSite(targetUrl, 'https://bestbuy.7tiv.net', '7tiv.net')) {
    try {
      const parsed = new URL(targetUrl);
      if (subId && !parsed.searchParams.has('subId1')) parsed.searchParams.set('subId1', String(subId).slice(0, 64));
      return { url: parsed.toString(), sponsored: true };
    } catch {
      return { url: targetUrl, sponsored: true };
    }
  }

  if (!isBestBuyUrl(targetUrl)) return { url: targetUrl, sponsored: false };

  let impactBase = '';
  if (cfg.bestbuyImpactUrl && isBestBuyImpactHost(cfg.bestbuyImpactUrl)) {
    impactBase = cfg.bestbuyImpactUrl;
  } else if (/^\d{4,12}$/.test(cfg.bestbuyImpactPartnerId)) {
    const adId = /^\d+$/.test(cfg.bestbuyImpactAdId) ? cfg.bestbuyImpactAdId : DEFAULT_AFFILIATE_CONFIG.bestbuyImpactAdId;
    const campId = /^\d+$/.test(cfg.bestbuyImpactCampaignId)
      ? cfg.bestbuyImpactCampaignId
      : DEFAULT_AFFILIATE_CONFIG.bestbuyImpactCampaignId;
    impactBase = `https://bestbuy.7tiv.net/c/${cfg.bestbuyImpactPartnerId}/${adId}/${campId}`;
  }

  if (!impactBase) return { url: targetUrl, sponsored: false };

  try {
    const wrapped = new URL(impactBase);
    wrapped.searchParams.set('u', targetUrl);
    if (subId) wrapped.searchParams.set('subId1', String(subId).slice(0, 64));
    if (sku) wrapped.searchParams.set('prodsku', String(sku).slice(0, 32));
    return { url: wrapped.toString(), sponsored: true };
  } catch {
    return { url: targetUrl, sponsored: false };
  }
}

export function decorateOutboundListingUrl(item, rawCfg = DEFAULT_AFFILIATE_CONFIG, { placement = 'row' } = {}) {
  if (!item?.url) return { url: '#', sponsored: false };
  const cat = item.category || 'storage';
  if (item.retailer === 'amazon' || isAmazonUrl(item.url)) {
    return buildAmazonAffiliateUrl(item.url, rawCfg);
  }
  if (item.retailer === 'bestbuy' || isBestBuyUrl(item.url) || isTrustedHttpsSite(item.url, 'https://bestbuy.7tiv.net', '7tiv.net')) {
    return buildBestBuyAffiliateUrl(item.url, rawCfg, { subId: `dp-${placement}-${cat}`, sku: item.sku || '' });
  }
  if (item.retailer === 'ebay' || isEbayUrl(item.url)) {
    return buildEbayAffiliateUrl(item.url, rawCfg, { customId: `dp-${placement}-${cat}` });
  }
  return { url: item.url, sponsored: false };
}

function cleanModelPhrase(rawTitle) {
  return String(rawTitle || '')
    .replace(/\b(manufacturer\s+recertified|factory\s+recertified|seller\s+refurbished|refurbished|renewed|used|open\s+box|pull|bulk\s+pack|oem|grade\s+[a-c]|free\s+shipping|tested|working)\b/gi, ' ')
    .replace(/[()[\]|,/—–]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePartSku(rawSku) {
  const s = String(rawSku || '').trim();
  if (!s || /\s/.test(s)) return '';
  // Reject internal multi-underscore retailer codes (e.g. SWP_14TBSAS35_DAS_MR_CR_12G_2)
  if ((s.match(/_/g) || []).length >= 2) return '';
  const stripped = s
    .replace(/[-_](?:SR|MR|FR|RF|RC|REC|REF|USED|OB|NEW|BULK|OEM)$/i, '')
    .replace(/-(?:HP|IBM|DELL|HPE|EMC|LENOVO)$/i, '');
  if (
    stripped.length < 5 ||
    stripped.length > 22 ||
    !/[A-Za-z]/.test(stripped) ||
    !/\d/.test(stripped) ||
    /^(sku|item|var|prod)[-_]?\d+$/i.test(stripped) ||
    stripped.includes('_')
  ) {
    return '';
  }
  return stripped;
}

export function buildItemSearchQuery(item, category = item?.category || 'storage') {
  if (!item) return '';
  if (category === 'cpu' && item.cpu_model) {
    return item.cpu_model;
  }
  if (category === 'gpu' && item.gpu_model) {
    const vram = item.vram_gb && !String(item.gpu_model).includes(`${item.vram_gb}GB`) ? `${item.vram_gb}GB` : '';
    return [item.gpu_model, vram].filter(Boolean).join(' ');
  }

  const brand = String(item.brand || '').trim();
  const partSku = normalizePartSku(item.sku);

  if (category === 'storage') {
    const capLabel = item.capacity_gb >= 1000
      ? `${Number((item.capacity_gb / 1000).toFixed(2))}TB`
      : item.capacity_gb
        ? `${Math.round(item.capacity_gb)}GB`
        : '';
    if (partSku) {
      return [brand, partSku, capLabel].filter(Boolean).join(' ');
    }
    const kindWord = item.disk_type === 'm2_nvme'
      ? 'M.2 NVMe SSD'
      : item.disk_type === 'external_ssd'
        ? 'external SSD'
        : item.disk_type === 'external_hdd'
          ? 'external hard drive'
          : item.disk_type === 'microsd'
            ? 'microSDXC'
            : item.disk_type === 'sd_card'
              ? 'SDXC card'
              : item.technology === 'SSD'
                ? 'SSD'
                : 'hard drive';
    const iface = item.interface && !kindWord.includes(item.interface) ? item.interface : '';
    const usefulBrand = brand && !/water panther|savemyserver|serverpartdeals/i.test(brand) ? brand : '';
    return [usefulBrand, capLabel, iface, kindWord].filter(Boolean).join(' ') || cleanModelPhrase(item.title).split(' ').slice(0, 6).join(' ');
  }

  if (category === 'ram') {
    const capLabel = item.capacity_gb ? `${Math.round(item.capacity_gb)}GB` : '';
    const gen = item.ram_type ? item.ram_type.toUpperCase() : '';
    const speed = item.speed_mts ? `${item.speed_mts}` : '';
    if (partSku && !/^7[56]TT/i.test(partSku)) {
      return [brand, partSku, capLabel, gen].filter(Boolean).join(' ');
    }
    const ecc = item.ecc ? 'ECC' : '';
    const ff = item.ram_form_factor === 'sodimm' ? 'SODIMM' : item.ram_form_factor === 'rdimm' ? 'RDIMM' : item.ram_form_factor === 'lrdimm' ? 'LRDIMM' : '';
    return [brand, capLabel, gen, speed, ecc, ff, 'RAM'].filter(Boolean).join(' ');
  }

  const cleaned = cleanModelPhrase(item.title).split(' ').slice(0, 6).join(' ');
  return cleaned || [brand, 'CPU'].filter(Boolean).join(' ');
}

export function buildToolbarJumpLinks({ category, query, conditionNewOnly = false }, rawCfg = DEFAULT_AFFILIATE_CONFIG) {
  const qEnc = encodeURIComponent(String(query || '').trim());
  const ebayCat = category === 'ram' ? '170083' : category === 'cpu' ? '164' : category === 'gpu' ? '27386' : '56083';
  const ebayCond = conditionNewOnly ? '&LH_ItemCondition=1000' : '';

  const ebayRaw = `https://www.ebay.com/sch/i.html?_nkw=${qEnc}&_sacat=${ebayCat}&_sop=15${ebayCond}`;
  const amazonRaw = `https://www.amazon.com/s?k=${qEnc}&s=price-asc-rank`;
  const bestbuyRaw = `https://www.bestbuy.com/site/searchpage.jsp?st=${qEnc}&sp=%2Bcurrentprice%20skuidsaas`;
  const neweggRaw = `https://www.newegg.com/p/pl?d=${qEnc}&Order=1`;

  return {
    ebay: buildEbayAffiliateUrl(ebayRaw, rawCfg, { customId: `dp-toolbar-${category}` }),
    amazon: buildAmazonAffiliateUrl(amazonRaw, rawCfg),
    bestbuy: buildBestBuyAffiliateUrl(bestbuyRaw, rawCfg, { subId: `dp-toolbar-${category}` }),
    newegg: { url: neweggRaw, sponsored: false },
  };
}

export function buildRetailerCheckLinks(
  item,
  category,
  rawCfg = DEFAULT_AFFILIATE_CONFIG,
  { placement = 'row' } = {}
) {
  const query = buildItemSearchQuery(item, category);
  if (!query) return [];
  const qEnc = encodeURIComponent(query);
  const links = [];

  if (item.retailer !== 'amazon') {
    const amz = buildAmazonAffiliateUrl(`https://www.amazon.com/s?k=${qEnc}`, rawCfg);
    links.push({
      id: 'amazon',
      label: 'Amazon',
      url: amz.url,
      sponsored: amz.sponsored,
      ariaLabel: `Check ${query} price on Amazon`,
    });
  }

  if (item.retailer !== 'bestbuy') {
    const bb = buildBestBuyAffiliateUrl(
      `https://www.bestbuy.com/site/searchpage.jsp?st=${qEnc}&sp=%2Bcurrentprice%20skuidsaas`,
      rawCfg,
      { subId: `dp-${placement}-${category}`, sku: '' }
    );
    links.push({
      id: 'bestbuy',
      label: 'Best Buy',
      url: bb.url,
      sponsored: bb.sponsored,
      ariaLabel: `Check ${query} price on Best Buy`,
    });
  }

  if (item.retailer !== 'ebay' && placement === 'compare') {
    const ebayCat = category === 'ram' ? '170083' : category === 'cpu' ? '164' : category === 'gpu' ? '27386' : '56083';
    const eb = buildEbayAffiliateUrl(
      `https://www.ebay.com/sch/i.html?_nkw=${qEnc}&_sacat=${ebayCat}&_sop=15`,
      rawCfg,
      { customId: `dp-${placement}-${category}` }
    );
    links.push({
      id: 'ebay',
      label: 'eBay',
      url: eb.url,
      sponsored: eb.sponsored,
      ariaLabel: `Check ${query} price on eBay`,
    });
  }

  return links;
}
