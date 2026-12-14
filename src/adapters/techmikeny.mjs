import { parseStorageListing } from '../parsers/storage.mjs';
import { parseRamListing } from '../parsers/ram.mjs';
import { parseCpuListing } from '../parsers/cpu.mjs';
import { parseGpuListing } from '../parsers/gpu.mjs';

const USER_AGENT = 'diskprices.app/1.0 (+https://diskprices.app; contact: diskprices@cwmoriarty.com)';
const API_BASE = 'https://techmikeny.com/api/agent';

const TECHMIKENY_COLLECTIONS = [
  { handle: 'graphics-cards', category: 'gpu', maxPages: 2 },
  { handle: 'processors', category: 'cpu', maxPages: 2 },
  { handle: 'memory', category: 'ram', maxPages: 2 },
  { handle: 'hard-drives', category: 'storage', maxPages: 2 },
  { handle: 'ssd', category: 'storage', maxPages: 2 },
  { handle: 'nvme', category: 'storage', maxPages: 2 },
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson(url, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export function normalizeTechMikeProduct(product, { category }) {
  if (!product || product.available === false) return null;
  const price = Number(product.price?.amount ?? product.variants?.[0]?.price?.amount);
  if (!Number.isFinite(price) || price <= 0) return null;

  const firstVariant = Array.isArray(product.variants)
    ? product.variants.find((v) => v.available !== false) || product.variants[0]
    : null;
  const warrantyYears = Number(product.warranty?.years);
  const defaultWarranty = Number.isFinite(warrantyYears) && warrantyYears > 0
    ? `${warrantyYears} yr${warrantyYears === 1 ? '' : 's'}`
    : '1 yr';

  const raw = {
    retailer: 'techmikeny',
    retailerName: 'TechMikeNY',
    externalId: String(product.handle || product.id || ''),
    locale: 'us',
    currency: product.price?.currency || 'USD',
    title: product.title || '',
    body: product.description || '',
    productType: product.productType || '',
    sku: firstVariant?.sku || product.handle || '',
    price,
    shipping: 0,
    inStock: product.available !== false,
    url: product.url || `https://techmikeny.com/products/${product.handle}`,
    imageUrl: product.image?.url || '',
    defaultCondition: 'refurbished',
    defaultWarranty,
  };

  if (category === 'ram') return parseRamListing(raw);
  if (category === 'cpu') return parseCpuListing(raw);
  if (category === 'gpu') return parseGpuListing(raw);
  return parseStorageListing(raw);
}

export function createTechMikeAdapter() {
  return {
    slug: 'techmikeny',
    name: 'TechMikeNY',
    kind: 'official_api',
    categories: 'storage,ram,cpu,gpu',
    locale: 'us',
    batch: 2,
    website: 'https://techmikeny.com',
    requiresKeys: '',
    isConfigured() {
      return true;
    },
    async sync() {
      const seen = new Set();
      const listings = [];
      const warnings = [];

      for (const col of TECHMIKENY_COLLECTIONS) {
        let cursor = '';
        for (let page = 1; page <= col.maxPages; page++) {
          if (page > 1) await sleep(120);
          const url = cursor
            ? `${API_BASE}/collections/${col.handle}?after=${encodeURIComponent(cursor)}`
            : `${API_BASE}/collections/${col.handle}`;
          try {
            const data = await fetchJson(url);
            const products = Array.isArray(data.products) ? data.products : [];
            for (const prod of products) {
              const extId = String(prod.handle || prod.id || '');
              if (!extId || seen.has(extId)) continue;
              const parsed = normalizeTechMikeProduct(prod, { category: col.category });
              if (parsed) {
                seen.add(extId);
                listings.push(parsed);
              }
            }
            if (!data.pageInfo?.hasNextPage || !data.pageInfo?.endCursor) break;
            cursor = data.pageInfo.endCursor;
          } catch (err) {
            warnings.push(`${col.handle} p${page}: ${err.message}`);
            break;
          }
        }
      }

      if (listings.length === 0 && warnings.length > 0) {
        throw new Error(warnings.slice(0, 3).join('; '));
      }
      return { listings, warnings };
    },
  };
}
