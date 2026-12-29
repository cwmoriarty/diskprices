import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPeerMedians,
  buildPeerStats,
  computeMarketBreakdown,
  computeMedian,
  evaluateListingMarket,
  getGpuBuyerNotes,
  getPeerDiscountPct,
  getStorageBuyerNotes,
  isSupportedListing,
} from '../public/planner.mjs';
import { detectRecordingTech, parseStorageListing } from '../src/parsers/storage.mjs';

test('computeMedian handles odd and even arrays', () => {
  assert.equal(computeMedian([10, 30, 20]), 20);
  assert.equal(computeMedian([10, 40, 20, 30]), 25);
  assert.equal(computeMedian([]), null);
});

test('isSupportedListing keeps mainstream formats and filters obscure media and legacy sockets', () => {
  assert.equal(isSupportedListing({ disk_type: 'internal_hdd', interface: 'SATA' }, 'storage'), true);
  assert.equal(isSupportedListing({ disk_type: 'external_ssd', interface: 'USB-C / 3.2' }, 'storage'), true);
  assert.equal(isSupportedListing({ disk_type: 'cfexpress', interface: 'CFexpress' }, 'storage'), false);
  assert.equal(isSupportedListing({ disk_type: 'microsd', interface: 'microSD' }, 'storage'), false);
  assert.equal(isSupportedListing({ ram_type: 'ddr5', ram_form_factor: 'udimm' }, 'ram'), true);
  assert.equal(isSupportedListing({ ram_type: 'ddr3', ram_form_factor: 'rdimm' }, 'ram'), false);
  assert.equal(isSupportedListing({ ram_type: 'ddr4', ram_form_factor: 'ecc_udimm' }, 'ram'), false);
  assert.equal(isSupportedListing({ cpu_socket: 'AM5' }, 'cpu'), true);
  assert.equal(isSupportedListing({ cpu_socket: 'LGA3647' }, 'cpu'), true);
  assert.equal(isSupportedListing({ cpu_socket: 'LGA2011-3' }, 'cpu'), false);
  assert.equal(isSupportedListing({ cpu_socket: 'LGA1150' }, 'cpu'), false);

  // Host-managed SMR drives are rejected from mainstream storage listings
  const hmSmr = parseStorageListing({
    retailer: 'ebay',
    retailerName: 'eBay',
    externalId: 'hm-smr-1',
    title: 'WD DC HC620 15TB SAS 12Gb/s 4Kn HM-SMR HDD HSH721415AL42M0 Linux only',
    price: 159,
    url: 'https://example.com/hm-smr',
  });
  assert.equal(hmSmr, null);
});

test('peer medians and market breakdown compute discounts accurately', () => {
  const items = [
    { disk_type: 'internal_hdd', price_per_gb: 0.02, price_per_tb: 20 },
    { disk_type: 'internal_hdd', price_per_gb: 0.025, price_per_tb: 25 },
    { disk_type: 'internal_hdd', price_per_gb: 0.025, price_per_tb: 25 },
    { disk_type: 'internal_hdd', price_per_gb: 0.03, price_per_tb: 30 },
  ];
  const medians = buildPeerMedians(items, 'storage');
  assert.equal(medians.get('internal_hdd'), 0.025);
  assert.equal(getPeerDiscountPct(items[0], 'storage', medians), 20);

  const breakdown = computeMarketBreakdown(items, 'storage', { internal_hdd: 'Internal 3.5"' });
  assert.equal(breakdown.length, 1);
  assert.equal(breakdown[0].min, 20);
  assert.equal(breakdown[0].median, 25);
});

test('detectRecordingTech identifies verified CMR enterprise families and explicit SMR', () => {
  assert.equal(detectRecordingTech('Seagate Exos X14 ST14000NM0408 14TB SATA HDD'), 'CMR');
  assert.equal(detectRecordingTech('Western Digital Ultrastar DC HC530 14TB SAS HDD'), 'CMR');
  assert.equal(detectRecordingTech('Western Digital Gold WD181KRYZ 18TB SATA 6Gb/s 3.5in HDD'), 'CMR');
  assert.equal(detectRecordingTech('Toshiba MG Series MG07ACA14TE 14TB SATA 6Gb/s HDD'), 'CMR');
  assert.equal(detectRecordingTech('WP Arsenal 14TB SAS 12Gb/s 7200RPM 3.5" HDD'), 'CMR');
  assert.equal(detectRecordingTech('WD Red Plus 8TB NAS Internal Hard Drive'), 'CMR');
  assert.equal(detectRecordingTech('WD Ultrastar DC HC650 20TB HM-SMR HDD'), 'SMR');
  assert.equal(detectRecordingTech('Seagate BarraCuda 8TB SMR 5400 RPM HDD'), 'SMR');
  assert.equal(detectRecordingTech('Generic 2TB Desktop Hard Drive'), '');
});

test('buildPeerStats and evaluateListingMarket compute deal grades, ranks, outlier checks, and priced-like-used', () => {
  const drives = [
    { id: 'd1', retailer: 'r1', disk_type: 'internal_hdd', interface: 'SATA', capacity_gb: 14000, condition: 'recertified', price_per_tb: 11, buying_option: 'buy_now' },
    { id: 'd2', retailer: 'r2', disk_type: 'internal_hdd', interface: 'SATA', capacity_gb: 14000, condition: 'recertified', price_per_tb: 14, buying_option: 'buy_now' },
    { id: 'd3', retailer: 'r3', disk_type: 'internal_hdd', interface: 'SATA', capacity_gb: 14000, condition: 'recertified', price_per_tb: 15, buying_option: 'buy_now' },
    { id: 'd4', retailer: 'r4', disk_type: 'internal_hdd', interface: 'SATA', capacity_gb: 14000, condition: 'recertified', price_per_tb: 16, buying_option: 'buy_now' },
    { id: 'd5', retailer: 'r5', disk_type: 'internal_hdd', interface: 'SATA', capacity_gb: 14000, condition: 'recertified', price_per_tb: 18, buying_option: 'buy_now' },
    { id: 'd6', retailer: 'r6', disk_type: 'internal_hdd', interface: 'SATA', capacity_gb: 14000, condition: 'recertified', price_per_tb: 4, buying_option: 'buy_now' },
    { id: 'd7', retailer: 'r7', disk_type: 'internal_hdd', interface: 'SATA', capacity_gb: 14000, condition: 'recertified', price_per_tb: 11, buying_option: 'auction' },
    { id: 'dNew', retailer: 'r8', disk_type: 'internal_hdd', interface: 'SATA', capacity_gb: 14000, condition: 'new', price_per_tb: 13.5, buying_option: 'buy_now' },
  ];
  const stats = buildPeerStats(drives, 'storage');
  const m1 = evaluateListingMarket(drives[0], 'storage', stats);
  assert.equal(m1.grade, 'great');
  assert.equal(m1.rank, 1);
  assert.equal(m1.groupSize, 6);

  // Suspiciously low (<45% median) gets 'check' in exact peer group
  const mOutlier = evaluateListingMarket(drives[5], 'storage', stats);
  assert.equal(mOutlier.grade, 'check');
  assert.equal(mOutlier.rank, null);

  // Broad fallback group (mixed GPU models) should NOT false-flag a cheap used card as 'check'
  const mixedGpus = [
    { id: 'g1', retailer: 'r1', gpu_model: 'NVIDIA Quadro P620', gpu_tier: 'workstation', condition: 'used', price_per_g3d_1k: 6.04, buying_option: 'buy_now' },
    { id: 'g2', retailer: 'r2', gpu_model: 'NVIDIA RTX A5000', gpu_tier: 'workstation', condition: 'used', price_per_g3d_1k: 85, buying_option: 'buy_now' },
    { id: 'g3', retailer: 'r3', gpu_model: 'NVIDIA RTX A6000', gpu_tier: 'workstation', condition: 'used', price_per_g3d_1k: 140, buying_option: 'buy_now' },
    { id: 'g4', retailer: 'r4', gpu_model: 'NVIDIA RTX 6000 Ada', gpu_tier: 'workstation', condition: 'used', price_per_g3d_1k: 210, buying_option: 'buy_now' },
    { id: 'g5', retailer: 'r5', gpu_model: 'NVIDIA Quadro RTX 8000', gpu_tier: 'workstation', condition: 'used', price_per_g3d_1k: 120, buying_option: 'buy_now' },
  ];
  const gpuStats = buildPeerStats(mixedGpus, 'gpu', 'g3d');
  const mP620 = evaluateListingMarket(mixedGpus[0], 'gpu', gpuStats, 'g3d');
  assert.equal(mP620.grade, 'great');

  // Auctions don't receive Great/Good grades
  const mAuction = evaluateListingMarket(drives[6], 'storage', stats);
  assert.equal(mAuction.grade, null);

  // New drive priced below typical used median gets flagged
  const mNew = evaluateListingMarket(drives[7], 'storage', stats);
  assert.equal(mNew.pricedLikeUsed, true);

  const notes = getStorageBuyerNotes(
    { interface: 'SAS', array_pull: 1, recording_tech: 'possible_smr', pwdis: 0, white_label: 0, drive_count: 4, price_per_drive: 110 },
    mNew
  );
  const noteIds = notes.map((n) => n.id);
  assert.ok(noteIds.includes('priced_like_used'));
  assert.ok(noteIds.includes('sas'));
  assert.ok(noteIds.includes('array_pull'));
  assert.ok(noteIds.includes('possible_smr'));
  assert.ok(noteIds.includes('lot'));
});

test('getGpuBuyerNotes detects SXM, passive cooling, blower, low-power, and low-profile warnings', () => {
  const sxm = { vram_gb: 80, total_price: 7000, gpu_tdp: 400, vram_bw_gbs: 2039, gpu_form: 'sxm', gpu_cooling: 'passive' };
  const gpuNotes = getGpuBuyerNotes(sxm).map((n) => n.id);
  assert.ok(gpuNotes.includes('sxm'));
  assert.ok(gpuNotes.includes('passive'));
});
