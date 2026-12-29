import test from 'node:test';
import assert from 'node:assert/strict';
import { extractCpuModel, parseCpuListing } from '../src/parsers/cpu.mjs';
import { computeMarketBreakdown, buildPeerMedians, getPeerDiscountPct } from '../public/planner.mjs';

test('CPU parser extracts desktop Ryzen / Intel Core specs and computes $/1k PassMark and $/1k GB6', () => {
  const ryzen = parseCpuListing({
    retailer: 'aaawave',
    retailerName: 'AAAWave',
    externalId: 'r-9800x3d',
    title: 'AMD Ryzen 7 9800X3D | 8-Core 4.7GHz AM5 3D V-Cache CPU | 100-100001084WOF',
    price: 429.99,
    url: 'https://aaawave.com/products/ryzen-7-9800x3d',
  });
  assert.ok(ryzen);
  assert.equal(ryzen.category, 'cpu');
  assert.equal(ryzen.brand, 'AMD');
  assert.equal(ryzen.cpu_model, 'Ryzen 7 9800X3D');
  assert.equal(ryzen.cpu_socket, 'AM5');
  assert.equal(ryzen.cpu_cores, 8);
  assert.equal(ryzen.cpu_threads, 16);
  assert.ok(ryzen.passmark_score > 35000);
  assert.ok(ryzen.gb6_multi > 17000);
  assert.ok(ryzen.gb6_single > 3000);
  assert.equal(ryzen.price_per_passmark_1k, Math.round((429.99 / ryzen.passmark_score) * 1000 * 100) / 100);
  assert.equal(ryzen.price_per_gb6_1k, Math.round((429.99 / ryzen.gb6_multi) * 1000 * 100) / 100);

  const intel = parseCpuListing({
    retailer: 'aaawave',
    retailerName: 'AAAWave',
    externalId: 'i-245k',
    title: 'Intel Core Ultra 5 245K | Arrow Lake | LGA1851 | 5.2GHz | BX80768245K',
    price: 194,
    url: 'https://aaawave.com/products/core-ultra-5-245k',
  });
  assert.ok(intel);
  assert.equal(intel.brand, 'Intel');
  assert.equal(intel.cpu_socket, 'LGA1851');
  assert.equal(intel.cpu_cores, 14);
  assert.ok(intel.price_per_passmark_1k < 5);
});

test('CPU parser handles server Xeon / EPYC models and boxed CPUs with stock cooler', () => {
  const epyc = parseCpuListing({
    retailer: 'bytestock',
    retailerName: 'Bytestock',
    externalId: 'epyc-7443',
    title: 'AMD 24-core, Zen 3 EPYC™ 7443, 2 Socket, Server CPU / Processor',
    price: 279,
    url: 'https://bytestock.com/products/epyc-7443',
    defaultCondition: 'refurbished',
  });
  assert.ok(epyc);
  assert.equal(epyc.cpu_model, 'EPYC 7443');
  assert.equal(epyc.cpu_socket, 'SP3');
  assert.equal(epyc.cpu_cores, 24);
  assert.ok(epyc.passmark_score > 50000);

  const boxed = parseCpuListing({
    retailer: 'aaawave',
    retailerName: 'AAAWave',
    externalId: 'r-5600',
    title: 'AMD Ryzen 5 5600 | 6-Core 3.5GHz AM4 Unlocked CPU w/ Cooler | 100-100000927BOX',
    price: 138.89,
    url: 'https://aaawave.com/products/ryzen-5-5600',
  });
  assert.ok(boxed);
  assert.equal(boxed.cpu_socket, 'AM4');

  assert.equal(extractCpuModel('AMD EPYC 4005 Series Server Processor | 16-Core | Socket AM5 | 4585PX'), 'EPYC 4585PX');
  assert.equal(extractCpuModel('AMD EPYC 73F3 3.5GHz 16C 32T 256MB 240W SP3 Server CPU unlocked'), 'EPYC 73F3');
  assert.equal(extractCpuModel('INTEL SR328 XEON E3-1230 V6 4C 3.5GHZ 72W CPU'), 'Xeon E3-1230 v6');
  assert.equal(extractCpuModel('AMD Ryzen 5 PRO 5650GE AMD 6-core 12-Thread 3.4 GHZ 35W AM4 CPU Processor'), 'Ryzen 5 PRO 5650GE');

  const xeonPlus = parseCpuListing({
    retailer: 'bytestock',
    retailerName: 'Bytestock',
    externalId: 'xeon-8480p',
    title: 'Intel Xeon Platinum 8480+ Sapphire Rapids 56-Core 2.0GHz 105MB DDR5 350W LGA4677',
    price: 2499,
    url: 'https://bytestock.com/products/xeon-8480',
  });
  assert.ok(xeonPlus?.passmark_score > 70000);
});

test('CPU parser rejects heatsinks, coolers, motherboards, bundles, complete PCs, and bogus placeholder prices', () => {
  const bad = [
    { title: 'HP P25449-001 Heatsink Assembly PROC XL225n Gen10P CPU2', price: 11.95 },
    { title: 'AMD Ryzen 7 7800X3D OEM + Cooler Master MasterLiquid 360 ATMOS ARGB Bundle', price: 395.99 },
    { title: 'Pre-Owned Custom Gaming PC | AMD Ryzen 7 7800X3D | 32GB DDR5 RAM | RTX 4070 SUPER', price: 2059 },
    { title: 'ASUS ROG CROSSHAIR X870E HERO, AMD AM5 Motherboard', price: 699 },
    { title: 'AMD EPYC 7763 64-Core Server Processor CPU', price: 99999.99 },
    { title: 'AMD Ryzen 5 5500 Box & Wraith Stealth Cooler Only - NO CPU PROCESSOR INCLUDED', price: 17 },
    { title: '(Lot of 40) Intel Core i7-6700 SR2L2 3.40 GHz Quad Core LGA 1151 CPU Processor', price: 1100 },
    { title: 'Lot of 2 AMD EPYC 7551 PS7551BDVIHAF 32 Cores 64 Threads SP3 Socket Processor', price: 39.99 },
  ];
  for (const b of bad) {
    assert.equal(
      parseCpuListing({ retailer: 'test', retailerName: 'Test', externalId: 'x', url: 'https://example.com', ...b }),
      null,
      `Expected reject: ${b.title}`
    );
  }

  const epyc72f3 = parseCpuListing({
    retailer: 'bytestock',
    retailerName: 'Bytestock',
    externalId: 'epyc-72f3',
    title: 'AMD 8-core, Zen 3 EPYC 72F3, 2 Socket, Server CPU / Processor',
    price: 180,
    url: 'https://example.com/epyc-72f3',
  });
  assert.equal(epyc72f3.cpu_socket, 'SP3');
  assert.ok(epyc72f3.passmark_score > 25000);

  const i7Broadwell = parseCpuListing({
    retailer: 'ebay',
    retailerName: 'eBay',
    externalId: 'i7-5775c',
    title: 'Intel SR2AG Core i7-5775C Processor 6M Cache NEW TRAY',
    price: 111,
    url: 'https://example.com/i7-5775c',
  });
  assert.equal(i7Broadwell.cpu_socket, 'LGA1150');
  assert.ok(i7Broadwell.passmark_score > 6000);

  const i75960x = parseCpuListing({
    retailer: 'ebay',
    retailerName: 'eBay',
    externalId: 'i7-5960x',
    title: 'Intel Core i7-5960X SR20Q 3.00 GHz Octa-Core CPU Processor',
    price: 34.99,
    url: 'https://example.com/i7-5960x',
  });
  assert.equal(i75960x.cpu_socket, 'LGA2011-3');
  assert.ok(i75960x.passmark_score > 10000);

  // Reject vague series-only listings without a concrete SKU (including typo "7000x")
  for (const vague of [
    'AMD Ryzen 5 7000 Series Processor AM5 CPU',
    'AMD Ryzen 7 7000x Processor (5.4 GHz, 8 Cores, LGA 1718/Socket AM5)',
  ]) {
    assert.equal(
      parseCpuListing({
        retailer: 'ebay',
        retailerName: 'eBay',
        externalId: vague,
        title: vague,
        price: 150,
        url: 'https://example.com/vague',
      }),
      null,
      `Expected reject: ${vague}`
    );
  }

  const g5400 = parseCpuListing({
    retailer: 'ebay',
    retailerName: 'eBay',
    externalId: 'g5400',
    title: 'Intel Pentium Gold G5400 SR3X9 3.70Ghz Dual Core Processor',
    price: 7.99,
    url: 'https://example.com/g5400',
  });
  assert.ok(g5400);
  assert.equal(g5400.cpu_socket, 'LGA1151');
  assert.ok(g5400.passmark_score > 3000);

  // Handle sSpec token between Intel and model, and SP5 EPYC without the word EPYC
  const srn40 = parseCpuListing({
    retailer: 'ebay',
    retailerName: 'eBay',
    externalId: 'srn40',
    title: 'Intel SRN40 i7-14700 2.1GHz 20-Core LGA1700 Processor',
    price: 299,
    url: 'https://example.com/srn40',
  });
  assert.ok(srn40);
  assert.equal(srn40.cpu_model, 'Core i7-14700');
  assert.equal(srn40.cpu_socket, 'LGA1700');

  const sp5NoWord = parseCpuListing({
    retailer: 'ebay',
    retailerName: 'eBay',
    externalId: 'sp5-9654',
    title: 'AMD 9654 96-Core 2.4GHz SP5 Server Processor CPU',
    price: 1999,
    url: 'https://example.com/sp5-9654',
  });
  assert.ok(sp5NoWord);
  assert.equal(sp5NoWord.cpu_model, 'EPYC 9654');
  assert.equal(sp5NoWord.cpu_socket, 'SP5');
});

test('CPU peer medians and breakdown compute per-socket discounts for PassMark and GB6', () => {
  const cpus = [
    { cpu_socket: 'AM5', price_per_passmark_1k: 5.0, price_per_gb6_1k: 11.0 },
    { cpu_socket: 'AM5', price_per_passmark_1k: 7.5, price_per_gb6_1k: 14.0 },
    { cpu_socket: 'AM5', price_per_passmark_1k: 8.0, price_per_gb6_1k: 15.0 },
    { cpu_socket: 'AM5', price_per_passmark_1k: 9.0, price_per_gb6_1k: 16.0 },
    { cpu_socket: 'LGA1851', price_per_passmark_1k: 4.5, price_per_gb6_1k: 11.5 },
  ];
  const pmMedians = buildPeerMedians(cpus, 'cpu', 'passmark');
  assert.ok(getPeerDiscountPct(cpus[0], 'cpu', pmMedians, 'passmark') >= 30);

  const gbBreakdown = computeMarketBreakdown(cpus, 'cpu', { AM5: 'AM5', LGA1851: 'LGA1851' }, 'gb6_multi');
  assert.equal(gbBreakdown[0].key, 'AM5');
  assert.equal(gbBreakdown[0].min, 11.0);
});
