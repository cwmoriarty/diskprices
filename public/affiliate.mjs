// Shared affiliate link builder and trusted-site URL validator
// Used by both browser UI (public/app.js) and backend/Worker adapters.

export const DEFAULT_AFFILIATE_CONFIG = Object.freeze({
  amazonTag: 'diskprices0e6-20',
  ebayCampaignId: '5339281850',
  ebayRotationId: '711-53200-19255-0',
  bestbuyImpactUrl: '',
  bestbuyImpactPartnerId: '',
  bestbuyImpactAdId: '633495',
  bestbuyImpactCampaignId: '10014',
  rakutenSiteId: '',
  neweggMid: '44583',
  walmartImpactUrl: '',
  adoramaImpactUrl: '',
  bhBi: '',
  bhKbid: '',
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

const IMPACT_TRACKING_SITES = [
  ['https://bestbuy.7tiv.net', '7tiv.net'],
  ['https://adorama.rfvk.net', 'rfvk.net'],
  ['https://imp.i125364.net', 'i125364.net'],
  ['https://partner.pxf.io', 'pxf.io'],
  ['https://partner.sjv.io', 'sjv.io'],
  ['https://partner.evyy.net', 'evyy.net'],
  ['https://partner.ojrq.net', 'ojrq.net'],
  ['https://shop-links.co', 'shop-links.co'],
  ['https://howl.me', 'howl.me'],
];

const IMPACT_EXACT_ORIGINS = [
  'https://goto.bestbuy.com',
  'https://goto.walmart.com',
  'https://api.bestbuy.com',
];

const RAKUTEN_EXACT_ORIGINS = [
  'https://click.linksynergy.com',
];

export function isTrustedHttpsOrigin(candidateUrl, trustedOriginUrl) {
  if (typeof candidateUrl !== 'string' || !candidateUrl) return false;
  try {
    if (typeof globalThis !== 'undefined' && 'Origin' in globalThis && typeof globalThis.Origin?.from === 'function') {
      const candidateOrigin = globalThis.Origin.from(candidateUrl);
      const trustedOrigin = globalThis.Origin.from(trustedOriginUrl);
      if (candidateOrigin.opaque) return false;
      return candidateOrigin.isSameOrigin(trustedOrigin);
    }
    const parsed = new URL(candidateUrl);
    const trusted = new URL(trustedOriginUrl);
    return parsed.origin !== 'null' && parsed.protocol === 'https:' && parsed.origin === trusted.origin;
  } catch {
    return false;
  }
}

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
    rakutenSiteId: String(raw?.rakutenSiteId ?? '').trim(),
    neweggMid: String(raw?.neweggMid || DEFAULT_AFFILIATE_CONFIG.neweggMid).trim(),
    walmartImpactUrl: String(raw?.walmartImpactUrl ?? '').trim(),
    adoramaImpactUrl: String(raw?.adoramaImpactUrl ?? '').trim(),
    bhBi: String(raw?.bhBi ?? '').trim(),
    bhKbid: String(raw?.bhKbid ?? '').trim(),
  };
}

export function extractPublicAffiliateConfig(env = {}) {
  return normalizeAffiliateConfig({
    amazonTag: env.AMAZON_PARTNER_TAG || DEFAULT_AFFILIATE_CONFIG.amazonTag,
    ebayCampaignId: env.EBAY_CAMPAIGN_ID || DEFAULT_AFFILIATE_CONFIG.ebayCampaignId,
    ebayRotationId: env.EBAY_ROTATION_ID || DEFAULT_AFFILIATE_CONFIG.ebayRotationId,
    bestbuyImpactUrl: env.BESTBUY_IMPACT_BASE_URL || '',
    bestbuyImpactPartnerId: env.BESTBUY_IMPACT_PARTNER_ID || '',
    bestbuyImpactAdId: env.BESTBUY_IMPACT_AD_ID || DEFAULT_AFFILIATE_CONFIG.bestbuyImpactAdId,
    bestbuyImpactCampaignId: env.BESTBUY_IMPACT_CAMPAIGN_ID || DEFAULT_AFFILIATE_CONFIG.bestbuyImpactCampaignId,
    rakutenSiteId: env.RAKUTEN_SITE_ID || '',
    neweggMid: env.RAKUTEN_NEWEGG_MID || DEFAULT_AFFILIATE_CONFIG.neweggMid,
    walmartImpactUrl: env.WALMART_IMPACT_BASE_URL || '',
    adoramaImpactUrl: env.ADORAMA_IMPACT_BASE_URL || '',
    bhBi: env.BH_BI || '',
    bhKbid: env.BH_KBID || '',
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

function isNeweggUrl(urlStr) {
  return isTrustedHttpsSite(urlStr, 'https://www.newegg.com', 'newegg.com');
}

function isWalmartUrl(urlStr) {
  return isTrustedHttpsSite(urlStr, 'https://www.walmart.com', 'walmart.com');
}

function isAdoramaUrl(urlStr) {
  return isTrustedHttpsSite(urlStr, 'https://www.adorama.com', 'adorama.com');
}

function isBhPhotoUrl(urlStr) {
  return isTrustedHttpsSite(urlStr, 'https://www.bhphotovideo.com', 'bhphotovideo.com');
}

function isImpactTrackingHost(urlStr) {
  return (
    IMPACT_EXACT_ORIGINS.some((origin) => isTrustedHttpsOrigin(urlStr, origin)) ||
    IMPACT_TRACKING_SITES.some(([trusted, domain]) => isTrustedHttpsSite(urlStr, trusted, domain))
  );
}

function isRakutenTrackingHost(urlStr) {
  return RAKUTEN_EXACT_ORIGINS.some((origin) => isTrustedHttpsOrigin(urlStr, origin));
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

export function buildImpactWrappedUrl(targetUrl, impactBaseUrl, { subId = '', sku = '' } = {}) {
  if (typeof targetUrl !== 'string' || !targetUrl) return { url: targetUrl, sponsored: false };
  if (!impactBaseUrl || !isImpactTrackingHost(impactBaseUrl)) {
    return { url: targetUrl, sponsored: false };
  }
  try {
    const wrapped = new URL(impactBaseUrl);
    wrapped.searchParams.set('u', targetUrl);
    if (subId) wrapped.searchParams.set('subId1', String(subId).slice(0, 64));
    if (sku) wrapped.searchParams.set('prodsku', String(sku).slice(0, 32));
    return { url: wrapped.toString(), sponsored: true };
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
  if (isTrustedHttpsOrigin(targetUrl, 'https://api.bestbuy.com') && targetUrl.includes('/click/')) {
    return { url: targetUrl, sponsored: true };
  }
  if (
    isTrustedHttpsSite(targetUrl, 'https://bestbuy.7tiv.net', '7tiv.net') ||
    isTrustedHttpsOrigin(targetUrl, 'https://goto.bestbuy.com')
  ) {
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
  if (cfg.bestbuyImpactUrl && isImpactTrackingHost(cfg.bestbuyImpactUrl)) {
    impactBase = cfg.bestbuyImpactUrl;
  } else if (/^\d{4,12}$/.test(cfg.bestbuyImpactPartnerId)) {
    const adId = /^\d+$/.test(cfg.bestbuyImpactAdId) ? cfg.bestbuyImpactAdId : DEFAULT_AFFILIATE_CONFIG.bestbuyImpactAdId;
    const campId = /^\d+$/.test(cfg.bestbuyImpactCampaignId)
      ? cfg.bestbuyImpactCampaignId
      : DEFAULT_AFFILIATE_CONFIG.bestbuyImpactCampaignId;
    impactBase = `https://bestbuy.7tiv.net/c/${cfg.bestbuyImpactPartnerId}/${adId}/${campId}`;
  }

  if (!impactBase) return { url: targetUrl, sponsored: false };
  return buildImpactWrappedUrl(targetUrl, impactBase, { subId, sku });
}

export function buildNeweggAffiliateUrl(
  targetUrl,
  rawCfg = DEFAULT_AFFILIATE_CONFIG,
  { subId = '' } = {}
) {
  const cfg = normalizeAffiliateConfig(rawCfg);
  if (typeof targetUrl !== 'string' || !targetUrl) return { url: targetUrl, sponsored: false };

  // Already a Rakuten Advertising click URL (e.g. from Product Search API <linkurl>)
  if (isRakutenTrackingHost(targetUrl)) {
    try {
      const parsed = new URL(targetUrl);
      if (subId && !parsed.searchParams.has('u1')) parsed.searchParams.set('u1', String(subId).slice(0, 64));
      return { url: parsed.toString(), sponsored: true };
    } catch {
      return { url: targetUrl, sponsored: true };
    }
  }

  if (!isNeweggUrl(targetUrl)) return { url: targetUrl, sponsored: false };
  if (!cfg.rakutenSiteId || !/^[A-Za-z0-9._-]{4,32}$/.test(cfg.rakutenSiteId)) {
    return { url: targetUrl, sponsored: false };
  }
  const mid = /^\d{3,8}$/.test(cfg.neweggMid) ? cfg.neweggMid : DEFAULT_AFFILIATE_CONFIG.neweggMid;
  try {
    const wrapped = new URL('https://click.linksynergy.com/deeplink');
    wrapped.searchParams.set('id', cfg.rakutenSiteId);
    wrapped.searchParams.set('mid', mid);
    wrapped.searchParams.set('murl', targetUrl);
    if (subId) wrapped.searchParams.set('u1', String(subId).slice(0, 64));
    return { url: wrapped.toString(), sponsored: true };
  } catch {
    return { url: targetUrl, sponsored: false };
  }
}

export function buildWalmartAffiliateUrl(
  targetUrl,
  rawCfg = DEFAULT_AFFILIATE_CONFIG,
  { subId = '', sku = '' } = {}
) {
  const cfg = normalizeAffiliateConfig(rawCfg);
  if (typeof targetUrl !== 'string' || !targetUrl) return { url: targetUrl, sponsored: false };
  if (isImpactTrackingHost(targetUrl) && !isBestBuyUrl(targetUrl)) {
    try {
      const parsed = new URL(targetUrl);
      if (subId && !parsed.searchParams.has('subId1')) parsed.searchParams.set('subId1', String(subId).slice(0, 64));
      return { url: parsed.toString(), sponsored: true };
    } catch {
      return { url: targetUrl, sponsored: true };
    }
  }
  if (!isWalmartUrl(targetUrl)) return { url: targetUrl, sponsored: false };
  return buildImpactWrappedUrl(targetUrl, cfg.walmartImpactUrl, { subId, sku });
}

export function buildAdoramaAffiliateUrl(
  targetUrl,
  rawCfg = DEFAULT_AFFILIATE_CONFIG,
  { subId = '', sku = '' } = {}
) {
  const cfg = normalizeAffiliateConfig(rawCfg);
  if (typeof targetUrl !== 'string' || !targetUrl) return { url: targetUrl, sponsored: false };
  if (isImpactTrackingHost(targetUrl) && !isBestBuyUrl(targetUrl)) {
    try {
      const parsed = new URL(targetUrl);
      if (subId && !parsed.searchParams.has('subId1')) parsed.searchParams.set('subId1', String(subId).slice(0, 64));
      return { url: parsed.toString(), sponsored: true };
    } catch {
      return { url: targetUrl, sponsored: true };
    }
  }
  if (!isAdoramaUrl(targetUrl)) return { url: targetUrl, sponsored: false };
  return buildImpactWrappedUrl(targetUrl, cfg.adoramaImpactUrl, { subId, sku });
}

export function buildBhAffiliateUrl(targetUrl, rawCfg = DEFAULT_AFFILIATE_CONFIG) {
  const cfg = normalizeAffiliateConfig(rawCfg);
  if (!isBhPhotoUrl(targetUrl)) return { url: targetUrl, sponsored: false };
  if (!/^\d{2,10}$/.test(cfg.bhBi) || !/^\d{2,10}$/.test(cfg.bhKbid)) {
    return { url: targetUrl, sponsored: false };
  }
  try {
    const parsed = new URL(targetUrl);
    parsed.searchParams.set('BI', cfg.bhBi);
    parsed.searchParams.set('KBID', cfg.bhKbid);
    return { url: parsed.toString(), sponsored: true };
  } catch {
    return { url: targetUrl, sponsored: false };
  }
}

export function decorateOutboundListingUrl(item, rawCfg = DEFAULT_AFFILIATE_CONFIG, { placement = 'row' } = {}) {
  if (!item?.url) return { url: '#', sponsored: false };
  const cat = item.category || 'storage';
  const subId = `dp-${placement}-${cat}`;

  if (item.retailer === 'amazon' || isAmazonUrl(item.url)) {
    return buildAmazonAffiliateUrl(item.url, rawCfg);
  }
  if (item.retailer === 'newegg' || isNeweggUrl(item.url) || isRakutenTrackingHost(item.url)) {
    return buildNeweggAffiliateUrl(item.url, rawCfg, { subId });
  }
  if (item.retailer === 'bestbuy' || isBestBuyUrl(item.url) || isTrustedHttpsSite(item.url, 'https://bestbuy.7tiv.net', '7tiv.net')) {
    return buildBestBuyAffiliateUrl(item.url, rawCfg, { subId, sku: item.sku || '' });
  }
  if (item.retailer === 'walmart' || isWalmartUrl(item.url)) {
    return buildWalmartAffiliateUrl(item.url, rawCfg, { subId, sku: item.sku || '' });
  }
  if (item.retailer === 'adorama' || isAdoramaUrl(item.url)) {
    return buildAdoramaAffiliateUrl(item.url, rawCfg, { subId, sku: item.sku || '' });
  }
  if (item.retailer === 'bhphoto' || isBhPhotoUrl(item.url)) {
    return buildBhAffiliateUrl(item.url, rawCfg);
  }
  if (item.retailer === 'ebay' || isEbayUrl(item.url)) {
    return buildEbayAffiliateUrl(item.url, rawCfg, { customId: subId });
  }
  // Preserve already-tracked Impact partner links from catalog feeds (e.g. Monoprice, Corsair)
  if (isImpactTrackingHost(item.url)) {
    return { url: item.url, sponsored: true };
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
  const subId = `dp-toolbar-${category}`;

  const amazonRaw = `https://www.amazon.com/s?k=${qEnc}&s=price-asc-rank`;
  const neweggRaw = `https://www.newegg.com/p/pl?d=${qEnc}&Order=1`;
  const bestbuyRaw = `https://www.bestbuy.com/site/searchpage.jsp?st=${qEnc}&sp=%2Bcurrentprice%20skuidsaas`;
  const bhRaw = `https://www.bhphotovideo.com/c/search?Ntt=${qEnc}&srtclk=sort&sts=ma&sort=PRICE_LOW_TO_HIGH`;
  const adoramaRaw = `https://www.adorama.com/l/?searchInfo=${qEnc}&sf=PriceLowToHigh`;
  const walmartRaw = `https://www.walmart.com/search?q=${qEnc}&sort=price_low`;
  const microcenterRaw = `https://www.microcenter.com/search/search_results.aspx?Ntt=${qEnc}&sortby=pricelow`;
  const ebayRaw = `https://www.ebay.com/sch/i.html?_nkw=${qEnc}&_sacat=${ebayCat}&_sop=15${ebayCond}`;

  return {
    amazon: buildAmazonAffiliateUrl(amazonRaw, rawCfg),
    newegg: buildNeweggAffiliateUrl(neweggRaw, rawCfg, { subId }),
    bestbuy: buildBestBuyAffiliateUrl(bestbuyRaw, rawCfg, { subId }),
    bh: buildBhAffiliateUrl(bhRaw, rawCfg),
    adorama: buildAdoramaAffiliateUrl(adoramaRaw, rawCfg, { subId }),
    walmart: buildWalmartAffiliateUrl(walmartRaw, rawCfg, { subId }),
    microcenter: { url: microcenterRaw, sponsored: false },
    ebay: buildEbayAffiliateUrl(ebayRaw, rawCfg, { customId: subId }),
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
  const subId = `dp-${placement}-${category}`;
  const ebayCat = category === 'ram' ? '170083' : category === 'cpu' ? '164' : category === 'gpu' ? '27386' : '56083';

  const builders = {
    amazon: () => {
      const res = buildAmazonAffiliateUrl(`https://www.amazon.com/s?k=${qEnc}`, rawCfg);
      return { id: 'amazon', label: 'Amazon', url: res.url, sponsored: res.sponsored, ariaLabel: `Check ${query} price on Amazon` };
    },
    newegg: () => {
      const res = buildNeweggAffiliateUrl(`https://www.newegg.com/p/pl?d=${qEnc}&Order=1`, rawCfg, { subId });
      return { id: 'newegg', label: 'Newegg', url: res.url, sponsored: res.sponsored, ariaLabel: `Check ${query} price on Newegg` };
    },
    bestbuy: () => {
      const res = buildBestBuyAffiliateUrl(`https://www.bestbuy.com/site/searchpage.jsp?st=${qEnc}&sp=%2Bcurrentprice%20skuidsaas`, rawCfg, { subId });
      return { id: 'bestbuy', label: 'Best Buy', url: res.url, sponsored: res.sponsored, ariaLabel: `Check ${query} price on Best Buy` };
    },
    bhphoto: () => {
      const res = buildBhAffiliateUrl(`https://www.bhphotovideo.com/c/search?Ntt=${qEnc}&srtclk=sort&sts=ma&sort=PRICE_LOW_TO_HIGH`, rawCfg);
      return { id: 'bhphoto', label: 'B&H', url: res.url, sponsored: res.sponsored, ariaLabel: `Check ${query} price on B&H` };
    },
    adorama: () => {
      const res = buildAdoramaAffiliateUrl(`https://www.adorama.com/l/?searchInfo=${qEnc}&sf=PriceLowToHigh`, rawCfg, { subId });
      return { id: 'adorama', label: 'Adorama', url: res.url, sponsored: res.sponsored, ariaLabel: `Check ${query} price on Adorama` };
    },
    walmart: () => {
      const res = buildWalmartAffiliateUrl(`https://www.walmart.com/search?q=${qEnc}&sort=price_low`, rawCfg, { subId });
      return { id: 'walmart', label: 'Walmart', url: res.url, sponsored: res.sponsored, ariaLabel: `Check ${query} price on Walmart` };
    },
    microcenter: () => ({
      id: 'microcenter',
      label: 'Micro Center',
      url: `https://www.microcenter.com/search/search_results.aspx?Ntt=${qEnc}&sortby=pricelow`,
      sponsored: false,
      ariaLabel: `Check ${query} price on Micro Center`,
    }),
    ebay: () => {
      const res = buildEbayAffiliateUrl(`https://www.ebay.com/sch/i.html?_nkw=${qEnc}&_sacat=${ebayCat}&_sop=15`, rawCfg, { customId: subId });
      return { id: 'ebay', label: 'eBay', url: res.url, sponsored: res.sponsored, ariaLabel: `Check ${query} price on eBay` };
    },
  };

  const order = placement === 'compare'
    ? ['amazon', 'newegg', 'bestbuy', 'bhphoto', 'adorama', 'walmart', 'microcenter', 'ebay']
    : placement === 'xy'
      ? ['amazon', 'newegg', 'bestbuy', 'bhphoto']
      : ['amazon', 'newegg', 'bestbuy'];

  const links = [];
  for (const key of order) {
    if (item.retailer === key) continue;
    links.push(builders[key]());
  }
  return links;
}

// Curated Amazon ASINs with user-verified static prices (manual snapshot, non-API).
export const AMAZON_SPOTLIGHT_CHECKED_AT = 'Dec 14';

export const AMAZON_SPOTLIGHT_SKUS = Object.freeze({
  storage: Object.freeze([
    Object.freeze({ asin: 'B01AIRP8WY', kind: 'HDD', title: 'Dell 3 TB Enterprise SAS', spec: '3 TB · SAS · Used', price: 51, unitPrice: '$17.00/TB' }),
    Object.freeze({ asin: 'B07FF6KRG5', kind: 'HDD', title: 'Dell 4 TB 7.2K NL-SAS', spec: '4 TB · SAS · Used', price: 71, unitPrice: '$17.75/TB' }),
    Object.freeze({ asin: 'B00D7IMI4I', kind: 'HDD', title: 'Seagate Constellation ES 3 TB', spec: '3 TB · SAS · Used', price: 56, unitPrice: '$18.67/TB' }),
    Object.freeze({ asin: 'B0CQD48RJS', kind: 'SSD', title: 'Seagate Game Drive 2 TB', spec: '2 TB · External · New', price: 148, unitPrice: '$74.05/TB' }),
    Object.freeze({ asin: 'B0HLWW25LS', kind: 'SSD', title: 'X5 Data Pro 1 TB SATA', spec: '1 TB · 2.5" SATA · New', price: 79, unitPrice: '$78.99/TB' }),
    Object.freeze({ asin: 'B0CXHP217P', kind: 'SSD', title: 'Fikwot FX815 4 TB SATA', spec: '4 TB · 2.5" SATA · New', price: 342, unitPrice: '$85.50/TB' }),
  ]),
  ram: Object.freeze([
    Object.freeze({ asin: 'B0HJ4ZMCZF', kind: 'RAM', title: '16 GB DDR4-2133 SO-DIMM', spec: '16 GB · DDR4 · New', price: 80, unitPrice: '$5.00/GB' }),
    Object.freeze({ asin: 'B088PYSHWS', kind: 'RAM', title: 'SK Hynix 8 GB DDR4 SO-DIMM', spec: '8 GB · DDR4 · Used', price: 41, unitPrice: '$5.12/GB' }),
    Object.freeze({ asin: 'B0H9NWV11D', kind: 'RAM', title: 'PUSKILL 16 GB DDR4-3200 SO-DIMM', spec: '16 GB · DDR4 · New', price: 85, unitPrice: '$5.34/GB' }),
  ]),
});

export function buildAmazonSpotlightLinks(category, rawCfg = DEFAULT_AFFILIATE_CONFIG) {
  const entries = AMAZON_SPOTLIGHT_SKUS[category];
  if (!Array.isArray(entries) || entries.length === 0) return [];
  return entries.map((sku) => {
    const res = buildAmazonAffiliateUrl(`https://www.amazon.com/dp/${sku.asin}`, rawCfg);
    return {
      asin: sku.asin,
      kind: sku.kind,
      title: sku.title,
      spec: sku.spec,
      price: sku.price,
      unitPrice: sku.unitPrice,
      checkedAt: AMAZON_SPOTLIGHT_CHECKED_AT,
      url: res.url,
      sponsored: res.sponsored,
    };
  });
}

const AMAZON_ASIN_RE = /\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/ASIN)\/([A-Z0-9]{10})(?:[/?#]|$)/i;

export function tagAmazonInputUrl(rawInput, rawCfg = DEFAULT_AFFILIATE_CONFIG) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return { ok: false, url: '', error: 'Paste or drop an Amazon URL.' };

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, url: '', error: 'Enter a valid Amazon URL (e.g. https://www.amazon.com/dp/B01AIRP8WY).' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, url: '', error: 'Only https:// Amazon URLs are supported.' };
  }
  parsed.protocol = 'https:';

  const asinMatch = parsed.pathname.match(AMAZON_ASIN_RE);
  if (asinMatch) {
    parsed.pathname = `/dp/${asinMatch[1].toUpperCase()}`;
    parsed.search = '';
    parsed.hash = '';
  }

  const tagged = buildAmazonAffiliateUrl(parsed.toString(), rawCfg);
  if (!tagged.sponsored) {
    return { ok: false, url: '', error: 'URL must be an Amazon domain (such as amazon.com).' };
  }
  return { ok: true, url: tagged.url, asin: asinMatch ? asinMatch[1].toUpperCase() : null, error: '' };
}
