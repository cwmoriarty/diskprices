import { parseStorageListing } from '../parsers/storage.mjs';
import { parseRamListing } from '../parsers/ram.mjs';
import { parseCpuListing } from '../parsers/cpu.mjs';
import { parseGpuListing } from '../parsers/gpu.mjs';
import { buildEbayAffiliateUrl } from '../../public/affiliate.mjs';

const MARKETPLACE_TO_LOCALE = {
  EBAY_US: { locale: 'us', currency: 'USD' },
  EBAY_GB: { locale: 'uk', currency: 'GBP' },
  EBAY_DE: { locale: 'de', currency: 'EUR' },
  EBAY_CA: { locale: 'ca', currency: 'CAD' },
  EBAY_AU: { locale: 'au', currency: 'AUD' },
  EBAY_FR: { locale: 'fr', currency: 'EUR' },
  EBAY_IT: { locale: 'it', currency: 'EUR' },
  EBAY_ES: { locale: 'es', currency: 'EUR' },
};

// Official eBay US leaf categories for drives, storage media, RAM, CPUs, and GPUs
const EBAY_QUERIES = [
  { category: 'storage', categoryId: '56083', q: 'hard drive TB', limit: 100 },
  { category: 'storage', categoryId: '56083', q: 'enterprise NAS SAS SATA HDD', limit: 100 },
  { category: 'storage', categoryId: '56083', q: 'Exos Ultrastar 14TB 16TB 18TB 20TB hard drive', limit: 100 },
  { category: 'storage', categoryId: '56083', q: '10K 15K SAS 2.5 server hard drive', limit: 80 },
  { category: 'storage', categoryId: '175669', q: 'NVMe SSD TB', limit: 100 },
  { category: 'storage', categoryId: '175669', q: 'SATA U.2 enterprise SSD', limit: 100 },
  { category: 'storage', categoryId: '131553', q: 'external hard drive SSD TB', limit: 100 },
  { category: 'storage', categoryId: '18871', q: 'microSD SDXC CFexpress', limit: 60 },
  { category: 'ram', categoryId: '170083', q: 'DDR5 RAM', limit: 100 },
  { category: 'ram', categoryId: '170083', q: 'DDR4 RAM', limit: 100 },
  { category: 'ram', categoryId: '170083', q: 'ECC RDIMM LRDIMM server memory', limit: 100 },
  { category: 'cpu', categoryId: '164', q: 'AMD Ryzen processor', limit: 100 },
  { category: 'cpu', categoryId: '164', q: 'Intel Core processor', limit: 100 },
  { category: 'cpu', categoryId: '164', q: 'AMD EPYC Intel Xeon processor', limit: 100 },
  { category: 'gpu', categoryId: '27386', q: 'NVIDIA RTX graphics card GPU', limit: 100 },
  { category: 'gpu', categoryId: '27386', q: 'Tesla P40 T4 V100 A100 L4 NVIDIA GPU', limit: 100 },
  { category: 'gpu', categoryId: '27386', q: 'RTX A4000 A5000 A6000 Quadro RTX GPU', limit: 100 },
  { category: 'gpu', categoryId: '27386', q: 'AMD Radeon RX Intel Arc Instinct MI50 MI100 GPU', limit: 100 },
];

const FOR_PARTS_RE = /\b(for\s+parts|not\s+working|parts\s+only|broken|defective|dead\s+(?:card|gpu|drive)|no\s+post|no\s+display|no\s+video|no\s+output|untested|as[\s-]is|salvage|crashing|artifact(?:ing|s)?|bad\s+fan|bent\s+pins?|broken\s+pins?|missing\s+pins?|faulty|damaged|needs\s+repair|for\s+repair|blue\s*screen|bsod|code\s*43|does\s+not\s+work|doesn['’]t\s+work|won['’]t\s+(?:boot|post|display|turn\s+on)|read\s+desc(?:ription)?.*broken|box\s+only|empty\s+box)\b/i;

function extractShippingCost(item) {
  const opts = Array.isArray(item.shippingOptions) ? item.shippingOptions : [];
  if (opts.length === 0) return 0;
  const cheapest = opts
    .map((o) => Number(o?.shippingCost?.value ?? 0))
    .filter((v) => Number.isFinite(v) && v >= 0)
    .sort((a, b) => a - b)[0];
  return cheapest ?? 0;
}

function mapBuyingOption(options) {
  const list = Array.isArray(options) ? options : [];
  if (list.includes('FIXED_PRICE') && list.includes('BEST_OFFER')) return 'best_offer';
  if (list.includes('FIXED_PRICE')) return 'buy_now';
  if (list.includes('AUCTION')) return 'auction';
  return 'buy_now';
}

export function normalizeEbayItem(item, { category, locale = 'us', currency = 'USD', campaignId = '' }) {
  if (!item || !item.itemId || !item.title) return null;
  // Filter out "for parts / not working" and empty-box junk listings
  const condStr = String(item.condition || '').toLowerCase();
  if (
    String(item.conditionId || '') === '7000' ||
    condStr.includes('for parts') ||
    condStr.includes('not working') ||
    FOR_PARTS_RE.test(item.title)
  ) {
    return null;
  }
  const priceObj = item.price || item.currentBidPrice;
  const price = Number(priceObj?.value);
  if (!Number.isFinite(price) || price <= 0) return null;

  const shipping = extractShippingCost(item);
  const baseUrl = item.itemAffiliateWebUrl || item.itemWebUrl;
  if (!baseUrl) return null;
  const url = item.itemAffiliateWebUrl
    ? item.itemAffiliateWebUrl
    : buildEbayAffiliateUrl(baseUrl, { ebayCampaignId: campaignId }, { customId: `dp-listing-${category}` }).url;

  const raw = {
    retailer: 'ebay',
    retailerName: 'eBay',
    externalId: item.itemId,
    locale,
    currency: priceObj?.currency || currency,
    title: item.title,
    price,
    shipping,
    condition: item.condition || '',
    defaultCondition: 'used',
    inStock: true,
    buyingOption: mapBuyingOption(item.buyingOptions),
    seller: item.seller?.username || '',
    sellerRating: item.seller?.feedbackPercentage != null ? Number(item.seller.feedbackPercentage) : null,
    url,
    imageUrl: item.image?.imageUrl || item.thumbnailImages?.[0]?.imageUrl || '',
  };

  return category === 'ram'
    ? parseRamListing(raw)
    : category === 'cpu'
      ? parseCpuListing(raw)
      : category === 'gpu'
        ? parseGpuListing(raw)
        : parseStorageListing(raw);
}

async function getEbayAccessToken({ clientId, clientSecret, env }) {
  const host = env === 'sandbox' ? 'api.sandbox.ebay.com' : 'api.ebay.com';
  const basic = btoa(`${clientId}:${clientSecret}`);
  const res = await fetch(`https://${host}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      scope: 'https://api.ebay.com/oauth/api_scope',
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`eBay OAuth failed (HTTP ${res.status}): ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  if (!data.access_token) throw new Error('eBay OAuth response missing access_token');
  return data.access_token;
}

export function createEbayAdapter(runtimeEnv = typeof process !== 'undefined' ? process.env : {}) {
  return {
    slug: 'ebay',
    name: 'eBay',
    kind: 'official_api',
    categories: 'storage,ram,cpu,gpu',
    locale: 'us',
    batch: 2,
    website: 'https://www.ebay.com',
    requiresKeys: 'EBAY_CLIENT_ID,EBAY_CLIENT_SECRET',
    isConfigured() {
      return Boolean(runtimeEnv.EBAY_CLIENT_ID && runtimeEnv.EBAY_CLIENT_SECRET);
    },
    async sync() {
      const clientId = runtimeEnv.EBAY_CLIENT_ID;
      const clientSecret = runtimeEnv.EBAY_CLIENT_SECRET;
      if (!clientId || !clientSecret) {
        return { listings: [], skipped: true };
      }

      const env = (runtimeEnv.EBAY_ENV || 'production').toLowerCase();
      const apiHost = env === 'sandbox' ? 'api.sandbox.ebay.com' : 'api.ebay.com';
      const marketplaces = (runtimeEnv.EBAY_MARKETPLACE_ID || 'EBAY_US')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const campaignId = runtimeEnv.EBAY_CAMPAIGN_ID || '';

      const token = await getEbayAccessToken({ clientId, clientSecret, env });
      const seen = new Set();
      const listings = [];
      const warnings = [];

      for (const marketplaceId of marketplaces) {
        const meta = MARKETPLACE_TO_LOCALE[marketplaceId] || { locale: 'us', currency: 'USD' };
        for (const query of EBAY_QUERIES) {
          const params = new URLSearchParams({
            q: query.q,
            category_ids: query.categoryId,
            limit: String(query.limit),
            filter: 'buyingOptions:{FIXED_PRICE|AUCTION|BEST_OFFER}',
          });
          const headers = {
            Authorization: `Bearer ${token}`,
            'X-EBAY-C-MARKETPLACE-ID': marketplaceId,
            Accept: 'application/json',
          };
          if (campaignId) {
            headers['X-EBAY-C-ENDUSERCTX'] = `affiliateCampaignId=${campaignId}`;
          }

          try {
            const res = await fetch(`https://${apiHost}/buy/browse/v1/item_summary/search?${params}`, { headers });
            if (!res.ok) {
              warnings.push(`${marketplaceId}/${query.categoryId}: HTTP ${res.status}`);
              continue;
            }
            const data = await res.json();
            for (const item of data.itemSummaries || []) {
              const key = `${marketplaceId}:${item.itemId}`;
              if (seen.has(key)) continue;
              const parsed = normalizeEbayItem(item, {
                category: query.category,
                locale: meta.locale,
                currency: meta.currency,
                campaignId,
              });
              if (parsed) {
                seen.add(key);
                listings.push(parsed);
              }
            }
          } catch (err) {
            warnings.push(`${marketplaceId}/${query.q}: ${err.message}`);
          }
        }
      }

      return { listings, warnings };
    },
  };
}
