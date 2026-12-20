import { parseStorageListing } from '../parsers/storage.mjs';
import { parseRamListing } from '../parsers/ram.mjs';
import { parseCpuListing } from '../parsers/cpu.mjs';
import { parseGpuListing } from '../parsers/gpu.mjs';

const USER_AGENT = 'diskprices.app/1.0 (+https://diskprices.app; contact: diskprices@cwmoriarty.com)';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson(url, timeoutMs = 15000, maxRetries = 2) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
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
      if ((res.status === 429 || res.status === 503) && attempt < maxRetries) {
        const retryAfter = Number(res.headers.get('Retry-After'));
        const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(3500, retryAfter * 1000)
          : 750 * (attempt + 1);
        await sleep(waitMs);
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }
}

async function fetchCollectionProducts(host, handle, maxPages = 4) {
  const products = [];
  for (let page = 1; page <= maxPages; page++) {
    if (page > 1) await sleep(150);
    const url = `https://${host}/collections/${handle}/products.json?limit=250&page=${page}`;
    const data = await fetchJson(url);
    const batch = Array.isArray(data.products) ? data.products : [];
    products.push(...batch);
    if (batch.length < 250) break;
  }
  return products;
}

export function createShopifyAdapter(config) {
  return {
    slug: config.slug,
    name: config.name,
    kind: 'storefront_json',
    categories: config.categories.join(','),
    locale: config.locale || 'us',
    batch: config.batch ?? 0,
    website: `https://${config.host}`,
    requiresKeys: '',
    isConfigured() {
      return true;
    },
    async sync() {
      const seenIds = new Set();
      const seenSpecs = new Set();
      const listings = [];
      const errors = [];

      for (let ci = 0; ci < config.collections.length; ci++) {
        const col = config.collections[ci];
        if (ci > 0) await sleep(300);
        let products = [];
        try {
          products = await fetchCollectionProducts(config.host, col.handle, col.maxPages ?? 3);
        } catch (err) {
          errors.push(`${col.handle}: ${err.message}`);
          continue;
        }

        for (const product of products) {
          const variants = Array.isArray(product.variants) ? product.variants : [];
          for (const variant of variants) {
            if (variant.available === false) continue;
            const extId = `${product.id}-${variant.id}`;
            if (seenIds.has(extId)) continue;

            const variantTitle = variant.title && variant.title !== 'Default Title' ? variant.title : '';
            const fullTitle = variantTitle && !String(product.title || '').toLowerCase().includes(variantTitle.toLowerCase())
              ? `${product.title} — ${variantTitle}`
              : product.title;

            const raw = {
              retailer: config.slug,
              retailerName: config.name,
              externalId: extId,
              locale: config.locale || 'us',
              currency: config.currency || 'USD',
              title: fullTitle,
              variantTitle,
              productType: product.product_type || '',
              tags: product.tags || [],
              body: product.body_html || '',
              vendor: product.vendor || config.defaultVendor || '',
              sku: variant.sku || '',
              price: Number(variant.price),
              shipping: 0,
              inStock: variant.available !== false,
              url: `https://${config.host}/products/${product.handle}${variant.id ? `?variant=${variant.id}` : ''}`,
              imageUrl: variant.featured_image?.src || product.images?.[0]?.src || '',
              defaultCondition: col.defaultCondition || config.defaultCondition || 'new',
              defaultWarranty: col.defaultWarranty || config.defaultWarranty || '',
              diskTypeHint: col.diskTypeHint || '',
            };

            const parsed = col.category === 'ram'
              ? parseRamListing(raw)
              : col.category === 'cpu'
                ? parseCpuListing(raw)
                : col.category === 'gpu'
                  ? parseGpuListing(raw)
                  : parseStorageListing(raw);

            if (parsed) {
              if (config.dedupeBySpec) {
                const specKey = parsed.category === 'ram'
                  ? `${parsed.ram_type}|${parsed.ram_form_factor}|${parsed.capacity_gb}|${parsed.modules}|${parsed.speed_mts}|${parsed.total_price}`
                  : parsed.category === 'cpu'
                    ? `${parsed.cpu_model}|${parsed.cpu_socket}|${parsed.condition}|${parsed.total_price}`
                    : parsed.category === 'gpu'
                      ? `${parsed.gpu_model}|${parsed.vram_gb}|${parsed.condition}|${parsed.total_price}`
                      : `${parsed.disk_type}|${parsed.capacity_gb}|${parsed.interface}|${parsed.condition}|${parsed.total_price}`;
                if (seenSpecs.has(specKey)) continue;
                seenSpecs.add(specKey);
              }
              seenIds.add(extId);
              listings.push(parsed);
            }
          }
        }
      }

      if (listings.length === 0 && errors.length > 0) {
        throw new Error(errors.slice(0, 3).join('; '));
      }

      return { listings, warnings: errors };
    },
  };
}

export const SHOPIFY_RETAILERS = [
  {
    slug: 'serverpartdeals',
    name: 'ServerPartDeals',
    host: 'serverpartdeals.com',
    batch: 0,
    categories: ['storage', 'ram', 'cpu', 'gpu'],
    collections: [
      { handle: 'all-hard-drives', category: 'storage', maxPages: 3 },
      { handle: 'solid-state-drives', category: 'storage', maxPages: 3 },
      { handle: 'new-drives', category: 'storage', defaultCondition: 'new', maxPages: 2 },
      { handle: 'manufacturer-recertified-drives', category: 'storage', defaultCondition: 'recertified', defaultWarranty: '2 yrs', maxPages: 2 },
      { handle: 'seller-refurbished-drives', category: 'storage', defaultCondition: 'refurbished', defaultWarranty: '90 days', maxPages: 3 },
      { handle: 'u-2-nvme-enterprise-data-center-ssds', category: 'storage', maxPages: 2 },
      { handle: 'enterprise-ram', category: 'ram', defaultCondition: 'refurbished', defaultWarranty: '90 days', maxPages: 2 },
      { handle: 'server-cpus', category: 'cpu', defaultCondition: 'refurbished', defaultWarranty: '90 days', maxPages: 1 },
      { handle: 'gpus', category: 'gpu', defaultCondition: 'refurbished', defaultWarranty: '90 days', maxPages: 1 },
    ],
  },
  {
    slug: 'siliconpower',
    name: 'Silicon Power',
    host: 'sp-siliconpower.com',
    batch: 1,
    defaultVendor: 'Silicon Power',
    categories: ['storage', 'ram'],
    collections: [
      { handle: 'm-2-pcie-solid-state-drives', category: 'storage', maxPages: 2 },
      { handle: 'm-2-sata-iii-solid-state-drives', category: 'storage', maxPages: 1 },
      { handle: '2-5-inch-sata-iii-solid-state-drives', category: 'storage', maxPages: 1 },
      { handle: 'b2c-external-hard-drives', category: 'storage', maxPages: 2 },
      { handle: 'b2c-external-solid-state-drives', category: 'storage', maxPages: 2 },
      { handle: 'memory-cards', category: 'storage', maxPages: 2 },
      { handle: 'pslc-memory-cards', category: 'storage', maxPages: 2 },
      { handle: 'sd-card', category: 'storage', maxPages: 1 },
      { handle: 'b2c-usb-flash-drives-all', category: 'storage', maxPages: 2 },
      { handle: 'memory-modules-1', category: 'ram', defaultWarranty: 'Lifetime', maxPages: 2 },
    ],
  },
  {
    slug: 'timetec',
    name: 'Timetec',
    host: 'timetecinc.com',
    batch: 1,
    defaultVendor: 'Timetec',
    categories: ['storage', 'ram'],
    collections: [
      { handle: 'all-ssd', category: 'storage', defaultWarranty: '5 yrs', maxPages: 2 },
      { handle: 'memory', category: 'ram', defaultWarranty: 'Lifetime', maxPages: 2 },
    ],
  },
  {
    slug: 'savemyserver',
    name: 'SaveMyServer',
    host: 'savemyserver.com',
    batch: 0,
    defaultCondition: 'refurbished',
    defaultWarranty: '1 yr',
    categories: ['storage', 'ram', 'cpu'],
    collections: [
      { handle: 'solid-state-drives', category: 'storage', maxPages: 2 },
      { handle: 'dell-2-5-sas-drives-1731424933', category: 'storage', maxPages: 1 },
      { handle: 'dell-sas-ssd-1731424935', category: 'storage', maxPages: 1 },
      { handle: 'dell-sata-ssd', category: 'storage', maxPages: 1 },
      { handle: 'memory-upgrades', category: 'ram', maxPages: 2 },
      { handle: 'processors', category: 'cpu', maxPages: 1 },
    ],
  },
  {
    slug: 'sabrent',
    name: 'Sabrent',
    host: 'sabrent.com',
    batch: 0,
    defaultVendor: 'Sabrent',
    categories: ['storage'],
    collections: [
      { handle: 'internal-memory', category: 'storage', maxPages: 2 },
      { handle: 'external-memory', category: 'storage', maxPages: 2 },
      { handle: 'active', category: 'storage', maxPages: 2 },
    ],
  },
  {
    slug: 'oyendigital',
    name: 'Oyen Digital',
    host: 'oyendigital.com',
    batch: 0,
    defaultVendor: 'Oyen Digital',
    defaultWarranty: '3 yrs',
    categories: ['storage'],
    collections: [
      { handle: 'desktop-storage', category: 'storage', maxPages: 1 },
      { handle: 'portable-storage', category: 'storage', maxPages: 1 },
      { handle: 'multibay-raid', category: 'storage', maxPages: 1 },
    ],
  },
  {
    slug: 'waterpanther',
    name: 'Water Panther',
    host: 'waterpanther.com',
    batch: 0,
    defaultVendor: 'Water Panther',
    categories: ['storage'],
    collections: [
      { handle: 'arsenal-das-drives', category: 'storage', maxPages: 1 },
      { handle: 'compatible-dell-poweredge-server-hard-drives', category: 'storage', maxPages: 2 },
      { handle: 'compatible-dell-poweredge-server-ssds', category: 'storage', maxPages: 2 },
      { handle: 'compatible-hpe-proliant-server-hard-drives', category: 'storage', maxPages: 2 },
    ],
  },
  {
    slug: 'vcolor',
    name: 'v-color',
    host: 'v-color.net',
    batch: 1,
    defaultVendor: 'v-color',
    defaultWarranty: 'Lifetime',
    categories: ['ram'],
    collections: [
      { handle: 'gaming-overclocking-memory', category: 'ram', maxPages: 1 },
      { handle: 'ddr4-memory', category: 'ram', maxPages: 1 },
      { handle: 'ddr4-ecc-rdimm-server-memory', category: 'ram', maxPages: 1 },
      { handle: 'ecc-udimm-server-memory', category: 'ram', maxPages: 1 },
      { handle: 'ddr5-manta-xsky-rgb-rog-certified', category: 'ram', maxPages: 1 },
    ],
  },
  {
    slug: 'cloudninjas',
    name: 'Cloud Ninjas',
    host: 'cloudninjas.com',
    batch: 0,
    categories: ['storage'],
    collections: [
      { handle: '2-5-nvme-u-2-solid-state-drives', category: 'storage', maxPages: 1 },
      { handle: '2-5-nvme-u-3-solid-state-drives', category: 'storage', maxPages: 1 },
      { handle: '2-5-enterprise-sas-solid-state-drives', category: 'storage', maxPages: 1 },
    ],
  },
  {
    slug: 'nemixram',
    name: 'NEMIX RAM',
    host: 'nemixram.com',
    batch: 1,
    defaultVendor: 'NEMIX RAM',
    defaultWarranty: 'Lifetime',
    dedupeBySpec: true,
    categories: ['ram'],
    collections: [
      { handle: '64gb-4800mhz-pc5-38400-ecc-rdimm', category: 'ram', maxPages: 1 },
      { handle: 'ddr5-ecc-sodimm', category: 'ram', maxPages: 1 },
      { handle: 'a620-motherboard-memory', category: 'ram', maxPages: 1 },
      { handle: 'asus-rog-laptop-memory', category: 'ram', maxPages: 1 },
      { handle: 'ddr3-ecc-udimm', category: 'ram', maxPages: 1 },
    ],
  },
  {
    slug: 'atechmemory',
    name: 'A-Tech Memory',
    host: 'atechmemory.com',
    batch: 1,
    defaultVendor: 'A-Tech',
    defaultWarranty: 'Lifetime',
    dedupeBySpec: true,
    categories: ['ram'],
    collections: [
      { handle: 'ddr5-desktop-ram', category: 'ram', maxPages: 1 },
      { handle: 'ddr4-desktop-ram', category: 'ram', maxPages: 1 },
      { handle: 'server-ram', category: 'ram', maxPages: 1 },
    ],
  },
  {
    slug: 'aaawave',
    name: 'AAAWave',
    host: 'aaawave.com',
    batch: 1,
    defaultCondition: 'new',
    categories: ['cpu', 'gpu'],
    collections: [
      { handle: 'computer-processors', category: 'cpu', maxPages: 1 },
      { handle: 'graphic-cards', category: 'gpu', maxPages: 1 },
    ],
  },
  {
    slug: 'computerciti',
    name: 'ComputerCiti',
    host: 'computerciti.com',
    batch: 1,
    defaultCondition: 'new',
    categories: ['cpu', 'gpu'],
    collections: [
      { handle: 'cpus', category: 'cpu', maxPages: 1 },
      { handle: 'gpus', category: 'gpu', maxPages: 1 },
    ],
  },
  {
    slug: 'bytestock',
    name: 'Bytestock',
    host: 'bytestock.com',
    batch: 1,
    defaultCondition: 'refurbished',
    defaultWarranty: '1 yr',
    dedupeBySpec: true,
    categories: ['cpu', 'gpu'],
    collections: [
      { handle: 'cpus-processors', category: 'cpu', maxPages: 2 },
      { handle: 'amd-cpus-processors', category: 'cpu', maxPages: 1 },
      { handle: 'gpus', category: 'gpu', maxPages: 1 },
    ],
  },
  {
    slug: 'core4solutions',
    name: 'Core 4 Solutions',
    host: 'core4solutions.com',
    batch: 1,
    defaultCondition: 'refurbished',
    defaultWarranty: '1 yr',
    dedupeBySpec: true,
    categories: ['cpu', 'gpu'],
    collections: [
      { handle: 'processors-cpu-kits', category: 'cpu', maxPages: 2 },
      { handle: 'gpus', category: 'gpu', maxPages: 1 },
    ],
  },
  {
    slug: 'altatechnologies',
    name: 'Alta Technologies',
    host: 'www.altatechnologies.com',
    batch: 0,
    defaultCondition: 'used',
    defaultWarranty: '90 days',
    dedupeBySpec: true,
    categories: ['gpu'],
    collections: [
      { handle: 'used-nvidia-gpus', category: 'gpu', maxPages: 1 },
    ],
  },
  {
    slug: 'serversuperstore',
    name: 'Server Superstore',
    host: 'www.serversuperstore.com',
    batch: 3,
    defaultCondition: 'refurbished',
    defaultWarranty: '1 yr',
    categories: ['storage', 'ram', 'cpu'],
    collections: [
      { handle: 'hard-drives', category: 'storage', maxPages: 1 },
      { handle: 'ssd-sata', category: 'storage', maxPages: 1 },
      { handle: 'dell-sas-ssd', category: 'storage', maxPages: 1 },
      { handle: 'dell-sata-ssd', category: 'storage', maxPages: 1 },
      { handle: 'memory', category: 'ram', maxPages: 1 },
      { handle: 'intel-xeon-gold-scalable-processors', category: 'cpu', maxPages: 1 },
      { handle: 'intel-xeon-platinum-scalable-processors', category: 'cpu', maxPages: 1 },
      { handle: 'intel-xeon-silver-scalable-processors', category: 'cpu', maxPages: 1 },
      { handle: 'intel-xeon-e5-2600-v4-series', category: 'cpu', maxPages: 1 },
    ],
  },
  {
    slug: 'fanxiang',
    name: 'Fanxiang',
    host: 'www.fanxiangssd.com',
    batch: 3,
    defaultVendor: 'Fanxiang',
    defaultCondition: 'new',
    defaultWarranty: '5 yrs',
    categories: ['storage', 'ram'],
    collections: [
      { handle: 'internal-ssds', category: 'storage', maxPages: 1 },
      { handle: 'external-ssds', category: 'storage', maxPages: 1 },
      { handle: 'usb-flash-drives', category: 'storage', maxPages: 1 },
      { handle: 'ddr4-ram', category: 'ram', maxPages: 1 },
      { handle: 'ddrs', category: 'ram', maxPages: 1 },
    ],
  },
  {
    slug: 'glyphtech',
    name: 'Glyph',
    host: 'www.glyphtech.com',
    batch: 3,
    defaultVendor: 'Glyph',
    defaultCondition: 'new',
    defaultWarranty: '3 yrs',
    categories: ['storage'],
    collections: [
      { handle: 'desktop-drives', category: 'storage', maxPages: 1 },
      { handle: 'portable', category: 'storage', maxPages: 1 },
    ],
  },
  {
    slug: 'stikc',
    name: 'Server Tech (STI)',
    host: 'www.stikc.com',
    batch: 3,
    defaultCondition: 'refurbished',
    defaultWarranty: '1 yr',
    dedupeBySpec: true,
    categories: ['ram', 'cpu', 'gpu'],
    collections: [
      { handle: 'amd-epyc-4th-gen-cpus-1-cpu', category: 'cpu', maxPages: 1 },
      { handle: 'amd-epyc-5th-gen-cpus-1-cpu', category: 'cpu', maxPages: 1 },
      { handle: 'amd-epyc-2nd-3rd-gen-cpus-1-cpu', category: 'cpu', maxPages: 1 },
      { handle: '15th-gen-cpus', category: 'cpu', maxPages: 1 },
      { handle: 'ddr4-registered-memory-2666-3200', category: 'ram', maxPages: 1 },
      { handle: '16th-gen-compatible-memory', category: 'ram', maxPages: 1 },
      { handle: 'c4140-gpu', category: 'gpu', maxPages: 1 },
    ],
  },
];
