import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AFFILIATE_CONFIG,
  buildAdoramaAffiliateUrl,
  buildAmazonAffiliateUrl,
  buildAmazonSpotlightLinks,
  buildBestBuyAffiliateUrl,
  buildBhAffiliateUrl,
  buildEbayAffiliateUrl,
  buildItemSearchQuery,
  buildNeweggAffiliateUrl,
  buildRetailerCheckLinks,
  buildToolbarJumpLinks,
  buildWalmartAffiliateUrl,
  decorateOutboundListingUrl,
  extractPublicAffiliateConfig,
  isTrustedHttpsOrigin,
  isTrustedHttpsSite,
  tagAmazonInputUrl,
} from '../public/affiliate.mjs';
import { normalizeBestBuyItem } from '../src/adapters/bestbuy.mjs';
import { normalizeAmazonItem } from '../src/adapters/amazon.mjs';
import { normalizeEbayItem } from '../src/adapters/ebay.mjs';

test('isTrustedHttpsSite rejects spoofed subdomains and HTTP downgrades', () => {
  assert.equal(isTrustedHttpsSite('https://www.bestbuy.com/site/pdp/123.p', 'https://www.bestbuy.com', 'bestbuy.com'), true);
  assert.equal(isTrustedHttpsSite('https://api.bestbuy.com/click/abc/123/pdp', 'https://www.bestbuy.com', 'bestbuy.com'), true);
  assert.equal(isTrustedHttpsSite('http://www.bestbuy.com/site/pdp/123.p', 'https://www.bestbuy.com', 'bestbuy.com'), false);
  assert.equal(isTrustedHttpsSite('https://www.bestbuy.com.attacker.example/p', 'https://www.bestbuy.com', 'bestbuy.com'), false);
  assert.equal(isTrustedHttpsSite('javascript:alert(1)', 'https://www.bestbuy.com', 'bestbuy.com'), false);
  assert.equal(isTrustedHttpsSite('data:text/html,hi', 'https://www.bestbuy.com', 'bestbuy.com'), false);
});

test('buildAmazonAffiliateUrl enforces diskprices0e6-20 tag on Amazon HTTPS URLs only', () => {
  const res = buildAmazonAffiliateUrl('https://www.amazon.com/s?k=18TB+HDD', DEFAULT_AFFILIATE_CONFIG);
  assert.equal(res.sponsored, true);
  assert.equal(new URL(res.url).searchParams.get('tag'), 'diskprices0e6-20');

  const spoof = buildAmazonAffiliateUrl('https://www.amazon.com.evil.test/dp/B001', DEFAULT_AFFILIATE_CONFIG);
  assert.equal(spoof.sponsored, false);
  assert.equal(spoof.url, 'https://www.amazon.com.evil.test/dp/B001');
});

test('buildBestBuyAffiliateUrl supports Impact base URL, Partner ID, and Best Buy click URLs', () => {
  const plain = buildBestBuyAffiliateUrl('https://www.bestbuy.com/site/searchpage.jsp?st=NVMe', {});
  assert.equal(plain.sponsored, false);
  assert.equal(plain.url, 'https://www.bestbuy.com/site/searchpage.jsp?st=NVMe');

  const viaPartner = buildBestBuyAffiliateUrl(
    'https://www.bestbuy.com/site/samsung-990-pro/6523595.p',
    { bestbuyImpactPartnerId: '1234567' },
    { subId: 'dp-row-storage', sku: '6523595' }
  );
  assert.equal(viaPartner.sponsored, true);
  const parsedPartner = new URL(viaPartner.url);
  assert.equal(parsedPartner.origin, 'https://bestbuy.7tiv.net');
  assert.equal(parsedPartner.pathname, '/c/1234567/633495/10014');
  assert.equal(parsedPartner.searchParams.get('u'), 'https://www.bestbuy.com/site/samsung-990-pro/6523595.p');
  assert.equal(parsedPartner.searchParams.get('subId1'), 'dp-row-storage');
  assert.equal(parsedPartner.searchParams.get('prodsku'), '6523595');

  const viaBase = buildBestBuyAffiliateUrl(
    'https://www.bestbuy.com/site/searchpage.jsp?st=DDR5',
    { bestbuyImpactUrl: 'https://bestbuy.7tiv.net/c/999999/614286/10014' },
    { subId: 'dp-toolbar-ram' }
  );
  assert.equal(viaBase.sponsored, true);
  assert.ok(viaBase.url.startsWith('https://bestbuy.7tiv.net/c/999999/614286/10014?'));

  // Reject untrusted Impact base URL
  const badBase = buildBestBuyAffiliateUrl(
    'https://www.bestbuy.com/site/searchpage.jsp?st=DDR5',
    { bestbuyImpactUrl: 'https://evil.example/redirect' }
  );
  assert.equal(badBase.sponsored, false);

  // Preserve Best Buy API native affiliateUrl click links
  const apiClick = buildBestBuyAffiliateUrl('https://api.bestbuy.com/click/5592e2b895800000/6523595/pdp', {});
  assert.equal(apiClick.sponsored, true);
  assert.equal(apiClick.url, 'https://api.bestbuy.com/click/5592e2b895800000/6523595/pdp');
});

test('buildEbayAffiliateUrl appends EPN parameters when campaignId is configured', () => {
  const unset = buildEbayAffiliateUrl('https://www.ebay.com/sch/i.html?_nkw=18TB', {});
  assert.equal(unset.sponsored, false);

  const tagged = buildEbayAffiliateUrl(
    'https://www.ebay.com/sch/i.html?_nkw=18TB',
    { ebayCampaignId: '5339000123' },
    { customId: 'dp-toolbar-storage' }
  );
  assert.equal(tagged.sponsored, true);
  const u = new URL(tagged.url);
  assert.equal(u.searchParams.get('campid'), '5339000123');
  assert.equal(u.searchParams.get('mkevt'), '1');
  assert.equal(u.searchParams.get('mkcid'), '1');
  assert.equal(u.searchParams.get('mkrid'), '711-53200-19255-0');
  assert.equal(u.searchParams.get('customid'), 'dp-toolbar-storage');
});

test('buildItemSearchQuery strips retailer SKU suffixes and internal store codes', () => {
  assert.equal(
    buildItemSearchQuery({
      category: 'storage',
      brand: 'Seagate',
      sku: 'ST14000NM0408-HP_SR',
      capacity_gb: 14000,
      title: 'HP/Seagate Exos X14 ST14000NM0408 14TB SATA',
    }, 'storage'),
    'Seagate ST14000NM0408 14TB'
  );

  // Internal multi-underscore store SKU falls back to clean specs
  const wpQuery = buildItemSearchQuery({
    category: 'storage',
    brand: 'Water Panther',
    sku: 'SWP_14TBSAS35_DAS_MR_CR_12G_2',
    capacity_gb: 14000,
    disk_type: 'internal_sas',
    interface: 'SAS',
    technology: 'HDD',
    title: 'Refurbished: WP Arsenal 14TB SAS 12Gb/s 7200RPM 3.5" DAS HDD',
  }, 'storage');
  assert.equal(wpQuery.includes('SWP_'), false);
  assert.ok(wpQuery.includes('14TB'));
  assert.ok(wpQuery.includes('SAS'));

  // CPU uses normalized cpu_model
  assert.equal(
    buildItemSearchQuery({ category: 'cpu', cpu_model: 'AMD Ryzen 7 9800X3D', title: 'AMD Ryzen 7 9800X3D 8-Core AM5' }, 'cpu'),
    'AMD Ryzen 7 9800X3D'
  );
});

test('normalizeBestBuyItem, normalizeAmazonItem, and normalizeEbayItem apply affiliate tracking', () => {
  const bb = normalizeBestBuyItem(
    {
      sku: 6523595,
      name: 'Samsung 990 PRO 2TB Internal SSD PCIe Gen 4x4 NVMe',
      salePrice: 159.99,
      url: 'https://www.bestbuy.com/site/samsung-990-pro/6523595.p',
      manufacturer: 'Samsung',
      modelNumber: 'MZ-V9P2T0B/AM',
      onlineAvailability: true,
    },
    { category: 'storage', affiliateConfig: { bestbuyImpactPartnerId: '5551234' } }
  );
  assert.ok(bb);
  assert.equal(bb.retailer, 'bestbuy');
  assert.ok(bb.url.startsWith('https://bestbuy.7tiv.net/c/5551234/633495/10014?'));

  const amz = normalizeAmazonItem(
    {
      asin: 'B0BHJJ9Y77',
      detailPageURL: 'https://www.amazon.com/dp/B0BHJJ9Y77',
      itemInfo: {
        title: { displayValue: 'Samsung 990 PRO 2TB PCIe 4.0 NVMe M.2 Internal SSD' },
        byLineInfo: { brand: { displayValue: 'Samsung' } },
      },
      offersV2: { listings: [{ price: { money: { amount: 159.99, currency: 'USD' } } }] },
    },
    { category: 'storage', partnerTag: 'diskprices0e6-20' }
  );
  assert.ok(amz);
  assert.equal(new URL(amz.url).searchParams.get('tag'), 'diskprices0e6-20');

  const eb = normalizeEbayItem(
    {
      itemId: 'v1|123456|0',
      title: 'WD Ultrastar DC HC550 18TB SATA 3.5" Internal Hard Drive',
      price: { value: '189.99', currency: 'USD' },
      itemWebUrl: 'https://www.ebay.com/itm/123456',
      condition: 'Seller refurbished',
      buyingOptions: ['FIXED_PRICE'],
    },
    { category: 'storage', campaignId: '5339000123' }
  );
  assert.ok(eb);
  assert.equal(new URL(eb.url).searchParams.get('campid'), '5339000123');
});

test('buildRetailerCheckLinks & buildToolbarJumpLinks emit compliant PCPartPicker store links', () => {
  const cfg = {
    amazonTag: 'diskprices0e6-20',
    bestbuyImpactPartnerId: '7778888',
    rakutenSiteId: 'AbCdEf12345',
    walmartImpactUrl: 'https://goto.walmart.com/c/123456/565706/9383',
    adoramaImpactUrl: 'https://adorama.rfvk.net/c/123456/51926/1036',
    bhBi: '1234',
    bhKbid: '56789',
    ebayCampaignId: '5339000123',
  };

  const rowLinks = buildRetailerCheckLinks(
    {
      retailer: 'serverpartdeals',
      brand: 'Western Digital',
      sku: 'WUH721818ALE6L4_SR',
      capacity_gb: 18000,
      title: 'Western Digital Ultrastar DC HC550 18TB SATA',
    },
    'storage',
    cfg,
    { placement: 'row' }
  );
  assert.deepEqual(rowLinks.map((l) => l.id), ['amazon', 'newegg', 'bestbuy']);
  assert.equal(rowLinks[0].sponsored, true);
  assert.equal(new URL(rowLinks[0].url).searchParams.get('tag'), 'diskprices0e6-20');
  assert.equal(rowLinks[1].sponsored, true);
  assert.equal(new URL(rowLinks[1].url).origin, 'https://click.linksynergy.com');
  assert.equal(new URL(rowLinks[1].url).searchParams.get('mid'), '44583');
  assert.equal(rowLinks[2].sponsored, true);
  assert.ok(rowLinks[2].url.startsWith('https://bestbuy.7tiv.net/c/7778888/'));

  const compareLinks = buildRetailerCheckLinks(
    { retailer: 'newegg', cpu_model: 'AMD Ryzen 7 9800X3D', title: 'AMD Ryzen 7 9800X3D 8-Core' },
    'cpu',
    cfg,
    { placement: 'compare' }
  );
  // Skips the item's own retailer (newegg) and includes all remaining 7 US stores
  assert.deepEqual(compareLinks.map((l) => l.id), [
    'amazon',
    'bestbuy',
    'bhphoto',
    'adorama',
    'walmart',
    'microcenter',
    'ebay',
  ]);
  const bhLink = compareLinks.find((l) => l.id === 'bhphoto');
  assert.equal(bhLink.sponsored, true);
  assert.equal(new URL(bhLink.url).searchParams.get('BI'), '1234');
  assert.equal(new URL(bhLink.url).searchParams.get('KBID'), '56789');

  const jumps = buildToolbarJumpLinks({ category: 'cpu', query: 'Ryzen 7 9800X3D' }, cfg);
  assert.equal(jumps.amazon.sponsored, true);
  assert.equal(jumps.newegg.sponsored, true);
  assert.equal(jumps.bestbuy.sponsored, true);
  assert.equal(jumps.bh.sponsored, true);
  assert.equal(jumps.adorama.sponsored, true);
  assert.equal(jumps.walmart.sponsored, true);
  assert.equal(jumps.microcenter.sponsored, false);
  assert.ok(jumps.microcenter.url.startsWith('https://www.microcenter.com/search/search_results.aspx?'));
  assert.equal(jumps.ebay.sponsored, true);

  const dec = decorateOutboundListingUrl(
    { retailer: 'bestbuy', category: 'cpu', sku: '6590000', url: 'https://www.bestbuy.com/site/amd/6590000.p' },
    { bestbuyImpactPartnerId: '7778888' }
  );
  assert.equal(dec.sponsored, true);
});

test('Newegg, Walmart, Adorama, and B&H affiliate builders enforce exact origin and site safety', () => {
  // Exact origin distinguishes www.walmart.com from goto.walmart.com
  assert.equal(isTrustedHttpsOrigin('https://goto.walmart.com/c/1/2/3', 'https://goto.walmart.com'), true);
  assert.equal(isTrustedHttpsOrigin('https://www.walmart.com/ip/123', 'https://goto.walmart.com'), false);

  // Unconfigured Walmart/Adorama/Newegg/B&H return clean non-sponsored URLs
  assert.equal(buildWalmartAffiliateUrl('https://www.walmart.com/ip/12345', {}).sponsored, false);
  assert.equal(buildAdoramaAffiliateUrl('https://www.adorama.com/amd9800x3d.html', {}).sponsored, false);
  assert.equal(buildNeweggAffiliateUrl('https://www.newegg.com/p/N82E16819113877', {}).sponsored, false);
  assert.equal(buildBhAffiliateUrl('https://www.bhphotovideo.com/c/product/1857198-REG', {}).sponsored, false);

  // Configured Newegg wraps via Rakuten click.linksynergy.com
  const ne = buildNeweggAffiliateUrl(
    'https://www.newegg.com/p/N82E16819113877',
    { rakutenSiteId: 'PubSite123', neweggMid: '44583' },
    { subId: 'dp-row-cpu' }
  );
  assert.equal(ne.sponsored, true);
  const neUrl = new URL(ne.url);
  assert.equal(neUrl.origin, 'https://click.linksynergy.com');
  assert.equal(neUrl.searchParams.get('id'), 'PubSite123');
  assert.equal(neUrl.searchParams.get('mid'), '44583');
  assert.equal(neUrl.searchParams.get('murl'), 'https://www.newegg.com/p/N82E16819113877');
  assert.equal(neUrl.searchParams.get('u1'), 'dp-row-cpu');

  // Existing Rakuten API <linkurl> passes through with subId
  const rakutenDirect = buildNeweggAffiliateUrl(
    'https://click.linksynergy.com/link?id=PubSite123&offerid=999&type=15&murl=https%3A%2F%2Fwww.newegg.com%2Fp%2F1',
    {},
    { subId: 'dp-listing-cpu' }
  );
  assert.equal(rakutenDirect.sponsored, true);
  assert.equal(new URL(rakutenDirect.url).searchParams.get('u1'), 'dp-listing-cpu');

  // Spoofed merchant URLs and untrusted Impact base URLs are rejected
  assert.equal(
    buildNeweggAffiliateUrl('https://www.newegg.com.attacker.test/p/1', { rakutenSiteId: 'PubSite123' }).sponsored,
    false
  );
  assert.equal(
    buildWalmartAffiliateUrl('https://www.walmart.com/ip/1', { walmartImpactUrl: 'https://evil.example/c/1/2/3' }).sponsored,
    false
  );
  assert.equal(
    buildAdoramaAffiliateUrl('https://www.adorama.com/p/1', { adoramaImpactUrl: 'https://evil.example/c/1/2/3' }).sponsored,
    false
  );
  assert.equal(
    buildBhAffiliateUrl('https://www.bhphotovideo.com.attacker.test/c/search', { bhBi: '1234', bhKbid: '5678' }).sponsored,
    false
  );

  // Public env extraction exposes only non-secret tracking IDs
  const pub = extractPublicAffiliateConfig({
    RAKUTEN_CLIENT_SECRET: 'super-secret',
    IMPACT_AUTH_TOKEN: 'super-secret-token',
    RAKUTEN_SITE_ID: 'PubSite123',
    WALMART_IMPACT_BASE_URL: 'https://goto.walmart.com/c/111/222/333',
    ADORAMA_IMPACT_BASE_URL: 'https://adorama.rfvk.net/c/111/222/333',
    BH_BI: '9999',
    BH_KBID: '88888',
  });
  assert.equal(pub.rakutenSiteId, 'PubSite123');
  assert.equal(pub.walmartImpactUrl, 'https://goto.walmart.com/c/111/222/333');
  assert.equal(pub.adoramaImpactUrl, 'https://adorama.rfvk.net/c/111/222/333');
  assert.equal(pub.bhBi, '9999');
  assert.equal(pub.bhKbid, '88888');
  assert.equal('RAKUTEN_CLIENT_SECRET' in pub, false);
  assert.equal('IMPACT_AUTH_TOKEN' in pub, false);
});

test('buildAmazonSpotlightLinks emits tagged ASIN links with verified static prices', () => {
  const storagePicks = buildAmazonSpotlightLinks('storage');
  assert.equal(storagePicks.length, 6);
  assert.equal(storagePicks.filter((p) => p.kind === 'HDD').length, 3);
  assert.equal(storagePicks.filter((p) => p.kind === 'SSD').length, 3);

  const ramPicks = buildAmazonSpotlightLinks('ram');
  assert.equal(ramPicks.length, 3);
  assert.equal(ramPicks.filter((p) => p.kind === 'RAM').length, 3);

  assert.deepEqual(buildAmazonSpotlightLinks('cpu'), []);
  assert.deepEqual(buildAmazonSpotlightLinks('gpu'), []);

  for (const pick of [...storagePicks, ...ramPicks]) {
    const parsed = new URL(pick.url);
    assert.equal(parsed.origin, 'https://www.amazon.com');
    assert.equal(parsed.pathname, `/dp/${pick.asin}`);
    assert.equal(parsed.searchParams.get('tag'), 'diskprices0e6-20');
    assert.equal(pick.sponsored, true);
    assert.equal(typeof pick.price, 'number');
    assert.ok(pick.price > 0);
    assert.match(pick.unitPrice, /^\$\d+\.\d{2}\/(TB|GB)$/);
    assert.ok(pick.checkedAt.length > 0);
    assert.equal(pick.url.includes('synack'), false);
  }
});

test('tagAmazonInputUrl normalizes Amazon product/search URLs and rejects non-Amazon hosts', () => {
  const dp = tagAmazonInputUrl('https://www.amazon.com/Some-Drive/dp/b01airp8wy/ref=sr_1_1?tag=other-20&qid=123');
  assert.equal(dp.ok, true);
  assert.equal(dp.url, 'https://www.amazon.com/dp/B01AIRP8WY?tag=diskprices0e6-20');
  assert.equal(dp.asin, 'B01AIRP8WY');

  const bare = tagAmazonInputUrl('amazon.com/s?k=18tb+hdd');
  assert.equal(bare.ok, true);
  assert.equal(new URL(bare.url).searchParams.get('tag'), 'diskprices0e6-20');
  assert.equal(new URL(bare.url).searchParams.get('k'), '18tb hdd');

  const bad = tagAmazonInputUrl('https://example.com/dp/B01AIRP8WY');
  assert.equal(bad.ok, false);

  const spoof = tagAmazonInputUrl('https://amazon.com.evil.test/dp/B01AIRP8WY');
  assert.equal(spoof.ok, false);
});
