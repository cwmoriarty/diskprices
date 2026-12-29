import test from 'node:test';
import assert from 'node:assert/strict';
import { extractStorageCapacityGb, parseStorageListing } from '../src/parsers/storage.mjs';
import { extractRamCapacity, parseRamListing } from '../src/parsers/ram.mjs';
import { parseCpuListing } from '../src/parsers/cpu.mjs';
import { parseGpuListing } from '../src/parsers/gpu.mjs';
import { sanitizeImageUrl } from '../src/parsers/common.mjs';
import { normalizeEbayItem } from '../src/adapters/ebay.mjs';
import { normalizeAmazonItem } from '../src/adapters/amazon.mjs';
import { normalizeBestBuyItem } from '../src/adapters/bestbuy.mjs';
import { openDb, queryListings, replaceRetailerListings } from '../src/db.mjs';

test('storage parser extracts enterprise HDD specs and normalizes $/TB', () => {
  const item = parseStorageListing({
    retailer: 'serverpartdeals',
    retailerName: 'ServerPartDeals',
    externalId: '1',
    title: 'Seagate Exos ST28000NM000C 28TB 7.2K RPM SATA 6Gb/s 512e CMR 3.5in Recertified Hard Drive',
    price: 420,
    url: 'https://serverpartdeals.com/products/exos-28tb',
  });
  assert.ok(item);
  assert.equal(item.capacity_gb, 28000);
  assert.equal(item.price_per_tb, 15);
  assert.equal(item.price_per_gb, 0.015);
  assert.equal(item.disk_type, 'internal_hdd');
  assert.equal(item.condition, 'recertified');
  assert.equal(item.brand, 'Seagate');
  assert.equal(item.rpm, 7200);
  assert.equal(item.recording_tech, 'CMR');
  assert.equal(item.warranty, '2 yrs');
});

test('storage parser rejects enclosures, docks, trays, and RAM', () => {
  const junkTitles = [
    'Helix Mag10 USB-C Portable Magnetic Enclosure for M.2 2242/2230 SSD Supports up to 8TB',
    'Dell 3.5" Hard Drive Tray Caddy Only for PowerEdge',
    'Sabrent USB-C Dual Bay Docking Station for 2.5/3.5 SATA Drives up to 20TB',
    'Corsair Vengeance 64GB (2x32GB) DDR5 6000MT/s CL30 Desktop Memory',
    'Fortis 12V, 13A 156W Power Adapter',
  ];
  for (const title of junkTitles) {
    const parsed = parseStorageListing({
      retailer: 'test',
      retailerName: 'Test',
      externalId: title,
      title,
      price: 49,
      url: 'https://example.com/x',
    });
    assert.equal(parsed, null, `Expected rejection for: ${title}`);
  }
});

test('storage parser handles multi-pack capacities and U.2 / M.2 NVMe / microSD', () => {
  assert.equal(extractStorageCapacityGb('WD Red Plus 16TB (2x8TB) NAS Hard Drive'), 16000);
  assert.equal(extractStorageCapacityGb('2x 4TB IronWolf NAS Hard Drive Bundle'), 8000);
  assert.equal(extractStorageCapacityGb('SanDisk 256GB 2-Pack microSDXC Card'), 512);

  const u2 = parseStorageListing({
    retailer: 'serverpartdeals',
    retailerName: 'ServerPartDeals',
    externalId: 'u2-1',
    title: 'WD Ultrastar DC SN200 3.2TB PCIe Gen 3.0 x4 U.2 NVMe 2.5in SSD',
    price: 320,
    url: 'https://example.com/u2',
  });
  assert.equal(u2.disk_type, 'u2');
  assert.equal(u2.capacity_gb, 3200);
  assert.equal(u2.price_per_tb, 100);

  const nvme = parseStorageListing({
    retailer: 'sabrent',
    retailerName: 'Sabrent',
    externalId: 'nvme-1',
    title: 'Sabrent Rocket 4 Plus 4TB M.2 2280 PCIe 4.0 NVMe Internal SSD 5-Year Warranty',
    price: 280,
    url: 'https://example.com/nvme',
  });
  assert.equal(nvme.disk_type, 'm2_nvme');
  assert.equal(nvme.interface, 'PCIe 4.0');
  assert.equal(nvme.warranty, '5 yrs');
});

test('RAM parser extracts kit configs, DDR generation, speed, CL, and ECC', () => {
  assert.deepEqual(extractRamCapacity('64GB (2x32GB) DDR5 6000MT/s CL30'), { totalGb: 64, modules: 2, moduleGb: 32 });
  assert.deepEqual(extractRamCapacity('1024GB (16x 64GB) DDR4 2666MHz ECC RDIMM'), { totalGb: 1024, modules: 16, moduleGb: 64 });
  assert.deepEqual(extractRamCapacity('128GB [64GBx2] ECC LR-DIMM'), { totalGb: 128, modules: 2, moduleGb: 64 });
  assert.deepEqual(extractRamCapacity('2x16GB DDR4-3200 SODIMM'), { totalGb: 32, modules: 2, moduleGb: 16 });

  const ddr5 = parseRamListing({
    retailer: 'siliconpower',
    retailerName: 'Silicon Power',
    externalId: 'r1',
    title: 'Silicon Power Zenith DDR5 6000MT/s CL30 64GB(2x32GB) Desktop Unbuffered DIMM',
    price: 160,
    url: 'https://example.com/ddr5',
  });
  assert.ok(ddr5);
  assert.equal(ddr5.ram_type, 'ddr5');
  assert.equal(ddr5.ram_form_factor, 'udimm');
  assert.equal(ddr5.ecc, 0);
  assert.equal(ddr5.capacity_gb, 64);
  assert.equal(ddr5.price_per_gb, 2.5);
  assert.equal(ddr5.speed_mts, 6000);
  assert.equal(ddr5.cas_latency, 30);
  assert.equal(ddr5.kit_label, '2×32 GB');

  const rdimm = parseRamListing({
    retailer: 'serverpartdeals',
    retailerName: 'ServerPartDeals',
    externalId: 'r2',
    title: 'Samsung M393A8G40AB2 64GB DDR4 2933MHz PC4-23400R RDIMM ECC Server RAM Refurbished',
    price: 96,
    url: 'https://example.com/rdimm',
  });
  assert.ok(rdimm);
  assert.equal(rdimm.ram_type, 'ddr4');
  assert.equal(rdimm.ram_form_factor, 'rdimm');
  assert.equal(rdimm.ecc, 1);
  assert.equal(rdimm.speed_mts, 2933);
  assert.equal(rdimm.price_per_gb, 1.5);
  assert.equal(rdimm.condition, 'refurbished');
});

test('eBay, Amazon Creators, and Best Buy adapters normalize payloads cleanly', () => {
  const ebayDrive = normalizeEbayItem(
    {
      itemId: 'v1|12345|0',
      title: 'HGST Ultrastar He12 12TB 3.5" SATA 7200RPM Enterprise Hard Drive',
      price: { value: '105.00', currency: 'USD' },
      shippingOptions: [{ shippingCost: { value: '15.00', currency: 'USD' } }],
      condition: 'Seller refurbished',
      buyingOptions: ['FIXED_PRICE', 'BEST_OFFER'],
      seller: { username: 'goharddrive', feedbackPercentage: '99.8' },
      itemWebUrl: 'https://www.ebay.com/itm/12345',
    },
    { category: 'storage', locale: 'us', currency: 'USD' }
  );
  assert.ok(ebayDrive);
  assert.equal(ebayDrive.retailer, 'ebay');
  assert.equal(ebayDrive.price, 105);
  assert.equal(ebayDrive.shipping, 15);
  assert.equal(ebayDrive.total_price, 120);
  assert.equal(ebayDrive.price_per_tb, 10);
  assert.equal(ebayDrive.buying_option, 'best_offer');
  assert.equal(ebayDrive.seller, 'goharddrive');

  const amazonRam = normalizeAmazonItem(
    {
      asin: 'B0TESTRAM1',
      detailPageURL: 'https://www.amazon.com/dp/B0TESTRAM1?tag=test-20',
      itemInfo: {
        title: { displayValue: 'Crucial 32GB (2x16GB) DDR5 5600MHz Laptop SODIMM Memory Kit' },
        byLineInfo: { brand: { displayValue: 'Crucial' } },
      },
      offersV2: {
        listings: [
          {
            price: { money: { amount: 80, currency: 'USD' } },
            condition: { value: 'New' },
            availability: { type: 'IN_STOCK' },
          },
        ],
      },
    },
    { category: 'ram', locale: 'us', currency: 'USD' }
  );
  assert.ok(amazonRam);
  assert.equal(amazonRam.retailer, 'amazon');
  assert.equal(amazonRam.ram_form_factor, 'sodimm');
  assert.equal(amazonRam.price_per_gb, 2.5);

  const bestBuySsd = normalizeBestBuyItem(
    {
      sku: 6512131,
      name: 'WD - BLACK SN850X 2TB Internal SSD PCIe Gen 4 x4 NVMe M.2',
      salePrice: 139.99,
      onlineAvailability: true,
      url: 'https://www.bestbuy.com/site/wd-sn850x/6512131.p',
      manufacturer: 'WD',
      modelNumber: 'WDS200T2X0E',
    },
    { category: 'storage' }
  );
  assert.ok(bestBuySsd);
  assert.equal(bestBuySsd.retailer, 'bestbuy');
  assert.equal(bestBuySsd.disk_type, 'm2_nvme');
  assert.equal(bestBuySsd.capacity_gb, 2000);
});

test('SQLite db stores and sorts listings by price_per_gb ascending', () => {
  const db = openDb(':memory:');
  const a = parseStorageListing({
    retailer: 'r1',
    retailerName: 'R1',
    externalId: 'expensive',
    title: 'WD Red Plus 4TB 3.5" SATA Hard Drive',
    price: 120,
    url: 'https://example.com/a',
  });
  const b = parseStorageListing({
    retailer: 'r1',
    retailerName: 'R1',
    externalId: 'cheap',
    title: 'Seagate Exos 16TB 3.5" SATA Hard Drive',
    price: 200,
    url: 'https://example.com/b',
  });
  replaceRetailerListings(db, 'r1', [a, b]);
  const rows = queryListings(db, { category: 'storage' });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].id, 'r1:cheap');
  assert.equal(rows[1].id, 'r1:expensive');
  assert.equal(rows[0].prev_price, null);

  // Price drop on next sync preserves prev_price
  const bDropped = { ...b, price: 180, total_price: 180, price_per_gb: 0.01125, price_per_tb: 11.25 };
  replaceRetailerListings(db, 'r1', [a, bDropped]);
  const updated = queryListings(db, { category: 'storage' });
  assert.equal(updated[0].id, 'r1:cheap');
  assert.equal(updated[0].total_price, 180);
  assert.equal(updated[0].prev_price, 200);

  // Unchanged price on subsequent sync keeps prev_price intact
  replaceRetailerListings(db, 'r1', [a, bDropped]);
  const stable = queryListings(db, { category: 'storage' });
  assert.equal(stable[0].prev_price, 200);
  db.close();
});

test('sanitizeImageUrl normalizes Shopify/HTTPS URLs, rejects unsafe schemes, and persists image_url across parsers & SQLite', () => {
  assert.equal(
    sanitizeImageUrl('https://cdn.shopify.com/s/files/1/001/products/drive.jpg?v=123'),
    'https://cdn.shopify.com/s/files/1/001/products/drive.jpg?v=123&width=400'
  );
  assert.equal(
    sanitizeImageUrl('https://cdn.shopify.com/s/files/1/001/products/drive.jpg?width=800'),
    'https://cdn.shopify.com/s/files/1/001/products/drive.jpg?width=800'
  );
  assert.equal(sanitizeImageUrl('http://images.example.com/p.png'), 'https://images.example.com/p.png');
  assert.equal(sanitizeImageUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeImageUrl('data:image/png;base64,AAA'), '');
  assert.equal(sanitizeImageUrl(''), '');

  const storage = parseStorageListing({
    retailer: 'serverpartdeals',
    retailerName: 'ServerPartDeals',
    externalId: 'img-s1',
    title: 'Seagate Exos 20TB 3.5" SATA Hard Drive',
    price: 260,
    url: 'https://serverpartdeals.com/products/exos-20tb',
    imageUrl: 'https://cdn.shopify.com/s/files/1/001/products/exos.jpg?v=1',
  });
  const ram = parseRamListing({
    retailer: 'timetec',
    retailerName: 'Timetec',
    externalId: 'img-r1',
    title: 'Timetec 32GB (2x16GB) DDR5 6000MT/s Desktop UDIMM',
    price: 90,
    url: 'https://timetecinc.com/products/32gb-ddr5',
    imageUrl: 'https://cdn.shopify.com/s/files/1/002/products/ram.png',
  });
  const cpu = parseCpuListing({
    retailer: 'aaawave',
    retailerName: 'AAAWave',
    externalId: 'img-c1',
    title: 'AMD Ryzen 7 9800X3D 8-Core AM5 Desktop Processor',
    price: 479,
    url: 'https://aaawave.com/products/9800x3d',
    imageUrl: 'http://cdn.example.com/cpu.jpg',
  });
  const gpu = parseGpuListing({
    retailer: 'aaawave',
    retailerName: 'AAAWave',
    externalId: 'img-g1',
    title: 'PNY GeForce RTX 5060 8GB GDDR7 Graphics Card',
    price: 399,
    url: 'https://aaawave.com/products/rtx5060',
    imageUrl: 'https://cdn.shopify.com/s/files/1/003/products/gpu.jpg',
  });

  assert.equal(storage.image_url, 'https://cdn.shopify.com/s/files/1/001/products/exos.jpg?v=1&width=400');
  assert.equal(ram.image_url, 'https://cdn.shopify.com/s/files/1/002/products/ram.png?width=400');
  assert.equal(cpu.image_url, 'https://cdn.example.com/cpu.jpg');
  assert.equal(gpu.image_url, 'https://cdn.shopify.com/s/files/1/003/products/gpu.jpg?width=400');

  const db = openDb(':memory:');
  replaceRetailerListings(db, 'serverpartdeals', [storage]);
  const saved = queryListings(db, { category: 'storage' });
  assert.equal(saved[0].image_url, storage.image_url);
  db.close();
});

test('storage parser extracts drive catalog specs, lots, PWDIS, array pulls, and eBay rejects for-parts listings', () => {
  const hc530 = parseStorageListing({
    retailer: 'serverpartdeals',
    retailerName: 'ServerPartDeals',
    externalId: 'hc530',
    title: 'Western Digital Ultrastar DC HC530 14TB 7200RPM SATA 6Gb/s 3.5" HDD',
    price: 168,
    url: 'https://serverpartdeals.com/products/hc530',
  });
  assert.ok(hc530);
  assert.equal(hc530.drive_kind, 'enterprise');
  assert.equal(hc530.recording_tech, 'CMR');
  assert.equal(hc530.helium, 1);
  assert.equal(hc530.pwdis, 1);
  assert.equal(hc530.workload_tbyr, 550);
  assert.equal(hc530.drive_count, 1);
  assert.equal(hc530.price_per_drive, 168);

  const barracuda = parseStorageListing({
    retailer: 'test',
    retailerName: 'Test',
    externalId: 'bc-4',
    title: 'Seagate BarraCuda 4TB 3.5" SATA 5400 RPM Internal Hard Drive',
    price: 80,
    url: 'https://example.com/bc-4',
  });
  assert.ok(barracuda);
  assert.equal(barracuda.recording_tech, 'possible_smr');
  assert.equal(barracuda.drive_kind, 'desktop');

  const lot = parseStorageListing({
    retailer: 'timetec',
    retailerName: 'Timetec',
    externalId: 'lot-10',
    title: 'Timetec Premium 2.5" SATA SSD — 2TB (10 Pack)',
    price: 900,
    url: 'https://example.com/lot-10',
  });
  assert.ok(lot);
  assert.equal(lot.drive_count, 10);
  assert.equal(lot.capacity_gb, 20000);
  assert.equal(lot.price_per_drive, 90);
  assert.equal(lot.price_per_tb, 45);

  const onePack = parseStorageListing({
    retailer: 'timetec',
    retailerName: 'Timetec',
    externalId: 'lot-1',
    title: 'Timetec Premium 2.5" SATA SSD — 2TB (1 Pack)',
    price: 95,
    url: 'https://example.com/lot-1',
  });
  assert.equal(onePack.drive_count, 1);

  const equalLogic = parseStorageListing({
    retailer: 'unixsurplus',
    retailerName: 'Unix Surplus',
    externalId: 'eq-1',
    title: 'Dell 4TB 7.2K 3.5" SAS 6Gbps EqualLogic HDD',
    price: 60,
    url: 'https://example.com/eq',
  });
  assert.equal(equalLogic.array_pull, 1);

  // Dell EMC PowerEdge is a standard server, NOT a 520B storage array pull
  const powerEdge = parseStorageListing({
    retailer: 'techmikeny',
    retailerName: 'TechMikeNY',
    externalId: 'pe-1',
    title: '14TB SAS 12Gb/s 7.2K RPM 3.5" HDD for Dell EMC PowerEdge Servers',
    price: 199,
    url: 'https://example.com/pe',
  });
  assert.equal(powerEdge.array_pull, 0);

  const wl = parseStorageListing({
    retailer: 'test',
    retailerName: 'Test',
    externalId: 'wl-1',
    title: 'White Label 12TB 7200RPM SATA 3.5" Hard Drive',
    price: 120,
    url: 'https://example.com/wl',
  });
  assert.equal(wl.white_label, 1);
  assert.equal(wl.drive_kind, 'white_label');
  assert.equal(wl.pwdis, 1);

  // eBay for-parts & non-working listings must be rejected
  assert.equal(
    normalizeEbayItem(
      {
        itemId: 'v1|999|0',
        title: 'NVIDIA GeForce RTX 3090 24GB Graphics Card',
        price: { value: '250.00', currency: 'USD' },
        condition: 'For parts or not working',
        conditionId: '7000',
        itemWebUrl: 'https://www.ebay.com/itm/999',
      },
      { category: 'gpu' }
    ),
    null
  );
  assert.equal(
    normalizeEbayItem(
      {
        itemId: 'v1|998|0',
        title: 'Non-working Seagate Barracuda ST5000LM000 2.5" 5TB HDD SATA',
        price: { value: '40.00', currency: 'USD' },
        condition: 'Used',
        itemWebUrl: 'https://www.ebay.com/itm/998',
      },
      { category: 'storage' }
    ),
    null
  );

  // Negated interface/type clauses, SAS2, external SSD marketing titles, shucked drives, and variation ranges
  const notSata = parseStorageListing({
    retailer: 'amazon',
    retailerName: 'Amazon',
    externalId: 'ns-1',
    title: 'MDD 3TB 7200RPM SAS 6Gb/s 3.5inch Enterprise Hard Drive [ NOT a SATA HDD ]',
    price: 60,
    url: 'https://www.amazon.com/dp/B0TESTNS1',
  });
  assert.equal(notSata.disk_type, 'internal_sas');
  assert.equal(notSata.interface, 'SAS');

  const notNvme = parseStorageListing({
    retailer: 'test',
    retailerName: 'Test',
    externalId: 'nn-1',
    title: 'TeamGroup 2TB 2.5" SATA III Internal SSD (NOT NVMe/M.2)',
    price: 110,
    url: 'https://example.com/sata-ssd',
  });
  assert.equal(notNvme.disk_type, 'internal_ssd');
  assert.equal(notNvme.interface, 'SATA');

  const sas2 = parseStorageListing({
    retailer: 'amazon',
    retailerName: 'Amazon',
    externalId: 's2-1',
    title: 'HGST Storage HUS724040ALS640 UltraStar 4TB SAS2 3.5inch 7200RPM 64MB Cache',
    price: 80,
    url: 'https://www.amazon.com/dp/B0TESTSAS2',
  });
  assert.equal(sas2.disk_type, 'internal_sas');
  assert.equal(sas2.interface, 'SAS');

  const shucked = parseStorageListing({
    retailer: 'test',
    retailerName: 'Test',
    externalId: 'sh-1',
    title: 'Western Digital Easystore 14TB 3.5 In SATA Hard Drive - WD140EDFZ',
    price: 199,
    url: 'https://example.com/shucked',
  });
  assert.equal(shucked.disk_type, 'internal_hdd');
  assert.equal(shucked.interface, 'SATA');

  const extDutch = parseStorageListing({
    retailer: 'test',
    retailerName: 'Test',
    externalId: 'gd-1',
    title: 'Seagate Game Drive voor PS4/PS5 2TB, externe SSD, 2.5", USB 3.0',
    price: 149,
    url: 'https://example.com/game-drive',
  });
  assert.equal(extDutch.disk_type, 'external_ssd');

  // Fake/variation SSD titles must be rejected
  assert.equal(
    parseStorageListing({
      retailer: 'ebay',
      retailerName: 'eBay',
      externalId: 'scam-1',
      title: '1TB External SSD Portable Hard Drive USB 3.0 Type-C Fast Storage',
      price: 22.93,
      url: 'https://www.ebay.com/itm/scam1',
    }),
    null
  );
  assert.equal(
    parseStorageListing({
      retailer: 'ebay',
      retailerName: 'eBay',
      externalId: 'var-1',
      title: 'Netac 2TB 1TB 500GB 256GB M.2 PCIe SSD 2280 NVMe Internal Solid State Drive lot',
      price: 59.99,
      url: 'https://www.ebay.com/itm/var1',
    }),
    null
  );
  assert.equal(
    parseStorageListing({
      retailer: 'ebay',
      retailerName: 'eBay',
      externalId: 'var-2',
      title: '1TB-16TB External SSD Portable Hard Drive USB 3.1 Type-C',
      price: 22.93,
      url: 'https://www.ebay.com/itm/var2',
    }),
    null
  );

  // RAM edge cases: SO-DIMM with PC4-2400R, Optane persistent memory, and ambiguous dual-GB titles
  const sodimmR = parseRamListing({
    retailer: 'ebay',
    retailerName: 'eBay',
    externalId: 'so-1',
    title: 'Kingston 8GB DDR4 SO-DIMM PC4-2400R 260-Pin Laptop RAM HP24D4S7S8MBP-8',
    price: 22.95,
    url: 'https://www.ebay.com/itm/so1',
  });
  assert.equal(sodimmR.ram_form_factor, 'sodimm');
  assert.equal(
    parseRamListing({
      retailer: 'ebay',
      retailerName: 'eBay',
      externalId: 'opt-1',
      title: '128GB PC4-21300 DDR4-2666 Intel Optane Persistent Memory NMA1XXD128GPS',
      price: 119,
      url: 'https://www.ebay.com/itm/opt1',
    }),
    null
  );
  assert.equal(
    parseRamListing({
      retailer: 'ebay',
      retailerName: 'eBay',
      externalId: 'amb-1',
      title: '32GB IBM Lenovo 8GB 1Rx4 PC3-14900R RDIMM ECC RAM Memory Server Hynix',
      price: 24.99,
      url: 'https://www.ebay.com/itm/amb1',
    }),
    null
  );

  // eBay auction-only and missing-capacitor damaged hardware must be rejected
  assert.equal(
    normalizeEbayItem(
      {
        itemId: 'v1|997|0',
        title: 'AMD Ryzen 5 9600X 6-Core AM5 Desktop Processor',
        price: { value: '9.99', currency: 'USD' },
        condition: 'Used',
        buyingOptions: ['AUCTION'],
        itemWebUrl: 'https://www.ebay.com/itm/997',
      },
      { category: 'cpu' }
    ),
    null
  );
  assert.equal(
    normalizeEbayItem(
      {
        itemId: 'v1|996|0',
        title: 'Samsung M378A5143DB0-CPB DDR4 1Rx8 8GB PC4-2666V x2 Missing Cap SKU 29606',
        price: { value: '11.99', currency: 'USD' },
        condition: 'Used',
        buyingOptions: ['FIXED_PRICE'],
        itemWebUrl: 'https://www.ebay.com/itm/996',
      },
      { category: 'ram' }
    ),
    null
  );

  // Comparative HDD phrase in external SSD title & USB/flash interface detection
  const sandiskDesk = parseStorageListing({
    retailer: 'bestbuy',
    retailerName: 'Best Buy',
    externalId: 'sd-8tb',
    title: 'SanDisk 8TB Desk Drive External SSD, Up to 1000MB/s, 4x Faster than a Desktop HDD, USB-C',
    price: 599.99,
    url: 'https://example.com/sandisk-desk-8tb',
  });
  assert.ok(sandiskDesk);
  assert.equal(sandiskDesk.disk_type, 'external_ssd');
  assert.equal(sandiskDesk.interface, 'USB-C / 3.2');

  const usbFlash = parseStorageListing({
    retailer: 'test',
    retailerName: 'Test',
    externalId: 'uf-1',
    title: 'SanDisk Ultra Flair 256GB USB 3.0 Flash Drive',
    price: 19.99,
    url: 'https://example.com/uf',
  });
  assert.ok(usbFlash);
  assert.equal(usbFlash.disk_type, 'usb_flash');
  assert.equal(usbFlash.interface, 'USB 3.0');

  const microSd = parseStorageListing({
    retailer: 'test',
    retailerName: 'Test',
    externalId: 'msd-1',
    title: 'Samsung PRO Plus 512GB microSDXC Memory Card',
    price: 39.99,
    url: 'https://example.com/msd',
  });
  assert.ok(microSd);
  assert.equal(microSd.disk_type, 'microsd');
  assert.equal(microSd.interface, 'microSD');

  // Unbranded < $52/TB external SSD & multi-TB variation listing rejected
  assert.equal(
    parseStorageListing({
      retailer: 'ebay',
      retailerName: 'eBay',
      externalId: 'fake-ssd-4tb',
      title: 'Portable External SSD 4TB USB 3.1 Type-C High Speed Mobile Solid State Drive',
      price: 49.99,
      url: 'https://www.ebay.com/itm/fake4tb',
    }),
    null
  );
  assert.equal(
    parseStorageListing({
      retailer: 'ebay',
      retailerName: 'eBay',
      externalId: 'var-tb-1',
      title: 'Samsung 990 PRO 1TB 2TB 4TB PCIe 4.0 NVMe M.2 Internal SSD',
      price: 119.99,
      url: 'https://www.ebay.com/itm/vartb1',
    }),
    null
  );

  // RAM CSODIMM & LRDIM typo detection
  const csodimm = parseRamListing({
    retailer: 'test',
    retailerName: 'Test',
    externalId: 'cso-1',
    title: 'Crucial 32GB (2x16GB) DDR5 6400MT/s CSODIMM Laptop Memory',
    price: 110,
    url: 'https://example.com/cso',
  });
  assert.ok(csodimm);
  assert.equal(csodimm.ram_form_factor, 'sodimm');

  const lrdimTypo = parseRamListing({
    retailer: 'test',
    retailerName: 'Test',
    externalId: 'lrd-1',
    title: 'Hynix 64GB DDR4 2666MHz PC4-21300 ECC LRDIM Server Memory',
    price: 64,
    url: 'https://example.com/lrd',
  });
  assert.ok(lrdimTypo);
  assert.equal(lrdimTypo.ram_form_factor, 'lrdimm');

  // SQLite persistence check for new storage columns
  const db = openDb(':memory:');
  replaceRetailerListings(db, 'serverpartdeals', [hc530, equalLogic, lot]);
  const stored = queryListings(db, { category: 'storage' });
  const storedHc = stored.find((r) => r.id === hc530.id);
  const storedEq = stored.find((r) => r.id === equalLogic.id);
  const storedLot = stored.find((r) => r.id === lot.id);
  assert.equal(storedHc.helium, 1);
  assert.equal(storedHc.pwdis, 1);
  assert.equal(storedHc.drive_kind, 'enterprise');
  assert.equal(storedEq.array_pull, 1);
  assert.equal(storedLot.drive_count, 10);
  assert.equal(storedLot.price_per_drive, 90);
  db.close();
});
