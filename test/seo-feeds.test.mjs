import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEO_ROUTES,
  buildRobotsTxt,
  buildRouteSeoMetadata,
  buildSeoCacheDoc,
  buildSitemapXml,
  injectSeoIntoHtml,
  resolveSeoRoute,
} from '../src/seo.mjs';
import { buildFilteredRssXml, buildJsonFeed, buildRssXml, filterCatalogItems, selectTopDeals } from '../src/feeds.mjs';

test('resolveSeoRoute maps clean paths, ?c= params, and legacy ?category= params', () => {
  assert.equal(resolveSeoRoute('/gpus')?.path, '/gpus');
  assert.equal(resolveSeoRoute('/nas-drives/')?.path, '/nas-drives');
  assert.equal(resolveSeoRoute('/', new URLSearchParams('c=cpu'))?.path, '/cpus');
  assert.equal(resolveSeoRoute('/', new URLSearchParams('c=gpu'))?.path, '/gpus');
  assert.equal(resolveSeoRoute('/', new URLSearchParams('c=ram'))?.path, '/ram');
  assert.equal(resolveSeoRoute('/', new URLSearchParams('c=storage'))?.path, '/storage');
  assert.equal(resolveSeoRoute('/', new URLSearchParams('category=cpu'))?.path, '/cpus');
  assert.equal(resolveSeoRoute('/unknown-page'), null);
});

test('buildRouteSeoMetadata & injectSeoIntoHtml inject live title, OG image, canonical, and JSON-LD', () => {
  const route = resolveSeoRoute('/gpus');
  const items = [
    {
      id: 'aaawave:1',
      category: 'gpu',
      title: 'PNY NVIDIA GeForce RTX 5060 8GB',
      brand: 'NVIDIA',
      sku: 'RTX5060',
      total_price: 439.95,
      currency: 'USD',
      condition: 'new',
      retailer_name: 'AAAWave',
      url: 'https://aaawave.com/products/rtx-5060',
      g3d_score: 20569,
      price_per_g3d_1k: 21.39,
    },
  ];
  const seo = buildRouteSeoMetadata(route, { items, totalCatalogCount: 1948, retailerCount: 16 });
  assert.ok(seo.title.includes('$21.39/G3D'));
  assert.equal(seo.canonicalUrl, 'https://diskprices.app/gpus');
  assert.equal(seo.ogImageUrl, 'https://diskprices.app/og-gpus.png');
  assert.equal(seo.jsonLd['@graph'][1].mainEntity.itemListElement.length, 1);

  const sampleHtml = [
    '<html><head>',
    '<title>Old</title>',
    '<meta name="description" content="Old">',
    '<link rel="canonical" href="https://diskprices.app/">',
    '<meta property="og:title" content="Old">',
    '<meta property="og:description" content="Old">',
    '<meta property="og:url" content="https://diskprices.app/">',
    '<meta property="og:image" content="https://diskprices.app/og-card.png">',
    '<meta property="og:image:alt" content="Old">',
    '<meta name="twitter:title" content="Old">',
    '<meta name="twitter:description" content="Old">',
    '<meta name="twitter:image" content="https://diskprices.app/og-card.png">',
    '<meta name="twitter:image:alt" content="Old">',
    '<script id="ld-json" type="application/ld+json">{}</script>',
    '</head><body></body></html>',
  ].join('\n');

  const out = injectSeoIntoHtml(sampleHtml, seo);
  assert.ok(out.includes('href="https://diskprices.app/gpus"'));
  assert.ok(out.includes('content="https://diskprices.app/og-gpus.png"'));
  assert.ok(out.includes('"@type":"Product"'));
  assert.ok(out.includes('"price":"439.95"'));
  const prod = seo.jsonLd['@graph'][1].mainEntity.itemListElement[0].item;
  assert.equal(prod.image, 'https://diskprices.app/og-gpus.png');
  assert.ok(prod.description.includes('PNY NVIDIA GeForce RTX 5060'));
  assert.equal(prod.brand.name, 'NVIDIA');
  assert.equal(prod.sku, 'RTX5060');
  assert.equal(prod.mpn, 'RTX5060');
  assert.equal(prod.offers.shippingDetails['@type'], 'OfferShippingDetails');
  assert.equal(prod.offers.hasMerchantReturnPolicy['@type'], 'MerchantReturnPolicy');
  assert.equal(
    prod.offers.hasMerchantReturnPolicy.returnFees,
    'https://schema.org/ReturnFeesCustomerResponsibility'
  );
  assert.equal(prod.offers.hasMerchantReturnPolicy.returnShippingFeesAmount, undefined);

  // Verify invalid SKU filtering, explicit HTTPS image_url preservation, and brand inference fallback
  const edgeSeo = buildRouteSeoMetadata(resolveSeoRoute('/storage'), {
    items: [
      {
        id: 'ebay:1',
        category: 'storage',
        title: 'Seagate Exos X18 18TB SATA HDD',
        image_url: 'https://cdn.example.com/exos.jpg',
        sku: 'https://bad-sku-url.example.com/very-long-invalid-sku-value-over-50-chars',
        shipping: 9.99,
        total_price: 219.99,
        currency: 'USD',
        condition: 'recertified',
        retailer_name: 'eBay',
        url: 'https://www.ebay.com/itm/1',
      },
    ],
  });
  const edgeProd = edgeSeo.jsonLd['@graph'][1].mainEntity.itemListElement[0].item;
  assert.equal(edgeProd.image, 'https://cdn.example.com/exos.jpg');
  assert.equal(edgeProd.brand.name, 'Seagate');
  assert.equal(edgeProd.sku, undefined);
  assert.equal(edgeProd.offers.shippingDetails.shippingRate.value, '9.99');
});

test('buildSitemapXml outputs host-specific SEO routes and buildRobotsTxt matches host', () => {
  const diskXml = buildSitemapXml('2026-12-14T09:00:00Z', 'diskprices.app');
  assert.ok(diskXml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(diskXml.includes('<loc>https://diskprices.app/</loc>'));
  assert.ok(diskXml.includes('<loc>https://diskprices.app/gpus</loc>'));
  assert.ok(!diskXml.includes('<loc>https://diskprices.app/ram</loc>'));
  assert.ok(!diskXml.includes('<loc>https://diskprices.app/cpus</loc>'));
  assert.ok(diskXml.includes('<lastmod>2026-12-14</lastmod>'));

  const ramXml = buildSitemapXml('2026-12-14T09:00:00Z', 'ramprices.app');
  assert.ok(ramXml.includes('<loc>https://ramprices.app/</loc>'));
  assert.ok(ramXml.includes('<loc>https://ramprices.app/ddr5-ram</loc>'));
  assert.ok(ramXml.includes('<loc>https://ramprices.app/server-ram</loc>'));

  const cpuXml = buildSitemapXml('2026-12-14T09:00:00Z', 'cpuprices.app');
  assert.ok(cpuXml.includes('<loc>https://cpuprices.app/</loc>'));
  assert.ok(cpuXml.includes('<loc>https://cpuprices.app/am5-cpus</loc>'));

  const ramSeo = buildRouteSeoMetadata(resolveSeoRoute('/ram'), { items: [], host: 'ramprices.app' });
  assert.equal(ramSeo.canonicalUrl, 'https://ramprices.app/');
  assert.ok(ramSeo.title.startsWith('ramprices.app'));

  const cpuSeo = buildRouteSeoMetadata(resolveSeoRoute('/cpus'), { items: [], host: 'cpuprices.app' });
  assert.equal(cpuSeo.canonicalUrl, 'https://cpuprices.app/');
  assert.ok(cpuSeo.title.startsWith('cpuprices.app'));

  const ramRobots = buildRobotsTxt('ramprices.app');
  assert.ok(ramRobots.includes('Sitemap: https://ramprices.app/sitemap.xml'));
  assert.ok(ramRobots.includes('Disallow: /cwm/'));
});

test('selectTopDeals, buildRssXml, and buildJsonFeed rank below-median deals & price drops with affiliate links', () => {
  const storage = [
    { id: 's1', category: 'storage', disk_type: 'internal_hdd', capacity_gb: 14000, total_price: 250, prev_price: 299, price_per_gb: 0.0179, price_per_tb: 17.86, condition: 'recertified', retailer: 'serverpartdeals', retailer_name: 'ServerPartDeals', brand: 'Seagate', sku: 'ST14000NM001G', title: 'Seagate Exos 14TB SATA HDD', url: 'https://serverpartdeals.com/products/exos-14tb' },
    { id: 's2', category: 'storage', disk_type: 'internal_hdd', capacity_gb: 14000, total_price: 350, price_per_gb: 0.025, price_per_tb: 25, condition: 'new', retailer: 'serverpartdeals', retailer_name: 'ServerPartDeals', title: 'Drive 2', url: 'https://serverpartdeals.com/products/d2' },
    { id: 's3', category: 'storage', disk_type: 'internal_hdd', capacity_gb: 14000, total_price: 360, price_per_gb: 0.0257, price_per_tb: 25.71, condition: 'new', retailer: 'serverpartdeals', retailer_name: 'ServerPartDeals', title: 'Drive 3', url: 'https://serverpartdeals.com/products/d3' },
    { id: 's4', category: 'storage', disk_type: 'internal_hdd', capacity_gb: 14000, total_price: 380, price_per_gb: 0.0271, price_per_tb: 27.14, condition: 'new', retailer: 'serverpartdeals', retailer_name: 'ServerPartDeals', title: 'Drive 4', url: 'https://serverpartdeals.com/products/d4' },
  ];
  const gpu = [
    { id: 'g1', category: 'gpu', gpu_tier: 'desktop', gpu_model: 'NVIDIA GeForce RTX 5060', vram_gb: 8, g3d_score: 20569, price_per_g3d_1k: 18.0, price_per_gb: 18.0, total_price: 370, condition: 'new', retailer: 'aaawave', retailer_name: 'AAAWave', title: 'RTX 5060 8GB', url: 'https://aaawave.com/products/rtx5060' },
  ];

  const drops = selectTopDeals({ storage, gpu }, { scope: 'drops', limit: 5 });
  assert.equal(drops[0].item.id, 's1');
  assert.equal(drops[0].dropAmt, 49);

  const rss = buildRssXml(
    { storage, gpu },
    { scope: 'all', affiliateConfig: { amazonTag: 'diskprices0e6-20' }, generatedAt: '2026-12-14T09:00:00Z' }
  );
  assert.ok(rss.includes('<rss version="2.0"'));
  assert.ok(rss.includes('href="https://diskprices.app/rss.xml" rel="self"'));
  assert.ok(rss.includes('diskprices:s1:250'));
  assert.ok(rss.includes('tag=diskprices0e6-20'));
  assert.ok(rss.includes('-$49.00'));

  const jf = buildJsonFeed(
    { storage, gpu },
    { scope: 'all', affiliateConfig: { amazonTag: 'diskprices0e6-20' }, generatedAt: '2026-12-14T09:00:00Z' }
  );
  assert.equal(jf.version, 'https://jsonfeed.org/version/1.1');
  assert.ok(jf.items.length >= 2);
  assert.equal(jf.items[0].id, 'diskprices:s1:250');

  // Filter-scoped RSS excludes snapshots by default and applies filter params
  const withSnap = [
    ...storage,
    { ...storage[0], id: 'amazon:snap1', retailer: 'amazon', retailer_name: 'Amazon', is_snapshot: 1, total_price: 150, price_per_tb: 10.71 },
  ];
  const filtered = filterCatalogItems(withSnap, 'storage', new URLSearchParams('min_cap=12&drops=1'));
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 's1');
  const filteredXml = buildFilteredRssXml(withSnap, {
    category: 'storage',
    params: new URLSearchParams('c=storage&min_cap=12&drops=1'),
    host: 'diskprices.app',
    affiliateConfig: { amazonTag: 'diskprices0e6-20' },
    generatedAt: '2026-12-14T09:00:00Z',
  });
  assert.ok(filteredXml.includes('diskprices:s1:250'));
  assert.ok(!filteredXml.includes('amazon:snap1'));

  const seoCache = buildSeoCacheDoc({ storage, ram: [], cpu: [], gpu }, { totalCatalogCount: 5, retailerCount: 2 });
  assert.equal(seoCache.totalCatalogCount, 5);
  assert.ok(seoCache.routes['/']?.title.includes('diskprices.app'));
  assert.ok(seoCache.routes['/gpus']?.title.includes('$18.00/G3D'));
  assert.equal(seoCache.routes['/ram']?.canonicalUrl, 'https://ramprices.app/');
  assert.equal(seoCache.routes['/cpus']?.canonicalUrl, 'https://cpuprices.app/');
});

test('injectSeoIntoHtml preserves $ tokens literally and RSS/JSON-LD reject non-HTTP(S) URLs', () => {
  const sampleHtml = [
    '<html><head>',
    '<title>Old</title>',
    '<meta name="description" content="Old">',
    '<link rel="canonical" href="https://diskprices.app/">',
    '<meta property="og:title" content="Old">',
    '<meta property="og:description" content="Old">',
    '<meta property="og:url" content="https://diskprices.app/">',
    '<meta property="og:image" content="https://diskprices.app/og-card.png">',
    '<meta property="og:image:alt" content="Old">',
    '<meta name="twitter:title" content="Old">',
    '<meta name="twitter:description" content="Old">',
    '<meta name="twitter:image" content="https://diskprices.app/og-card.png">',
    '<meta name="twitter:image:alt" content="Old">',
    '<script id="ld-json" type="application/ld+json">{}</script>',
    '</head><body>MARKER_BODY</body></html>',
  ].join('\n');

  const out = injectSeoIntoHtml(sampleHtml, {
    title: "Drive $$200 $' $&",
    description: "Deal $' $& $$",
    canonicalUrl: 'https://diskprices.app/',
    ogImageUrl: 'https://diskprices.app/og-card.png',
    ogAlt: "alt $'",
    jsonLd: { name: "Test $$200 $' $&" },
  });
  assert.equal(out.split('MARKER_BODY').length - 1, 1);
  assert.ok(out.includes("<title>Drive $$200 $' $&amp;</title>"));

  const badListing = {
    id: 'bad:1',
    category: 'storage',
    disk_type: 'internal_hdd',
    capacity_gb: 14000,
    total_price: 100,
    prev_price: 150,
    price_per_gb: 0.007,
    price_per_tb: 7.14,
    condition: 'used',
    retailer: 'unknown',
    retailer_name: 'Unknown',
    title: 'Test Drive 14TB',
    url: 'javascript:alert(1)',
  };

  const seo = buildRouteSeoMetadata(resolveSeoRoute('/storage'), { items: [badListing] });
  const offer = seo.jsonLd['@graph'][1].mainEntity.itemListElement[0].item.offers;
  assert.equal(offer.url, undefined);

  const rss = buildRssXml({ storage: [badListing] }, { scope: 'storage', generatedAt: '2026-12-14T09:00:00Z' });
  assert.ok(!rss.includes('javascript:'));
  assert.ok(rss.includes('<link>https://diskprices.app/</link>'));
});
