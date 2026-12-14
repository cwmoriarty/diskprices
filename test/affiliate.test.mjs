import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AFFILIATE_CONFIG,
  buildAmazonAffiliateUrl,
  buildBestBuyAffiliateUrl,
  buildEbayAffiliateUrl,
  buildItemSearchQuery,
  buildRetailerCheckLinks,
  buildToolbarJumpLinks,
  decorateOutboundListingUrl,
  isTrustedHttpsSite,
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

test('buildRetailerCheckLinks & buildToolbarJumpLinks emit compliant Amazon and Best Buy links', () => {
  const links = buildRetailerCheckLinks(
    {
      retailer: 'serverpartdeals',
      brand: 'Western Digital',
      sku: 'WUH721818ALE6L4_SR',
      capacity_gb: 18000,
      title: 'Western Digital Ultrastar DC HC550 18TB SATA',
    },
    'storage',
    { amazonTag: 'diskprices0e6-20', bestbuyImpactPartnerId: '7778888' },
    { placement: 'row' }
  );
  assert.equal(links.length, 2);
  assert.equal(links[0].id, 'amazon');
  assert.equal(links[0].sponsored, true);
  assert.equal(new URL(links[0].url).searchParams.get('tag'), 'diskprices0e6-20');
  assert.equal(links[1].id, 'bestbuy');
  assert.equal(links[1].sponsored, true);
  assert.ok(links[1].url.startsWith('https://bestbuy.7tiv.net/c/7778888/'));

  const jumps = buildToolbarJumpLinks(
    { category: 'ram', query: 'DDR5 64GB' },
    { amazonTag: 'diskprices0e6-20', bestbuyImpactPartnerId: '7778888', ebayCampaignId: '5339000123' }
  );
  assert.equal(jumps.amazon.sponsored, true);
  assert.equal(jumps.bestbuy.sponsored, true);
  assert.equal(jumps.ebay.sponsored, true);
  assert.equal(jumps.newegg.sponsored, false);

  const dec = decorateOutboundListingUrl(
    { retailer: 'bestbuy', category: 'cpu', sku: '6590000', url: 'https://www.bestbuy.com/site/amd/6590000.p' },
    { bestbuyImpactPartnerId: '7778888' }
  );
  assert.equal(dec.sponsored, true);
});
