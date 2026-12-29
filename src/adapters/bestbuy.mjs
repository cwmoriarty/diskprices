import { parseStorageListing } from '../parsers/storage.mjs';
import { parseRamListing } from '../parsers/ram.mjs';
import { parseCpuListing } from '../parsers/cpu.mjs';
import { parseGpuListing } from '../parsers/gpu.mjs';
import { buildBestBuyAffiliateUrl, extractPublicAffiliateConfig } from '../../public/affiliate.mjs';

const BESTBUY_QUERIES = [
  { category: 'storage', filter: 'categoryPath.id=abcat0504001&onlineAvailability=true' }, // Hard Drives & Storage
  { category: 'storage', filter: 'search=NVMe+SSD&onlineAvailability=true' },
  { category: 'storage', filter: 'search=external+SSD&onlineAvailability=true' },
  { category: 'ram', filter: 'categoryPath.id=abcat0506000&onlineAvailability=true' }, // Computer Memory (RAM)
  { category: 'cpu', filter: 'categoryPath.id=abcat0507010&onlineAvailability=true' }, // CPUs / Processors
  { category: 'gpu', filter: 'categoryPath.id=abcat0507002&onlineAvailability=true' }, // Graphics Cards
];

export function normalizeBestBuyItem(item, { category, affiliateConfig } = {}) {
  if (!item || !item.sku || !item.name || !(item.affiliateUrl || item.url)) return null;
  const price = Number(item.salePrice ?? item.regularPrice);
  if (!Number.isFinite(price) || price <= 0) return null;

  const baseUrl = item.affiliateUrl || item.url;
  const decorated = buildBestBuyAffiliateUrl(baseUrl, affiliateConfig, {
    subId: `dp-listing-${category}`,
    sku: String(item.sku),
  });

  const raw = {
    retailer: 'bestbuy',
    retailerName: 'Best Buy',
    externalId: String(item.sku),
    locale: 'us',
    currency: 'USD',
    title: item.name,
    vendor: item.manufacturer || '',
    sku: item.modelNumber || String(item.sku),
    price,
    shipping: Number(item.shippingCost || 0),
    condition: item.condition || 'new',
    defaultCondition: 'new',
    inStock: item.onlineAvailability !== false,
    url: decorated.url,
    imageUrl: item.image || item.mediumImage || item.thumbnailImage || '',
  };

  return category === 'ram'
    ? parseRamListing(raw)
    : category === 'cpu'
      ? parseCpuListing(raw)
      : category === 'gpu'
        ? parseGpuListing(raw)
        : parseStorageListing(raw);
}

export function createBestBuyAdapter(runtimeEnv = typeof process !== 'undefined' ? process.env : {}) {
  return {
    slug: 'bestbuy',
    name: 'Best Buy',
    kind: 'official_api',
    categories: 'storage,ram,cpu,gpu',
    locale: 'us',
    batch: 2,
    website: 'https://www.bestbuy.com',
    requiresKeys: 'BESTBUY_API_KEY',
    isConfigured() {
      return Boolean(runtimeEnv.BESTBUY_API_KEY);
    },
    async sync() {
      const apiKey = runtimeEnv.BESTBUY_API_KEY;
      if (!apiKey) return { listings: [], skipped: true };

      const affiliateConfig = extractPublicAffiliateConfig(runtimeEnv);
      const seen = new Set();
      const listings = [];
      const warnings = [];
      const show = 'sku,name,salePrice,regularPrice,onlineAvailability,url,affiliateUrl,image,manufacturer,modelNumber,condition,shippingCost';

      for (const query of BESTBUY_QUERIES) {
        for (let page = 1; page <= 2; page++) {
          const url = `https://api.bestbuy.com/v1/products(${query.filter})?apiKey=${encodeURIComponent(apiKey)}&show=${show}&pageSize=100&page=${page}&format=json`;
          try {
            const res = await fetch(url);
            if (!res.ok) {
              warnings.push(`${query.category} p${page}: HTTP ${res.status}`);
              break;
            }
            const data = await res.json();
            const products = data.products || [];
            for (const item of products) {
              if (seen.has(item.sku)) continue;
              const parsed = normalizeBestBuyItem(item, { category: query.category, affiliateConfig });
              if (parsed) {
                seen.add(item.sku);
                listings.push(parsed);
              }
            }
            if (page >= (data.totalPages || 1)) break;
          } catch (err) {
            warnings.push(`${query.category} p${page}: ${err.message}`);
            break;
          }
        }
      }

      return { listings, warnings };
    },
  };
}
