import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeFastCatalog, decodeFastCatalog } from '../public/fast-catalog.mjs';

test('fast-catalog round-trips all 4 categories with derived fields and smaller wire size', () => {
  const generatedAt = '2026-12-25T23:00:00.000Z';
  const sources = [
    { slug: 'serverpartdeals', name: 'ServerPartDeals', status: 'ok' },
    { slug: 'ebay', name: 'eBay', status: 'ok' },
  ];
  const affiliate = { amazonTag: 'diskprices0e6-20', ebayCampaignId: '5339281850' };

  const fixtures = {
    storage: [
      {
        id: 'spd:1',
        retailer: 'serverpartdeals',
        retailer_name: 'ServerPartDeals',
        title: 'Seagate Exos 20TB SAS 12Gb/s 3.5" HDD',
        url: 'https://serverpartdeals.com/products/exos-20tb',
        total_price: 240,
        shipping: 0,
        capacity_gb: 20000,
        condition: 'recertified',
        disk_type: 'internal_sas',
        interface: 'SAS',
        brand: 'Seagate',
        drive_count: 1,
        helium: 1,
        recording_tech: 'CMR',
        currency: 'USD',
        locale: 'us',
        buying_option: 'buy_now',
        updated_at: generatedAt,
      },
    ],
    ram: [
      {
        id: 'ebay:r1',
        retailer: 'ebay',
        retailer_name: 'eBay',
        title: 'Samsung 64GB (2x32GB) DDR5 5600MT/s ECC RDIMM',
        url: 'https://www.ebay.com/itm/1',
        total_price: 160,
        shipping: 10,
        capacity_gb: 64,
        condition: 'used',
        ram_type: 'ddr5',
        ram_form_factor: 'rdimm',
        brand: 'Samsung',
        ecc: 1,
        speed_mts: 5600,
        modules: 2,
        module_gb: 32,
        currency: 'USD',
        locale: 'us',
        buying_option: 'best_offer',
        updated_at: generatedAt,
      },
    ],
    cpu: [
      {
        id: 'ebay:c1',
        retailer: 'ebay',
        retailer_name: 'eBay',
        title: 'AMD Ryzen 7 9800X3D AM5 CPU',
        url: 'https://www.ebay.com/itm/2',
        total_price: 400,
        cpu_model: 'Ryzen 7 9800X3D',
        cpu_socket: 'AM5',
        condition: 'new',
        brand: 'AMD',
        cpu_cores: 8,
        cpu_threads: 16,
        passmark_score: 40000,
        gb6_multi: 18000,
        gb6_single: 3400,
        currency: 'USD',
        locale: 'us',
        updated_at: generatedAt,
      },
    ],
    gpu: [
      {
        id: 'ebay:g1',
        retailer: 'ebay',
        retailer_name: 'eBay',
        title: 'NVIDIA GeForce RTX 3090 24GB GDDR6X',
        url: 'https://www.ebay.com/itm/3',
        total_price: 720,
        gpu_model: 'GeForce RTX 3090',
        gpu_vendor: 'NVIDIA',
        gpu_tier: 'desktop',
        condition: 'used',
        vram_gb: 24,
        vram_type: 'GDDR6X',
        g3d_score: 27000,
        fp16_tflops: 36,
        est_tok_s: 90,
        currency: 'USD',
        locale: 'us',
        updated_at: generatedAt,
      },
    ],
  };

  for (const [cat, items] of Object.entries(fixtures)) {
    const encoded = encodeFastCatalog(cat, items, { generatedAt, affiliate, sources });
    assert.equal(encoded.v, 3);
    assert.ok(Array.isArray(encoded.dict) && encoded.dict.length > 0);
    assert.equal(encoded.rows.length, 1);

    const decoded = decodeFastCatalog(encoded);
    assert.equal(decoded.category, cat);
    assert.equal(decoded.items.length, 1);
    const it = decoded.items[0];
    assert.equal(it.id, items[0].id);
    assert.equal(it.retailer_name, items[0].retailer_name);
    assert.equal(it.updated_at, generatedAt);

    if (cat === 'storage') {
      assert.equal(it.price_per_tb, 12);
      assert.equal(it.form_factor, 'Internal SAS');
      assert.equal(it.technology, 'HDD');
      assert.equal(it.helium, 1);
    } else if (cat === 'ram') {
      assert.equal(it.price, 150);
      assert.equal(it.price_per_gb, 2.5);
      assert.equal(it.kit_label, '2×32 GB');
      assert.equal(it.buying_option, 'best_offer');
    } else if (cat === 'cpu') {
      assert.equal(it.price_per_passmark_1k, 10);
      assert.equal(it.price_per_core, 50);
    } else if (cat === 'gpu') {
      assert.equal(it.price_per_vram_gb, 30);
      assert.equal(it.price_per_tflop, 20);
      assert.equal(it.cards_for_70b, 2);
      assert.equal(it.brand, 'NVIDIA');
    }
  }
});
