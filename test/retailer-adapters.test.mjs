import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNeweggAdapter,
  decodeXmlEntities,
  normalizeRakutenItem,
  parseRakutenXml,
} from '../src/adapters/rakuten.mjs';
import {
  IMPACT_RETAILERS,
  createImpactAdapters,
  normalizeImpactItem,
} from '../src/adapters/impact.mjs';
import { getAllAdapters } from '../src/adapters/index.mjs';
import { normalizeTechMikeProduct } from '../src/adapters/techmikeny.mjs';
import { parseBigCommerceCards } from '../src/adapters/bigcommerce.mjs';

test('decodeXmlEntities decodes XML entities and CDATA sections', () => {
  assert.equal(decodeXmlEntities('<![CDATA[WD &amp; Seagate 18TB &quot;Exos&quot;]]>'), 'WD & Seagate 18TB "Exos"');
  assert.equal(decodeXmlEntities('3.5&#34; SATA &#x26; SAS'), '3.5" SATA & SAS');
});

test('parseRakutenXml & normalizeRakutenItem parse Newegg CPU, GPU, RAM, and Storage feeds', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<result>
  <TotalMatches>4</TotalMatches>
  <item>
    <mid>44583</mid>
    <merchantname>Newegg.com</merchantname>
    <linkid>10000001</linkid>
    <sku>N82E16819113877</sku>
    <productname><![CDATA[AMD Ryzen 7 9800X3D 4.7 GHz 8-Core AM5 Desktop Processor 100-100001084WOF]]></productname>
    <category><primary>Computer Hardware</primary><secondary>CPUs / Processors</secondary></category>
    <price currency="USD">479.00</price>
    <saleprice currency="USD">449.99</saleprice>
    <upccode>730143315289</upccode>
    <linkurl>https://click.linksynergy.com/link?id=SITE123&amp;offerid=12345&amp;type=15&amp;murl=https%3A%2F%2Fwww.newegg.com%2Fp%2FN82E16819113877</linkurl>
    <description><short>8-Core 16-Thread Socket AM5 120W Desktop Processor</short></description>
  </item>
  <item>
    <mid>44583</mid>
    <merchantname>Newegg.com</merchantname>
    <linkid>10000002</linkid>
    <sku>N82E16814126710</sku>
    <productname>ASUS TUF Gaming NVIDIA GeForce RTX 5070 Ti 16GB GDDR7 Graphics Card</productname>
    <category><primary>Computer Hardware</primary><secondary>Video Cards</secondary></category>
    <price currency="USD">749.99</price>
    <saleprice currency="USD">0.00</saleprice>
    <linkurl>https://click.linksynergy.com/link?id=SITE123&amp;offerid=12346&amp;type=15</linkurl>
  </item>
  <item>
    <mid>44583</mid>
    <merchantname>Newegg.com</merchantname>
    <linkid>10000003</linkid>
    <sku>N82E16820374427</sku>
    <productname>G.SKILL Flare X5 64GB (2 x 32GB) DDR5 6000 CL30 Desktop Memory</productname>
    <price currency="USD">184.99</price>
    <saleprice currency="USD">0.00</saleprice>
    <linkurl>https://click.linksynergy.com/link?id=SITE123&amp;offerid=12347&amp;type=15</linkurl>
  </item>
  <item>
    <mid>44583</mid>
    <merchantname>Newegg.com</merchantname>
    <linkid>10000004</linkid>
    <sku>N82E16820147861</sku>
    <productname>SAMSUNG 990 PRO 4TB M.2 2280 PCIe Gen 4.0 x4 NVMe Internal SSD</productname>
    <price currency="USD">299.99</price>
    <saleprice currency="USD">279.99</saleprice>
    <linkurl>https://click.linksynergy.com/link?id=SITE123&amp;offerid=12348&amp;type=15</linkurl>
  </item>
</result>`;

  const rawItems = parseRakutenXml(xml);
  assert.equal(rawItems.length, 4);

  // CPU uses saleprice (449.99) over regular price (479.00)
  const cpu = normalizeRakutenItem(rawItems[0], { category: 'cpu' });
  assert.ok(cpu);
  assert.equal(cpu.retailer, 'newegg');
  assert.equal(cpu.retailer_name, 'Newegg');
  assert.equal(cpu.total_price, 449.99);
  assert.equal(cpu.cpu_socket, 'AM5');
  assert.match(cpu.cpu_model, /9800X3D/i);
  assert.ok(cpu.passmark_score > 30000);
  assert.ok(cpu.url.startsWith('https://click.linksynergy.com/link?'));
  assert.equal(new URL(cpu.url).searchParams.get('u1'), 'dp-listing-cpu');

  // GPU ignores saleprice="0.00" and falls back to regular price (749.99)
  const gpu = normalizeRakutenItem(rawItems[1], { category: 'gpu' });
  assert.ok(gpu);
  assert.equal(gpu.retailer, 'newegg');
  assert.equal(gpu.total_price, 749.99);
  assert.equal(gpu.vram_gb, 16);
  assert.ok(gpu.g3d_score > 20000);

  // RAM
  const ram = normalizeRakutenItem(rawItems[2], { category: 'ram' });
  assert.ok(ram);
  assert.equal(ram.retailer, 'newegg');
  assert.equal(ram.capacity_gb, 64);
  assert.equal(ram.ram_type, 'ddr5');
  assert.equal(ram.speed_mts, 6000);

  // Storage
  const ssd = normalizeRakutenItem(rawItems[3], { category: 'storage' });
  assert.ok(ssd);
  assert.equal(ssd.retailer, 'newegg');
  assert.equal(ssd.total_price, 279.99);
  assert.equal(ssd.capacity_gb, 4000);
  assert.equal(ssd.disk_type, 'm2_nvme');
});

test('normalizeImpactItem parses Walmart & Adorama items and rejects OutOfStock', () => {
  const walmartCpu = normalizeImpactItem(
    {
      Id: 'wm-9800x3d',
      CatalogItemId: '599887766',
      Name: 'AMD Ryzen 7 9800X3D 8-Core AM5 Desktop Processor',
      CurrentPrice: 469.0,
      OriginalPrice: 479.0,
      Currency: 'USD',
      Manufacturer: 'AMD',
      Condition: 'New',
      StockAvailability: 'InStock',
      Url: 'https://goto.walmart.com/c/12345/565706/9383?u=https%3A%2F%2Fwww.walmart.com%2Fip%2F599887766',
    },
    { category: 'cpu', retailerSlug: 'walmart', retailerName: 'Walmart' }
  );
  assert.ok(walmartCpu);
  assert.equal(walmartCpu.retailer, 'walmart');
  assert.equal(walmartCpu.retailer_name, 'Walmart');
  assert.equal(walmartCpu.total_price, 469);
  assert.equal(walmartCpu.cpu_socket, 'AM5');
  assert.equal(new URL(walmartCpu.url).searchParams.get('subId1'), 'dp-listing-cpu');

  const adoramaSsd = normalizeImpactItem(
    {
      CatalogItemId: 'WD18TB-EX',
      Name: 'Western Digital 18TB WD Red Pro NAS 3.5" SATA III Internal Hard Drive CMR',
      CurrentPrice: 329.99,
      Currency: 'USD',
      Manufacturer: 'Western Digital',
      StockAvailability: 'InStock',
      Url: 'https://www.adorama.com/wd181kfgx.html',
    },
    {
      category: 'storage',
      retailerSlug: 'adorama',
      retailerName: 'Adorama',
      affiliateConfig: { adoramaImpactUrl: 'https://adorama.rfvk.net/c/12345/51926/1036' },
    }
  );
  assert.ok(adoramaSsd);
  assert.equal(adoramaSsd.retailer, 'adorama');
  assert.equal(adoramaSsd.capacity_gb, 18000);
  assert.equal(adoramaSsd.recording_tech, 'CMR');
  assert.ok(adoramaSsd.url.startsWith('https://adorama.rfvk.net/c/12345/51926/1036?'));

  // OutOfStock item is skipped
  const oos = normalizeImpactItem(
    {
      CatalogItemId: 'OOS-1',
      Name: 'AMD Ryzen 7 9800X3D 8-Core AM5 Desktop Processor',
      CurrentPrice: 449.0,
      StockAvailability: 'OutOfStock',
      Url: 'https://www.walmart.com/ip/123',
    },
    { category: 'cpu', retailerSlug: 'walmart', retailerName: 'Walmart' }
  );
  assert.equal(oos, null);
});

test('Newegg and Impact adapters register cleanly in batch 3 without exposing unconfigured sources', () => {
  const emptyAdapters = getAllAdapters({});
  const newegg = emptyAdapters.find((a) => a.slug === 'newegg');
  const walmart = emptyAdapters.find((a) => a.slug === 'walmart');
  const adorama = emptyAdapters.find((a) => a.slug === 'adorama');
  const monoprice = emptyAdapters.find((a) => a.slug === 'monoprice');

  assert.ok(newegg && newegg.batch === 3 && !newegg.isConfigured());
  assert.ok(walmart && walmart.batch === 3 && !walmart.isConfigured());
  assert.ok(adorama && adorama.batch === 3 && !adorama.isConfigured());
  assert.ok(monoprice && monoprice.batch === 3 && !monoprice.isConfigured());

  const configuredNewegg = createNeweggAdapter({ RAKUTEN_CLIENT_ID: 'id', RAKUTEN_CLIENT_SECRET: 'sec' });
  assert.equal(configuredNewegg.isConfigured(), true);

  const configuredImpact = createImpactAdapters({ IMPACT_ACCOUNT_SID: 'IR123', IMPACT_AUTH_TOKEN: 'tok' });
  assert.equal(configuredImpact.length, IMPACT_RETAILERS.length);
  assert.equal(configuredImpact.every((a) => a.isConfigured()), true);
});

test('TechMikeNY Agent API and BigCommerce (PCSP / Unix Surplus) parsers normalize GPUs and CPUs cleanly', () => {
  const tmGpu = normalizeTechMikeProduct(
    {
      handle: 'nvidia-tesla-t4-16gb',
      title: 'Nvidia Tesla T4 16GB GDDR6 70W PCIe 3.0 x16 HHHL Single-Slot GPU',
      description: 'vRAM Capacity: 16GB',
      productType: 'Video Graphics Adapter',
      url: 'https://techmikeny.com/products/nvidia-tesla-t4-16gb',
      available: true,
      price: { amount: '899.95', currency: 'USD' },
      image: { url: 'https://cdn.shopify.com/s/files/1/0006/t4.jpg' },
      warranty: { years: 1 },
      variants: [{ sku: 'TESLA_T4', available: true, price: { amount: '899.95' } }],
    },
    { category: 'gpu' }
  );
  assert.ok(tmGpu);
  assert.equal(tmGpu.retailer, 'techmikeny');
  assert.equal(tmGpu.gpu_model, 'NVIDIA Tesla T4');
  assert.equal(tmGpu.vram_gb, 16);
  assert.equal(tmGpu.fp16_tflops, 65);
  assert.equal(tmGpu.tensor_gen, 2);
  assert.equal(tmGpu.warranty, '1 yr');
  assert.ok(tmGpu.image_url.includes('width=400'));

  const tmCpu = normalizeTechMikeProduct(
    {
      handle: 'xeon-e5-2680-v3',
      title: 'SR1XP Intel Xeon E5-2680 V3 2.50Ghz 12-Core 120W Haswell Processor LGA 2011',
      productType: 'Server Processors',
      url: 'https://techmikeny.com/products/xeon-e5-2680-v3',
      available: true,
      price: { amount: '4.95', currency: 'USD' },
      variants: [{ sku: 'SR1XP', available: true }],
    },
    { category: 'cpu' }
  );
  assert.ok(tmCpu);
  assert.equal(tmCpu.cpu_model, 'Xeon E5-2680 v3');
  assert.equal(tmCpu.cpu_cores, 12);

  const sampleBcHtml = `
    <article class="card pcsp-snippet" data-entity-id="1823405" data-sku="HGP0F" data-name="Dell - NVIDIA RTX A4000 - 16GB GDDR6 Graphics Card - Used (HGP0F)" data-product-brand="Dell" data-product-price="1009.79">
      <figure><a href="https://pcserverandparts.com/dell-rtx-a4000/"><img src="https://cdn11.bigcommerce.com/a4000.jpg"></a></figure>
      <a href="/cart.php?action=add&product_id=1823405">Add to Cart</a>
    </article>
    <article class="card" data-entity-id="999" data-name="Sold Out GPU" data-product-price="500">
      <a href="/sold-out/"><img src="https://cdn11.bigcommerce.com/x.jpg"></a>
      <span>Out of Stock</span>
    </article>
  `;
  const cards = parseBigCommerceCards(sampleBcHtml, { host: 'pcserverandparts.com' });
  assert.equal(cards.length, 1);
  assert.equal(cards[0].externalId, '1823405');
  assert.equal(cards[0].price, 1009.79);
  assert.equal(cards[0].imageUrl, 'https://cdn11.bigcommerce.com/a4000.jpg');

  const all = getAllAdapters({});
  for (const [slug, expectedBatch] of [['techmikeny', 2], ['pcserverandparts', 2], ['unixsurplus', 3]]) {
    const adapter = all.find((a) => a.slug === slug);
    assert.ok(adapter && adapter.batch === expectedBatch && adapter.isConfigured(), `Expected batch-${expectedBatch} configured adapter: ${slug}`);
  }
});
