import { parseStorageListing } from '../parsers/storage.mjs';
import { parseRamListing } from '../parsers/ram.mjs';
import { parseCpuListing } from '../parsers/cpu.mjs';
import { parseGpuListing } from '../parsers/gpu.mjs';
import { DEFAULT_AFFILIATE_CONFIG, buildAmazonAffiliateUrl } from '../../public/affiliate.mjs';
import { AMAZON_CURATED_SNAPSHOT_AT, AMAZON_CURATED_STORAGE } from '../data/amazon-curated.mjs';

const REGION_TOKEN_URL = {
  na: 'https://api.amazon.com/auth/o2/token',
  eu: 'https://api.amazon.co.uk/auth/o2/token',
  fe: 'https://api.amazon.co.jp/auth/o2/token',
};

const MARKETPLACE_TO_LOCALE = {
  'www.amazon.com': { locale: 'us', currency: 'USD' },
  'www.amazon.co.uk': { locale: 'uk', currency: 'GBP' },
  'www.amazon.de': { locale: 'de', currency: 'EUR' },
  'www.amazon.ca': { locale: 'ca', currency: 'CAD' },
  'www.amazon.fr': { locale: 'fr', currency: 'EUR' },
  'www.amazon.it': { locale: 'it', currency: 'EUR' },
  'www.amazon.es': { locale: 'es', currency: 'EUR' },
  'www.amazon.in': { locale: 'in', currency: 'INR' },
  'www.amazon.com.au': { locale: 'au', currency: 'AUD' },
  'www.amazon.co.jp': { locale: 'jp', currency: 'JPY' },
};

const AMAZON_QUERIES = [
  { category: 'storage', keywords: 'internal hard drive 3.5 inch NAS CMR' },
  { category: 'storage', keywords: 'external hard drive desktop USB' },
  { category: 'storage', keywords: 'M.2 NVMe SSD PCIe 4.0' },
  { category: 'storage', keywords: '2.5 inch SATA SSD' },
  { category: 'storage', keywords: 'external portable SSD USB-C' },
  { category: 'storage', keywords: 'microSD SDXC memory card' },
  { category: 'ram', keywords: 'DDR5 desktop RAM 32GB 64GB' },
  { category: 'ram', keywords: 'DDR4 desktop RAM 32GB 64GB' },
  { category: 'ram', keywords: 'DDR5 DDR4 laptop SODIMM RAM' },
  { category: 'ram', keywords: 'ECC RDIMM server memory DDR4 DDR5' },
  { category: 'cpu', keywords: 'AMD Ryzen desktop processor AM5 AM4' },
  { category: 'cpu', keywords: 'Intel Core desktop processor LGA1700 LGA1851' },
  { category: 'gpu', keywords: 'NVIDIA GeForce RTX graphics card GPU' },
  { category: 'gpu', keywords: 'AMD Radeon RX graphics card GPU' },
];

export function normalizeAmazonItem(item, { category, locale = 'us', currency = 'USD', partnerTag = '' }) {
  if (!item || !item.asin) return null;
  const title = item.itemInfo?.title?.displayValue;
  const rawUrl = item.detailPageURL;
  const offer = item.offersV2?.listings?.[0] || item.offers?.listings?.[0];
  const price = Number(offer?.price?.money?.amount ?? offer?.price?.amount);
  if (!title || !rawUrl || !Number.isFinite(price) || price <= 0) return null;
  const url = partnerTag ? buildAmazonAffiliateUrl(rawUrl, { amazonTag: partnerTag }).url : rawUrl;

  const conditionVal = offer?.condition?.value || 'New';
  const raw = {
    retailer: 'amazon',
    retailerName: 'Amazon',
    externalId: item.asin,
    locale,
    currency: offer?.price?.money?.currency || offer?.price?.currency || currency,
    title,
    vendor: item.itemInfo?.byLineInfo?.brand?.displayValue || '',
    sku: item.asin,
    price,
    shipping: 0,
    condition: conditionVal,
    defaultCondition: 'new',
    inStock: offer?.availability?.type !== 'OUT_OF_STOCK',
    url,
    imageUrl: item.images?.primary?.medium?.url || item.images?.primary?.large?.url || '',
  };

  return category === 'ram'
    ? parseRamListing(raw)
    : category === 'cpu'
      ? parseCpuListing(raw)
      : category === 'gpu'
        ? parseGpuListing(raw)
        : parseStorageListing(raw);
}

async function getAmazonAccessToken({ clientId, clientSecret, region }) {
  const tokenUrl = REGION_TOKEN_URL[region] || REGION_TOKEN_URL.na;
  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
      scope: 'creatorsapi::default',
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Amazon Creators OAuth failed (HTTP ${res.status}): ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  if (!data.access_token) throw new Error('Amazon Creators OAuth missing access_token');
  return data.access_token;
}

export function normalizeCuratedAmazonRow(row, partnerTag = DEFAULT_AFFILIATE_CONFIG.amazonTag) {
  if (!row || !row.asin || !row.title || !Number.isFinite(row.price) || row.price <= 0) return null;
  const rawUrl = `https://www.amazon.com/dp/${row.asin}`;
  const url = buildAmazonAffiliateUrl(rawUrl, { amazonTag: partnerTag || DEFAULT_AFFILIATE_CONFIG.amazonTag }).url;
  const condStr = row.condition || 'Used';
  const raw = {
    retailer: 'amazon',
    retailerName: 'Amazon',
    externalId: `${row.asin}-${condStr.toLowerCase()}`,
    locale: 'us',
    currency: 'USD',
    title: row.title,
    sku: row.asin,
    price: row.price,
    shipping: 0,
    condition: condStr,
    defaultCondition: condStr.toLowerCase() === 'new' ? 'new' : 'used',
    warranty: row.warranty || '',
    inStock: true,
    url,
    imageUrl: '',
    updatedAt: row.checkedAt || AMAZON_CURATED_SNAPSHOT_AT,
  };
  const parsed = parseStorageListing(raw);
  if (!parsed) return null;
  return {
    ...parsed,
    is_snapshot: 1,
    updated_at: row.checkedAt || AMAZON_CURATED_SNAPSHOT_AT,
  };
}

export function createAmazonAdapter(runtimeEnv = typeof process !== 'undefined' ? process.env : {}) {
  const hasApiKeys = () => Boolean(
    runtimeEnv.AMAZON_CREATORS_CREDENTIAL_ID &&
    runtimeEnv.AMAZON_CREATORS_CREDENTIAL_SECRET &&
    runtimeEnv.AMAZON_PARTNER_TAG
  );

  return {
    slug: 'amazon',
    name: 'Amazon',
    kind: hasApiKeys() ? 'official_api' : 'snapshot',
    categories: 'storage,ram,cpu,gpu',
    locale: 'us',
    batch: 2,
    website: 'https://www.amazon.com',
    requiresKeys: 'AMAZON_CREATORS_CREDENTIAL_ID,AMAZON_CREATORS_CREDENTIAL_SECRET,AMAZON_PARTNER_TAG',
    isConfigured() {
      return hasApiKeys() || AMAZON_CURATED_STORAGE.length > 0;
    },
    async sync() {
      const clientId = runtimeEnv.AMAZON_CREATORS_CREDENTIAL_ID;
      const clientSecret = runtimeEnv.AMAZON_CREATORS_CREDENTIAL_SECRET;
      const partnerTag = runtimeEnv.AMAZON_PARTNER_TAG || DEFAULT_AFFILIATE_CONFIG.amazonTag;
      if (!clientId || !clientSecret || !runtimeEnv.AMAZON_PARTNER_TAG) {
        const listings = [];
        for (const row of AMAZON_CURATED_STORAGE) {
          const parsed = normalizeCuratedAmazonRow(row, partnerTag);
          if (parsed) listings.push(parsed);
        }
        return { listings, warnings: [], syncedAt: AMAZON_CURATED_SNAPSHOT_AT, isSnapshot: true };
      }

      const region = (runtimeEnv.AMAZON_REGION || 'na').toLowerCase();
      const marketplace = runtimeEnv.AMAZON_MARKETPLACE || 'www.amazon.com';
      const meta = MARKETPLACE_TO_LOCALE[marketplace] || { locale: 'us', currency: 'USD' };

      const token = await getAmazonAccessToken({ clientId, clientSecret, region });
      const seen = new Set();
      const listings = [];
      const warnings = [];

      for (const query of AMAZON_QUERIES) {
        try {
          const res = await fetch('https://creatorsapi.amazon/catalog/v1/searchItems', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
              'x-marketplace': marketplace,
            },
            body: JSON.stringify({
              keywords: query.keywords,
              partnerTag,
              marketplace,
              itemCount: 10,
              resources: [
                'itemInfo.title',
                'itemInfo.byLineInfo',
                'images.primary.medium',
                'offersV2.listings.price',
                'offersV2.listings.condition',
                'offersV2.listings.availability',
              ],
            }),
          });
          if (!res.ok) {
            warnings.push(`${query.keywords}: HTTP ${res.status}`);
            continue;
          }
          const data = await res.json();
          const items = data.searchResult?.items || [];
          for (const item of items) {
            if (seen.has(item.asin)) continue;
            const parsed = normalizeAmazonItem(item, {
              category: query.category,
              locale: meta.locale,
              currency: meta.currency,
              partnerTag,
            });
            if (parsed) {
              seen.add(item.asin);
              listings.push(parsed);
            }
          }
        } catch (err) {
          warnings.push(`${query.keywords}: ${err.message}`);
        }
      }

      return { listings, warnings };
    },
  };
}
