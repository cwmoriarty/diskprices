import { parseStorageListing } from '../parsers/storage.mjs';
import { parseRamListing } from '../parsers/ram.mjs';
import { parseCpuListing } from '../parsers/cpu.mjs';
import { parseGpuListing } from '../parsers/gpu.mjs';
import {
  buildAdoramaAffiliateUrl,
  buildWalmartAffiliateUrl,
  decorateOutboundListingUrl,
  extractPublicAffiliateConfig,
} from '../../public/affiliate.mjs';

const STANDARD_QUERIES = [
  { category: 'storage', keyword: 'NVMe SSD' },
  { category: 'storage', keyword: 'hard drive' },
  { category: 'ram', keyword: 'DDR5 RAM' },
  { category: 'cpu', keyword: 'Ryzen processor' },
  { category: 'cpu', keyword: 'Intel Core processor' },
  { category: 'gpu', keyword: 'GeForce RTX' },
];

export const IMPACT_RETAILERS = [
  {
    slug: 'walmart',
    name: 'Walmart',
    website: 'https://www.walmart.com',
    catalogEnvKey: 'WALMART_IMPACT_CATALOG_ID',
    campaignMatch: /\bwalmart\b/i,
    categories: 'storage,ram,cpu,gpu',
    queries: STANDARD_QUERIES,
  },
  {
    slug: 'adorama',
    name: 'Adorama',
    website: 'https://www.adorama.com',
    catalogEnvKey: 'ADORAMA_IMPACT_CATALOG_ID',
    campaignMatch: /\badorama\b/i,
    categories: 'storage,ram,cpu,gpu',
    queries: STANDARD_QUERIES,
  },
  {
    slug: 'monoprice',
    name: 'Monoprice',
    website: 'https://www.monoprice.com',
    catalogEnvKey: 'MONOPRICE_IMPACT_CATALOG_ID',
    campaignMatch: /\bmonoprice\b/i,
    categories: 'storage,ram',
    queries: [
      { category: 'storage', keyword: 'SSD' },
      { category: 'storage', keyword: 'hard drive' },
      { category: 'ram', keyword: 'DDR5' },
      { category: 'ram', keyword: 'DDR4' },
    ],
  },
];

function isImpactInStock(stockVal) {
  if (stockVal == null || stockVal === '') return true;
  const s = String(stockVal).trim().toLowerCase();
  if (s === 'outofstock' || s === 'out of stock' || s === 'unavailable' || s === 'discontinued') {
    return false;
  }
  return true;
}

export function normalizeImpactItem(
  item,
  {
    category,
    retailerSlug,
    retailerName,
    locale = 'us',
    affiliateConfig,
  } = {}
) {
  if (!item) return null;
  const title = String(item.Name || item.Title || '').trim();
  const rawUrl = String(item.Url || item.ProductUrl || '').trim();
  if (!title || !rawUrl) return null;
  if (!isImpactInStock(item.StockAvailability)) return null;

  const current = Number(item.CurrentPrice);
  const original = Number(item.OriginalPrice);
  const price = Number.isFinite(current) && current > 0 ? current : original;
  if (!Number.isFinite(price) || price <= 0) return null;

  const externalId = String(item.CatalogItemId || item.Id || item.Gtin || '').trim();
  if (!externalId) return null;

  const subId = `dp-listing-${category}`;
  const sku = String(item.CatalogItemId || item.ManufacturerPartNumber || item.Gtin || externalId);

  let url = rawUrl;
  if (retailerSlug === 'walmart') {
    url = buildWalmartAffiliateUrl(rawUrl, affiliateConfig, { subId, sku }).url;
  } else if (retailerSlug === 'adorama') {
    url = buildAdoramaAffiliateUrl(rawUrl, affiliateConfig, { subId, sku }).url;
  } else {
    url = decorateOutboundListingUrl({ retailer: retailerSlug, category, sku, url: rawUrl }, affiliateConfig, { placement: 'listing' }).url;
  }

  const raw = {
    retailer: retailerSlug,
    retailerName,
    externalId,
    locale,
    currency: String(item.Currency || 'USD').toUpperCase(),
    title,
    description: String(item.Description || ''),
    productType: String(item.Category || item.SubCategory || ''),
    vendor: String(item.Manufacturer || ''),
    sku,
    price,
    shipping: Number(item.ShippingRate || 0) || 0,
    condition: String(item.Condition || ''),
    defaultCondition: 'new',
    inStock: true,
    url,
    imageUrl: String(item.ImageUrl || ''),
  };

  return category === 'ram'
    ? parseRamListing(raw)
    : category === 'cpu'
      ? parseCpuListing(raw)
      : category === 'gpu'
        ? parseGpuListing(raw)
        : parseStorageListing(raw);
}

async function discoverCatalogId({ accountSid, authToken, campaignMatch }) {
  const basic = btoa(`${accountSid}:${authToken}`);
  const res = await fetch(
    `https://api.impact.com/Mediapartners/${encodeURIComponent(accountSid)}/Catalogs`,
    {
      headers: {
        Authorization: `Basic ${basic}`,
        Accept: 'application/json',
      },
    }
  );
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Impact Catalogs list failed (HTTP ${res.status}): ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  const catalogs = Array.isArray(data.Catalogs) ? data.Catalogs : [];
  const matched = catalogs.find((c) => {
    const hay = `${c.CampaignName || ''} ${c.AdvertiserName || ''} ${c.Name || ''}`;
    return campaignMatch.test(hay);
  });
  return matched ? String(matched.Id) : '';
}

export function createImpactRetailerAdapter(
  cfg,
  runtimeEnv = typeof process !== 'undefined' ? process.env : {}
) {
  return {
    slug: cfg.slug,
    name: cfg.name,
    kind: 'official_api',
    categories: cfg.categories,
    locale: 'us',
    batch: 3,
    website: cfg.website,
    requiresKeys: `IMPACT_ACCOUNT_SID,IMPACT_AUTH_TOKEN,${cfg.catalogEnvKey}`,
    isConfigured() {
      return Boolean(runtimeEnv.IMPACT_ACCOUNT_SID && runtimeEnv.IMPACT_AUTH_TOKEN);
    },
    async sync() {
      const accountSid = runtimeEnv.IMPACT_ACCOUNT_SID;
      const authToken = runtimeEnv.IMPACT_AUTH_TOKEN;
      if (!accountSid || !authToken) {
        return { listings: [], skipped: true };
      }

      let catalogId = String(runtimeEnv[cfg.catalogEnvKey] || '').trim();
      if (!catalogId) {
        catalogId = await discoverCatalogId({
          accountSid,
          authToken,
          campaignMatch: cfg.campaignMatch,
        });
      }
      if (!catalogId) {
        // Publisher account has not joined this brand's catalog yet
        return { listings: [], skipped: true };
      }

      const basic = btoa(`${accountSid}:${authToken}`);
      const affiliateConfig = extractPublicAffiliateConfig(runtimeEnv);
      const seen = new Set();
      const listings = [];
      const warnings = [];

      for (const query of cfg.queries) {
        const params = new URLSearchParams({
          Query: "StockAvailability='InStock'",
          Keyword: query.keyword,
          PageSize: '100',
          Page: '1',
        });
        const endpoint = `https://api.impact.com/Mediapartners/${encodeURIComponent(accountSid)}/Catalogs/${encodeURIComponent(catalogId)}/Items?${params}`;
        try {
          const res = await fetch(endpoint, {
            headers: {
              Authorization: `Basic ${basic}`,
              Accept: 'application/json',
            },
          });
          if (!res.ok) {
            warnings.push(`${query.category}/${query.keyword}: HTTP ${res.status}`);
            continue;
          }
          const data = await res.json();
          const items = Array.isArray(data.Items) ? data.Items : [];
          for (const item of items) {
            const key = `${query.category}:${item.CatalogItemId || item.Id || item.Name}`;
            if (seen.has(key)) continue;
            const parsed = normalizeImpactItem(item, {
              category: query.category,
              retailerSlug: cfg.slug,
              retailerName: cfg.name,
              affiliateConfig,
            });
            if (parsed) {
              seen.add(key);
              listings.push(parsed);
            }
          }
        } catch (err) {
          warnings.push(`${query.category}/${query.keyword}: ${err.message}`);
        }
      }

      return { listings, warnings };
    },
  };
}

export function createImpactAdapters(runtimeEnv = typeof process !== 'undefined' ? process.env : {}) {
  return IMPACT_RETAILERS.map((cfg) => createImpactRetailerAdapter(cfg, runtimeEnv));
}
