import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, replaceRetailerListings, upsertSource } from '../src/db.mjs';
import { createAppServer } from '../src/server.mjs';
import { parseStorageListing } from '../src/parsers/storage.mjs';
import { parseRamListing } from '../src/parsers/ram.mjs';

test('HTTP server serves UI, listings API, and sources API', async () => {
  const db = openDb(':memory:');
  const drive = parseStorageListing({
    retailer: 'serverpartdeals',
    retailerName: 'ServerPartDeals',
    externalId: 'drv-1',
    title: 'Seagate Exos 20TB 7.2K RPM SATA 3.5in Recertified Hard Drive',
    price: 260,
    url: 'https://serverpartdeals.com/products/exos-20tb',
  });
  const ram = parseRamListing({
    retailer: 'timetec',
    retailerName: 'Timetec',
    externalId: 'ram-1',
    title: 'Timetec 64GB (2x32GB) DDR5 6000MT/s CL30 Desktop UDIMM Memory',
    price: 170,
    url: 'https://timetecinc.com/products/64gb-ddr5',
  });

  replaceRetailerListings(db, 'serverpartdeals', [drive]);
  replaceRetailerListings(db, 'timetec', [ram]);
  upsertSource(db, {
    slug: 'serverpartdeals',
    name: 'ServerPartDeals',
    kind: 'storefront_json',
    configured: true,
    status: 'ok',
    item_count: 1,
    storage_count: 1,
  });
  upsertSource(db, {
    slug: 'ebay',
    name: 'eBay',
    kind: 'official_api',
    configured: false,
    status: 'needs_key',
    requires_keys: 'EBAY_CLIENT_ID,EBAY_CLIENT_SECRET',
  });

  const { server } = createAppServer({ db });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /<span>Storage<\/span>/);
    assert.match(html, /<span>RAM<\/span>/);

    const storageRes = await fetch(`${base}/api/listings?category=storage`);
    assert.equal(storageRes.status, 200);
    const storageJson = await storageRes.json();
    assert.equal(storageJson.count, 1);
    assert.equal(storageJson.items[0].price_per_tb, 13);

    const ramRes = await fetch(`${base}/api/listings?category=ram`);
    assert.equal(ramRes.status, 200);
    const ramJson = await ramRes.json();
    assert.equal(ramJson.count, 1);
    assert.equal(ramJson.items[0].ram_type, 'ddr5');

    const sourcesRes = await fetch(`${base}/api/sources`);
    assert.equal(sourcesRes.status, 200);
    const sourcesJson = await sourcesRes.json();
    assert.equal(sourcesJson.sources.length, 1);
    assert.equal(sourcesJson.sources[0].slug, 'serverpartdeals');
    assert.equal('requires_keys' in sourcesJson.sources[0], false);

    // Path traversal blocked
    const badRes = await fetch(`${base}/..%2Fpackage.json`);
    assert.ok(badRes.status === 403 || badRes.status === 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
});
