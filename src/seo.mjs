// Route-aware SEO metadata, Open Graph / Twitter cards, JSON-LD structured data, and dynamic XML sitemap.
// Runs in Cloudflare Workers (edge HTML rewriting) and Node.js (dev server + tests).

export const SITE_ORIGIN = 'https://diskprices.app';

export const DOMAIN_CONFIG = {
  'diskprices.app': {
    origin: 'https://diskprices.app',
    name: 'diskprices.app',
    categories: ['storage', 'gpu'],
    rootRoute: '/',
  },
  'ramprices.app': {
    origin: 'https://ramprices.app',
    name: 'ramprices.app',
    categories: ['ram'],
    rootRoute: '/ram',
  },
  'cpuprices.app': {
    origin: 'https://cpuprices.app',
    name: 'cpuprices.app',
    categories: ['cpu'],
    rootRoute: '/cpus',
  },
};

export function getCanonicalHostForCategory(category) {
  if (category === 'ram') return 'ramprices.app';
  if (category === 'cpu') return 'cpuprices.app';
  return 'diskprices.app';
}

export function getCanonicalPathForRoute(route, host = null) {
  const targetHost = host || getCanonicalHostForCategory(route.category);
  if (targetHost === 'ramprices.app' && route.path === '/ram') return '/';
  if (targetHost === 'cpuprices.app' && route.path === '/cpus') return '/';
  return route.path;
}

export function getCanonicalUrlForRoute(route, host = null) {
  const targetHost = host && DOMAIN_CONFIG[host] ? host : getCanonicalHostForCategory(route.category);
  const cfg = DOMAIN_CONFIG[targetHost] || DOMAIN_CONFIG['diskprices.app'];
  const path = getCanonicalPathForRoute(route, targetHost);
  return path === '/' ? `${cfg.origin}/` : `${cfg.origin}${path}`;
}

export const SEO_ROUTES = [
  {
    path: '/',
    category: 'storage',
    priority: '1.0',
    titleBase: 'CPU, GPU, RAM, SSD/HDD Prices',
    descriptionBase: 'Live price-per-TB, price-per-GB, CPU, and GPU benchmark value tracker across independent retailers and marketplaces.',
    ogImage: '/og-card.png',
    ogAlt: 'diskprices.app — CPU, GPU, RAM, and SSD/HDD price tracker with interactive XY value scatter graph',
    presets: null,
  },
  {
    path: '/storage',
    category: 'storage',
    priority: '0.95',
    titleBase: 'Hard Drive & SSD Prices per TB',
    descriptionBase: 'Compare live hard drive, NAS HDD, M.2 NVMe SSD, U.2, and external storage prices sorted by price per TB and GB.',
    ogImage: '/og-storage.png',
    ogAlt: 'Hard drive and SSD prices sorted by price per TB on diskprices.app',
    presets: null,
  },
  {
    path: '/ram',
    category: 'ram',
    priority: '0.95',
    titleBase: 'RAM Prices per GB (DDR5, DDR4 & ECC)',
    descriptionBase: 'Compare live desktop UDIMM, laptop SO-DIMM, and server ECC RDIMM/LRDIMM memory kits sorted by price per GB.',
    ogImage: '/og-ram.png',
    ogAlt: 'DDR5, DDR4, and ECC server RAM prices sorted by price per GB on diskprices.app',
    presets: null,
  },
  {
    path: '/cpus',
    category: 'cpu',
    priority: '0.95',
    titleBase: 'CPU Prices per PassMark & Geekbench 6 Score',
    descriptionBase: 'Compare AMD Ryzen, Intel Core, EPYC, and Xeon processor prices sorted by cpubenchmark.net PassMark and Geekbench 6 score.',
    ogImage: '/og-cpus.png',
    ogAlt: 'CPU prices sorted by PassMark and Geekbench 6 score on diskprices.app',
    presets: null,
  },
  {
    path: '/gpus',
    category: 'gpu',
    priority: '0.95',
    titleBase: 'GPU Prices per PassMark G3D, Geekbench 6 & GB VRAM',
    descriptionBase: 'Compare NVIDIA GeForce RTX, AMD Radeon RX, Intel Arc, workstation, and AI GPU prices sorted by videocardbenchmark.net G3D Mark and $/GB VRAM.',
    ogImage: '/og-gpus.png',
    ogAlt: 'GPU prices sorted by PassMark G3D Mark, Geekbench 6, and VRAM on diskprices.app',
    presets: null,
  },
  {
    path: '/nas-drives',
    category: 'storage',
    priority: '0.85',
    titleBase: 'CMR NAS Hard Drive Prices per TB (12 TB+)',
    descriptionBase: 'Compare verified CMR 3.5-inch SATA and SAS enterprise NAS hard drives (12 TB and larger) sorted by price per TB.',
    ogImage: '/og-storage.png',
    ogAlt: 'CMR NAS hard drive prices sorted by price per TB on diskprices.app',
    presets: { diskTypes: ['internal_hdd', 'internal_sas'], minCap: '12', cmrOnly: true },
  },
  {
    path: '/nvme-ssds',
    category: 'storage',
    priority: '0.85',
    titleBase: 'M.2 NVMe SSD Prices per TB',
    descriptionBase: 'Compare live M.2 NVMe solid-state drive prices sorted by price per TB and price per GB.',
    ogImage: '/og-storage.png',
    ogAlt: 'M.2 NVMe SSD prices sorted by price per TB on diskprices.app',
    presets: { diskTypes: ['m2_nvme'] },
  },
  {
    path: '/ddr5-ram',
    category: 'ram',
    priority: '0.85',
    titleBase: 'DDR5 RAM Prices per GB',
    descriptionBase: 'Compare live DDR5 desktop, laptop, and ECC server memory kit prices sorted by price per GB and MT/s speed.',
    ogImage: '/og-ram.png',
    ogAlt: 'DDR5 RAM prices sorted by price per GB on diskprices.app',
    presets: { ramTypes: ['ddr5'] },
  },
  {
    path: '/server-ram',
    category: 'ram',
    priority: '0.85',
    titleBase: 'ECC Server RAM Prices per GB (RDIMM & LRDIMM)',
    descriptionBase: 'Compare live ECC RDIMM and LRDIMM server memory prices sorted by price per GB.',
    ogImage: '/og-ram.png',
    ogAlt: 'ECC server RAM prices sorted by price per GB on diskprices.app',
    presets: { ramFormFactors: ['rdimm', 'lrdimm'], ecc: 'yes' },
  },
  {
    path: '/am5-cpus',
    category: 'cpu',
    priority: '0.85',
    titleBase: 'AMD AM5 CPU Prices per Benchmark Score',
    descriptionBase: 'Compare live AMD Socket AM5 Ryzen processor prices sorted by PassMark CPU Mark and Geekbench 6 performance per dollar.',
    ogImage: '/og-cpus.png',
    ogAlt: 'AMD AM5 CPU prices per benchmark score on diskprices.app',
    presets: { cpuSockets: ['AM5'], cpuBenchOnly: true },
  },
  {
    path: '/gaming-gpus',
    category: 'gpu',
    priority: '0.85',
    titleBase: 'Desktop Gaming GPU Prices per G3D Score',
    descriptionBase: 'Compare live desktop gaming graphics card prices sorted by PassMark G3D Mark and Geekbench 6 value with an interactive XY scatter graph.',
    ogImage: '/og-gpus.png',
    ogAlt: 'Desktop gaming GPU prices per G3D score on diskprices.app',
    presets: { gpuTiers: ['desktop'], gpuBenchOnly: true },
  },
  {
    path: '/ai-gpus',
    category: 'gpu',
    priority: '0.85',
    titleBase: 'High-VRAM AI GPU Prices (16 GB+ VRAM)',
    descriptionBase: 'Compare live 16 GB, 24 GB, 48 GB, and 80 GB workstation and datacenter GPU prices sorted by price per GB of VRAM and benchmark score.',
    ogImage: '/og-gpus.png',
    ogAlt: 'High-VRAM AI GPU prices sorted by $/GB VRAM on diskprices.app',
    presets: { minCap: '16' },
  },
  {
    path: '/low-power-gpus',
    category: 'gpu',
    priority: '0.8',
    titleBase: 'Low-Power GPU Prices (≤75W Slot-Powered)',
    descriptionBase: 'Compare live ≤75W and low-profile PCIe graphics cards for homelab servers, SFF workstations, and compact builds.',
    ogImage: '/og-gpus.png',
    ogAlt: 'Low-power ≤75W GPU prices sorted by value on diskprices.app',
    presets: { gpuLowPowerOnly: true, gpuPcieOnly: true },
  },
];

const ROUTE_BY_PATH = new Map(SEO_ROUTES.map((r) => [r.path, r]));

export function resolveSeoRoute(pathname, searchParams = new URLSearchParams()) {
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  if (ROUTE_BY_PATH.has(cleanPath)) {
    const exact = ROUTE_BY_PATH.get(cleanPath);
    const rawCat = (searchParams.get('c') || searchParams.get('category') || '').toLowerCase();
    if (cleanPath === '/' && rawCat) {
      if (rawCat === 'storage') return ROUTE_BY_PATH.get('/storage');
      if (rawCat === 'ram') return ROUTE_BY_PATH.get('/ram');
      if (rawCat === 'cpu' || rawCat === 'cpus') return ROUTE_BY_PATH.get('/cpus');
      if (rawCat === 'gpu' || rawCat === 'gpus') return ROUTE_BY_PATH.get('/gpus');
    }
    return exact;
  }
  return null;
}

export function escapeHtmlAttr(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function filterItemsForRoute(items, route) {
  if (!Array.isArray(items) || !route?.presets) return items || [];
  const p = route.presets;
  return items.filter((item) => {
    if (p.diskTypes && !p.diskTypes.includes(item.disk_type)) return false;
    if (p.ramTypes && !p.ramTypes.includes(item.ram_type)) return false;
    if (p.ramFormFactors && !p.ramFormFactors.includes(item.ram_form_factor)) return false;
    if (p.ecc === 'yes' && !item.ecc) return false;
    if (p.cmrOnly && item.recording_tech !== 'CMR') return false;
    if (p.cpuSockets && !p.cpuSockets.includes(item.cpu_socket)) return false;
    if (p.cpuBenchOnly && !(item.passmark_score > 0)) return false;
    if (p.gpuTiers && !p.gpuTiers.includes(item.gpu_tier)) return false;
    if (p.gpuBenchOnly && !(item.g3d_score > 0)) return false;
    if (p.gpuLowPowerOnly && !(item.gpu_tdp > 0 && item.gpu_tdp <= 75)) return false;
    if (p.gpuPcieOnly && item.gpu_form === 'sxm') return false;
    if (p.minCap) {
      const min = Number(p.minCap);
      if (route.category === 'storage' && item.capacity_gb < min * 1000) return false;
      if (route.category === 'gpu' && (!item.vram_gb || item.vram_gb < min)) return false;
      if (route.category === 'ram' && item.capacity_gb < min) return false;
    }
    return true;
  });
}

function summarizeLowest(items, category) {
  if (!Array.isArray(items) || items.length === 0) return '';
  if (category === 'storage') {
    const best = items.filter((x) => x.price_per_tb > 0).sort((a, b) => a.price_per_tb - b.price_per_tb)[0];
    return best ? `from $${best.price_per_tb.toFixed(2)}/TB` : '';
  }
  if (category === 'ram') {
    const best = items.filter((x) => x.price_per_gb > 0).sort((a, b) => a.price_per_gb - b.price_per_gb)[0];
    return best ? `from $${best.price_per_gb.toFixed(2)}/GB` : '';
  }
  if (category === 'cpu') {
    const best = items.filter((x) => x.price_per_passmark_1k > 0).sort((a, b) => a.price_per_passmark_1k - b.price_per_passmark_1k)[0];
    return best ? `from $${best.price_per_passmark_1k.toFixed(2)}/PM` : '';
  }
  if (category === 'gpu') {
    const best = items.filter((x) => x.price_per_g3d_1k > 0).sort((a, b) => a.price_per_g3d_1k - b.price_per_g3d_1k)[0];
    return best ? `from $${best.price_per_g3d_1k.toFixed(2)}/G3D` : '';
  }
  return '';
}

function isValidHttpUrl(val) {
  if (!val || typeof val !== 'string') return false;
  try {
    const u = new URL(val.trim());
    return (u.protocol === 'https:' || u.protocol === 'http:') && Boolean(u.hostname);
  } catch {
    return false;
  }
}

function isValidHttpsUrl(val) {
  if (!val || typeof val !== 'string') return false;
  const s = val.trim();
  if (!s.startsWith('https://')) return false;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && Boolean(u.hostname);
  } catch {
    return false;
  }
}

function sanitizeSchemaSku(val) {
  const s = String(val ?? '').trim();
  if (!s || s.length < 2 || s.length > 50) return '';
  if (/^https?:\/\//i.test(s)) return '';
  return /^[A-Za-z0-9._\-/+]+$/.test(s) ? s : '';
}

function inferSchemaBrand(item) {
  const explicit = String(item.brand || item.gpu_vendor || '').trim();
  if (explicit) return explicit;
  const title = String(item.title || '');
  const match = title.match(/\b(Seagate|Western Digital|WD|HGST|Toshiba|Kioxia|Samsung|SK hynix|Micron|Crucial|Kingston|Corsair|G\.SKILL|TeamGroup|Patriot|ADATA|Sabrent|Solidigm|Intel|AMD|NVIDIA|ASUS|MSI|Gigabyte|EVGA|PNY|ZOTAC|ASRock|Sapphire|PowerColor|XFX|Dell|HPE|HP|Lenovo|IBM|Supermicro|NEMIX|OWC|SanDisk|LaCie|Glyph)\b/i);
  if (match) return match[1];
  return String(item.retailer_name || '').trim() || 'Generic';
}

function formatConditionLabel(cond) {
  if (cond === 'new') return 'New';
  if (cond === 'used') return 'Used';
  if (cond === 'open_box') return 'Open Box';
  if (cond === 'recertified') return 'Manufacturer Recertified';
  return 'Refurbished';
}

function buildProductDescription(item, priceStr) {
  const cond = formatConditionLabel(item.condition);
  const retailer = String(item.retailer_name || '').trim();
  const base = String(item.title || '').trim();
  const suffix = retailer ? `${cond} — $${priceStr} at ${retailer}.` : `${cond} — $${priceStr}.`;
  return base ? `${base} (${suffix})` : suffix;
}

export function buildRouteSeoMetadata(route, { items = [], totalCatalogCount = 0, retailerCount = 0, host = null } = {}) {
  const matched = filterItemsForRoute(items, route);
  const lowest = summarizeLowest(matched, route.category);
  const canonicalHost = host && DOMAIN_CONFIG[host] ? host : getCanonicalHostForCategory(route.category);
  const siteCfg = DOMAIN_CONFIG[canonicalHost] || DOMAIN_CONFIG['diskprices.app'];
  const canonicalUrl = getCanonicalUrlForRoute(route, canonicalHost);
  const ogImageUrl = `${siteCfg.origin}${route.ogImage || '/og-card.png'}`;
  const isDomainRoot = getCanonicalPathForRoute(route, canonicalHost) === '/';

  const title = isDomainRoot
    ? `${siteCfg.name} — ${route.titleBase}${lowest ? ` (${lowest})` : ''}`
    : `${route.titleBase}${lowest ? ` (${lowest})` : ''} — ${siteCfg.name}`;

  let description = route.descriptionBase;
  if (route.path === '/' && canonicalHost === 'diskprices.app' && totalCatalogCount > 0) {
    description = `Compare ${totalCatalogCount.toLocaleString()} live disk, RAM, CPU, and GPU listings across ${retailerCount || 16} retailers, sorted by price per TB, GB, and benchmark score.`;
  } else if (matched.length > 0) {
    description = `Compare ${matched.length.toLocaleString()} live listings${lowest ? ` starting ${lowest}` : ''}. ${route.descriptionBase}`;
  }

  // Top 10 live listings as Schema.org ItemList + Product Offers
  const topOffers = matched.slice(0, 10).map((item, idx) => {
    const currency = item.currency || 'USD';
    const priceStr = Number(item.total_price).toFixed(2);
    const shippingStr = Number(Math.max(0, Number(item.shipping || 0))).toFixed(2);
    const cleanSku = sanitizeSchemaSku(item.sku);
    const brandName = inferSchemaBrand(item);
    const imageUrl = isValidHttpsUrl(item.image_url) ? item.image_url.trim() : ogImageUrl;
    return {
      '@type': 'ListItem',
      position: idx + 1,
      item: {
        '@type': 'Product',
        name: item.title,
        description: buildProductDescription(item, priceStr),
        image: imageUrl,
        brand: { '@type': 'Brand', name: brandName },
        ...(cleanSku ? { sku: cleanSku, mpn: cleanSku } : {}),
        offers: {
          '@type': 'Offer',
          price: priceStr,
          priceCurrency: currency,
          availability: 'https://schema.org/InStock',
          itemCondition: item.condition === 'new'
            ? 'https://schema.org/NewCondition'
            : item.condition === 'used'
              ? 'https://schema.org/UsedCondition'
              : 'https://schema.org/RefurbishedCondition',
          ...(isValidHttpUrl(item.url) ? { url: item.url.trim() } : {}),
          seller: { '@type': 'Organization', name: item.retailer_name },
          shippingDetails: {
            '@type': 'OfferShippingDetails',
            shippingRate: {
              '@type': 'MonetaryAmount',
              value: shippingStr,
              currency,
            },
            shippingDestination: {
              '@type': 'DefinedRegion',
              addressCountry: 'US',
            },
            deliveryTime: {
              '@type': 'ShippingDeliveryTime',
              handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 3, unitCode: 'DAY' },
              transitTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 7, unitCode: 'DAY' },
            },
          },
          hasMerchantReturnPolicy: {
            '@type': 'MerchantReturnPolicy',
            applicableCountry: 'US',
            returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
            merchantReturnDays: 30,
            returnMethod: 'https://schema.org/ReturnByMail',
            returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
          },
        },
      },
    };
  });

  const graph = [
    {
      '@type': 'WebSite',
      name: siteCfg.name,
      url: `${siteCfg.origin}/`,
      description: 'Live price-per-TB, price-per-GB, CPU, and GPU benchmark value tracker.',
      potentialAction: {
        '@type': 'SearchAction',
        target: `${siteCfg.origin}/?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': 'CollectionPage',
      name: route.titleBase,
      url: canonicalUrl,
      description,
      isPartOf: { '@type': 'WebSite', url: `${siteCfg.origin}/` },
      ...(topOffers.length > 0
        ? {
            mainEntity: {
              '@type': 'ItemList',
              numberOfItems: matched.length,
              itemListOrder: 'https://schema.org/ItemListOrderAscending',
              itemListElement: topOffers,
            },
          }
        : {}),
    },
  ];

  return {
    title,
    description,
    canonicalUrl,
    ogImageUrl,
    ogAlt: route.ogAlt,
    jsonLd: { '@context': 'https://schema.org', '@graph': graph },
  };
}

export function buildSeoCacheDoc(
  { storage = [], ram = [], cpu = [], gpu = [] } = {},
  { totalCatalogCount = 0, retailerCount = 0, generatedAt = new Date().toISOString() } = {}
) {
  const byCategory = { storage, ram, cpu, gpu };
  const routes = {};
  for (const route of SEO_ROUTES) {
    const host = getCanonicalHostForCategory(route.category);
    const items = byCategory[route.category] || [];
    routes[route.path] = buildRouteSeoMetadata(route, {
      items,
      totalCatalogCount,
      retailerCount,
      host,
    });
  }
  return {
    generatedAt,
    totalCatalogCount,
    retailerCount,
    routes,
  };
}

export function injectSeoIntoHtml(html, seo) {
  if (!html || !seo) return html;
  const escTitle = escapeHtmlAttr(seo.title);
  const escDesc = escapeHtmlAttr(seo.description);
  const escCanon = escapeHtmlAttr(seo.canonicalUrl);
  const escImg = escapeHtmlAttr(seo.ogImageUrl);
  const escAlt = escapeHtmlAttr(seo.ogAlt);

  let out = html
    .replace(/<title>[^<]*<\/title>/i, () => `<title>${escTitle}</title>`)
    .replace(/<meta name="description" content="[^"]*">/i, () => `<meta name="description" content="${escDesc}">`)
    .replace(/<link rel="canonical" href="[^"]*">/i, () => `<link rel="canonical" href="${escCanon}">`)
    .replace(/<meta property="og:title" content="[^"]*">/i, () => `<meta property="og:title" content="${escTitle}">`)
    .replace(/<meta property="og:description" content="[^"]*">/i, () => `<meta property="og:description" content="${escDesc}">`)
    .replace(/<meta property="og:url" content="[^"]*">/i, () => `<meta property="og:url" content="${escCanon}">`)
    .replace(/<meta property="og:image" content="[^"]*">/i, () => `<meta property="og:image" content="${escImg}">`)
    .replace(/<meta property="og:image:alt" content="[^"]*">/i, () => `<meta property="og:image:alt" content="${escAlt}">`)
    .replace(/<meta name="twitter:title" content="[^"]*">/i, () => `<meta name="twitter:title" content="${escTitle}">`)
    .replace(/<meta name="twitter:description" content="[^"]*">/i, () => `<meta name="twitter:description" content="${escDesc}">`)
    .replace(/<meta name="twitter:image" content="[^"]*">/i, () => `<meta name="twitter:image" content="${escImg}">`)
    .replace(/<meta name="twitter:image:alt" content="[^"]*">/i, () => `<meta name="twitter:image:alt" content="${escAlt}">`);

  const ldScript = `<script id="ld-json" type="application/ld+json">${safeJsonLd(seo.jsonLd)}</script>`;
  if (/<script id="ld-json" type="application\/ld\+json">[\s\S]*?<\/script>/i.test(out)) {
    out = out.replace(/<script id="ld-json" type="application\/ld\+json">[\s\S]*?<\/script>/i, () => ldScript);
  } else {
    out = out.replace('</head>', () => `  ${ldScript}\n</head>`);
  }
  return out;
}

export function buildSitemapXml(lastModIso = new Date().toISOString(), host = 'diskprices.app') {
  const lastMod = String(lastModIso).slice(0, 10);
  const cfg = DOMAIN_CONFIG[host] || DOMAIN_CONFIG['diskprices.app'];
  const allowedCats = new Set(cfg.categories);
  const routesForHost = SEO_ROUTES.filter((r) => allowedCats.has(r.category));
  const urls = routesForHost.map((r) => {
    const loc = getCanonicalUrlForRoute(r, host);
    const priority = getCanonicalPathForRoute(r, host) === '/' ? '1.0' : r.priority;
    return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastMod}</lastmod>\n    <changefreq>hourly</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export function buildRobotsTxt(host = 'diskprices.app') {
  const cfg = DOMAIN_CONFIG[host] || DOMAIN_CONFIG['diskprices.app'];
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /cwm/',
    'Disallow: /api/sync',
    `Sitemap: ${cfg.origin}/sitemap.xml`,
    '',
  ].join('\n');
}
