import { parseStorageListing } from '../parsers/storage.mjs';
import { parseRamListing } from '../parsers/ram.mjs';
import { parseCpuListing } from '../parsers/cpu.mjs';
import { parseGpuListing } from '../parsers/gpu.mjs';

const USER_AGENT = 'diskprices.app/1.0 (+https://diskprices.app; contact: diskprices@cwmoriarty.com)';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#x27;|&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAttr(tag, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const m = tag.match(re);
  return decodeHtmlEntities(m ? (m[1] ?? m[2] ?? '') : '');
}

function resolveHttpsUrl(raw, host) {
  const s = String(raw || '').trim();
  if (!s || s.startsWith('data:')) return '';
  if (s.startsWith('//')) return `https:${s}`;
  if (s.startsWith('/')) return `https://${host}${s}`;
  if (/^https?:\/\//i.test(s)) return s.replace(/^http:\/\//i, 'https://');
  return '';
}

export function parseBigCommerceCards(html, { host }) {
  const results = [];
  const articleRe = /<article\b([^>]*\bclass\s*=\s*["'][^"']*\bcard\b[^"']*["'][^>]*)>([\s\S]*?)<\/article>/gi;
  let m;
  while ((m = articleRe.exec(html)) !== null) {
    const attrs = m[1];
    const inner = m[2];

    const name = extractAttr(attrs, 'data-name');
    const rawPrice = extractAttr(attrs, 'data-product-price').replace(/[^0-9.]/g, '');
    const price = Number(rawPrice);
    if (!name || !Number.isFinite(price) || price <= 0) continue;

    // Skip explicitly out-of-stock cards unless an Add to Cart action is present
    const hasCart = /add to cart|cart\.php\?action=add|buy now/i.test(inner);
    const isOos = /\b(out of stock|sold out|currently unavailable|notify me)\b/i.test(inner);
    if (isOos && !hasCart) continue;

    const entityId = extractAttr(attrs, 'data-entity-id') || extractAttr(attrs, 'data-product-id');
    const sku = extractAttr(attrs, 'data-sku');
    const brand = extractAttr(attrs, 'data-product-brand');

    // Primary product link inside figure or card-title
    const linkMatch = inner.match(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/i);
    const url = resolveHttpsUrl(decodeHtmlEntities(linkMatch?.[1] || ''), host);
    if (!url) continue;

    // Product image URL (prefer data-src if present, else src)
    const imgTagMatch = inner.match(/<img\b[^>]*>/i);
    let imageUrl = '';
    if (imgTagMatch) {
      const dataSrc = extractAttr(imgTagMatch[0], 'data-src');
      const src = extractAttr(imgTagMatch[0], 'src');
      imageUrl = resolveHttpsUrl(dataSrc || src, host);
    }

    results.push({
      externalId: entityId || sku || url,
      title: name,
      sku,
      vendor: brand,
      price,
      url,
      imageUrl,
      inStock: true,
    });
  }
  return results;
}

function hasNextPage(html, nextPageNum) {
  if (/rel\s*=\s*["']next["']/i.test(html)) return true;
  const re = new RegExp(`[?&]page=${nextPageNum}\\b`, 'i');
  return re.test(html);
}

async function fetchHtml(url, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': USER_AGENT,
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export function createBigCommerceAdapter(config) {
  return {
    slug: config.slug,
    name: config.name,
    kind: 'storefront_catalog',
    categories: config.categories.join(','),
    locale: config.locale || 'us',
    batch: config.batch ?? 2,
    website: `https://${config.host}`,
    requiresKeys: '',
    isConfigured() {
      return true;
    },
    async sync() {
      const seenIds = new Set();
      const listings = [];
      const warnings = [];

      for (const col of config.collections) {
        const maxPages = col.maxPages ?? 2;
        for (let page = 1; page <= maxPages; page++) {
          if (page > 1) await sleep(150);
          const basePath = col.path.startsWith('/') ? col.path : `/${col.path}`;
          const url = page === 1
            ? `https://${config.host}${basePath}`
            : `https://${config.host}${basePath}${basePath.includes('?') ? '&' : '?'}page=${page}`;
          try {
            const html = await fetchHtml(url);
            const cards = parseBigCommerceCards(html, { host: config.host });
            for (const card of cards) {
              if (seenIds.has(card.externalId)) continue;
              const raw = {
                retailer: config.slug,
                retailerName: config.name,
                externalId: card.externalId,
                locale: config.locale || 'us',
                currency: config.currency || 'USD',
                title: card.title,
                vendor: card.vendor || config.defaultVendor || '',
                sku: card.sku || '',
                price: card.price,
                shipping: 0,
                inStock: card.inStock,
                url: card.url,
                imageUrl: card.imageUrl,
                defaultCondition: col.defaultCondition || config.defaultCondition || 'refurbished',
                defaultWarranty: col.defaultWarranty || config.defaultWarranty || '',
              };
              const parsed = col.category === 'ram'
                ? parseRamListing(raw)
                : col.category === 'cpu'
                  ? parseCpuListing(raw)
                  : col.category === 'gpu'
                    ? parseGpuListing(raw)
                    : parseStorageListing(raw);
              if (parsed) {
                seenIds.add(card.externalId);
                listings.push(parsed);
              }
            }
            if (cards.length === 0 || !hasNextPage(html, page + 1)) break;
          } catch (err) {
            warnings.push(`${col.path} p${page}: ${err.message}`);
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

export const BIGCOMMERCE_RETAILERS = [
  {
    slug: 'pcserverandparts',
    name: 'PC Server & Parts',
    host: 'pcserverandparts.com',
    batch: 2,
    defaultCondition: 'refurbished',
    defaultWarranty: '1 yr',
    categories: ['storage', 'ram', 'cpu', 'gpu'],
    collections: [
      { path: '/refurbished-graphics-cards/', category: 'gpu', maxPages: 2 },
      { path: '/refurbished-cpu/', category: 'cpu', maxPages: 2 },
      { path: '/components/ram-memory/ddr4/', category: 'ram', maxPages: 2 },
      { path: '/components/ram-memory/ddr5/', category: 'ram', maxPages: 1 },
      { path: '/refurbished-hard-drives/hard-drives/', category: 'storage', maxPages: 2 },
      { path: '/components/storage/nvme-drives/', category: 'storage', maxPages: 1 },
      { path: '/refurbished-hard-drives/solid-state-drives/', category: 'storage', maxPages: 2 },
    ],
  },
  {
    slug: 'unixsurplus',
    name: 'Unix Surplus',
    host: 'unixsurplus.com',
    batch: 2,
    defaultCondition: 'used',
    defaultWarranty: '90 days',
    categories: ['storage', 'ram', 'cpu', 'gpu'],
    collections: [
      { path: '/gpus/', category: 'gpu', maxPages: 2 },
      { path: '/cpus/', category: 'cpu', maxPages: 2 },
      { path: '/memory/', category: 'ram', maxPages: 1 },
      { path: '/hard-drives/', category: 'storage', maxPages: 2 },
      { path: '/ssd/', category: 'storage', maxPages: 1 },
    ],
  },
];
