import { parseStorageListing } from '../parsers/storage.mjs';
import { parseRamListing } from '../parsers/ram.mjs';
import { parseCpuListing } from '../parsers/cpu.mjs';
import { parseGpuListing } from '../parsers/gpu.mjs';
import { buildNeweggAffiliateUrl, extractPublicAffiliateConfig } from '../../public/affiliate.mjs';

const DEFAULT_NEWEGG_MID = '44583';

// 8 focused queries + 1 token fetch = 9 subrequests per Worker sync
const NEWEGG_QUERIES = [
  { category: 'storage', keyword: 'internal hard drive NAS CMR' },
  { category: 'storage', keyword: 'M.2 NVMe SSD PCIe' },
  { category: 'ram', keyword: 'DDR5 desktop memory RAM' },
  { category: 'ram', keyword: 'DDR4 memory RAM' },
  { category: 'cpu', keyword: 'AMD Ryzen processor' },
  { category: 'cpu', keyword: 'Intel Core processor' },
  { category: 'gpu', keyword: 'NVIDIA GeForce RTX graphics card' },
  { category: 'gpu', keyword: 'AMD Radeon RX graphics card' },
];

export function decodeXmlEntities(raw) {
  if (!raw) return '';
  const unwrapped = String(raw).replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1');
  return unwrapped
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s+[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]) : '';
}

function extractPriceTag(block, tagName) {
  const re = new RegExp(`<${tagName}([^>]*)>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  if (!m) return { amount: NaN, currency: '' };
  const curMatch = m[1].match(/\bcurrency\s*=\s*["']([A-Z]{3})["']/i);
  const amount = Number(decodeXmlEntities(m[2]).replace(/[^0-9.]/g, ''));
  return {
    amount: Number.isFinite(amount) ? amount : NaN,
    currency: curMatch ? curMatch[1].toUpperCase() : '',
  };
}

export function parseRakutenXml(xmlText) {
  if (typeof xmlText !== 'string' || !xmlText) return [];
  const items = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRe.exec(xmlText)) !== null) {
    const block = match[1];
    const priceInfo = extractPriceTag(block, 'price');
    const saleInfo = extractPriceTag(block, 'saleprice');
    const catBlock = block.match(/<category\b[^>]*>([\s\S]*?)<\/category>/i)?.[1] || '';
    const descBlock = block.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i)?.[1] || '';

    items.push({
      mid: extractTag(block, 'mid'),
      merchantname: extractTag(block, 'merchantname'),
      linkid: extractTag(block, 'linkid'),
      sku: extractTag(block, 'sku'),
      productname: extractTag(block, 'productname'),
      upccode: extractTag(block, 'upccode'),
      linkurl: extractTag(block, 'linkurl'),
      imageurl: extractTag(block, 'imageurl'),
      price: priceInfo.amount,
      saleprice: saleInfo.amount,
      currency: saleInfo.currency || priceInfo.currency || 'USD',
      categoryPrimary: extractTag(catBlock, 'primary'),
      categorySecondary: extractTag(catBlock, 'secondary'),
      descriptionShort: extractTag(descBlock, 'short'),
    });
  }
  return items;
}

export function normalizeRakutenItem(
  item,
  {
    category,
    retailerSlug = 'newegg',
    retailerName = 'Newegg',
    locale = 'us',
    affiliateConfig,
  } = {}
) {
  if (!item || !item.productname || !item.linkurl) return null;

  const regularPrice = Number(item.price);
  const salePrice = Number(item.saleprice);
  // Rakuten feeds emit saleprice="0.00" when an item is not on sale
  const effectivePrice =
    Number.isFinite(salePrice) && salePrice > 0 && (!Number.isFinite(regularPrice) || regularPrice <= 0 || salePrice <= regularPrice)
      ? salePrice
      : regularPrice;

  if (!Number.isFinite(effectivePrice) || effectivePrice <= 0) return null;

  const decorated = buildNeweggAffiliateUrl(item.linkurl, affiliateConfig, {
    subId: `dp-listing-${category}`,
  });

  const externalId = String(item.sku || item.linkid || item.upccode || '').trim();
  if (!externalId) return null;

  const raw = {
    retailer: retailerSlug,
    retailerName,
    externalId,
    locale,
    currency: item.currency || 'USD',
    title: item.productname,
    description: item.descriptionShort || '',
    productType: [item.categoryPrimary, item.categorySecondary].filter(Boolean).join(' '),
    sku: item.sku || item.upccode || externalId,
    price: effectivePrice,
    shipping: 0,
    condition: '',
    defaultCondition: 'new',
    inStock: true,
    url: decorated.url,
    imageUrl: item.imageurl || '',
  };

  return category === 'ram'
    ? parseRamListing(raw)
    : category === 'cpu'
      ? parseCpuListing(raw)
      : category === 'gpu'
        ? parseGpuListing(raw)
        : parseStorageListing(raw);
}

async function getRakutenAccessToken({ clientId, clientSecret, scope }) {
  const basic = btoa(`${clientId}:${clientSecret}`);
  const body = new URLSearchParams({ grant_type: 'client_credentials' });
  if (scope) body.set('scope', scope);

  const res = await fetch('https://api.linksynergy.com/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Rakuten OAuth failed (HTTP ${res.status}): ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  if (!data.access_token) throw new Error('Rakuten OAuth response missing access_token');
  return data.access_token;
}

export function createNeweggAdapter(runtimeEnv = typeof process !== 'undefined' ? process.env : {}) {
  return {
    slug: 'newegg',
    name: 'Newegg',
    kind: 'official_api',
    categories: 'storage,ram,cpu,gpu',
    locale: 'us',
    batch: 3,
    website: 'https://www.newegg.com',
    requiresKeys: 'RAKUTEN_CLIENT_ID,RAKUTEN_CLIENT_SECRET',
    isConfigured() {
      return Boolean(
        runtimeEnv.RAKUTEN_ACCESS_TOKEN ||
        (runtimeEnv.RAKUTEN_CLIENT_ID && runtimeEnv.RAKUTEN_CLIENT_SECRET)
      );
    },
    async sync() {
      const directToken = runtimeEnv.RAKUTEN_ACCESS_TOKEN;
      const clientId = runtimeEnv.RAKUTEN_CLIENT_ID;
      const clientSecret = runtimeEnv.RAKUTEN_CLIENT_SECRET;
      if (!directToken && (!clientId || !clientSecret)) {
        return { listings: [], skipped: true };
      }

      const mid = String(runtimeEnv.RAKUTEN_NEWEGG_MID || DEFAULT_NEWEGG_MID).trim();
      const scope = String(runtimeEnv.RAKUTEN_SCOPE || runtimeEnv.RAKUTEN_SITE_ID || '').trim();
      const token = directToken || await getRakutenAccessToken({ clientId, clientSecret, scope });
      const affiliateConfig = extractPublicAffiliateConfig(runtimeEnv);

      const seen = new Set();
      const listings = [];
      const warnings = [];

      for (const query of NEWEGG_QUERIES) {
        const params = new URLSearchParams({
          keyword: query.keyword,
          mid,
          max: '100',
          pageno: '1',
        });
        try {
          const res = await fetch(`https://api.linksynergy.com/productsearch/1.0?${params}`, {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'application/xml, text/xml',
            },
          });
          if (!res.ok) {
            warnings.push(`${query.category}/${query.keyword}: HTTP ${res.status}`);
            continue;
          }
          const xml = await res.text();
          const items = parseRakutenXml(xml);
          for (const item of items) {
            const key = `${query.category}:${item.sku || item.linkid || item.productname}`;
            if (seen.has(key)) continue;
            const parsed = normalizeRakutenItem(item, {
              category: query.category,
              retailerSlug: 'newegg',
              retailerName: 'Newegg',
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
