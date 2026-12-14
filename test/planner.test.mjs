import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPeerMedians,
  buildPeerStats,
  calcGpuAiBuild,
  calcRaidBuild,
  calcRamBuild,
  computeMarketBreakdown,
  computeMedian,
  evaluateListingMarket,
  getGpuBuyerNotes,
  getPeerDiscountPct,
  getStorageBuyerNotes,
} from '../public/planner.mjs';
import { detectRecordingTech } from '../src/parsers/storage.mjs';

test('computeMedian handles odd and even arrays', () => {
  assert.equal(computeMedian([10, 30, 20]), 20);
  assert.equal(computeMedian([10, 40, 20, 30]), 25);
  assert.equal(computeMedian([]), null);
});

test('calcRaidBuild computes drive count, usable TB, bay limits, and effective $/TB', () => {
  const drive14 = { capacity_gb: 14000, total_price: 280 };

  // RAID 5 / RAIDZ1 targeting 40 TB usable -> 3 data + 1 parity = 4 drives (42 TB usable)
  const r5 = calcRaidBuild(drive14, { layout: 'raid5', targetUsableTb: 40, maxBays: 6 });
  assert.deepEqual(r5, { drives: 4, usableTb: 42, totalCost: 1120, usablePricePerTb: 26.67 });

  // RAID 6 / RAIDZ2 targeting 40 TB usable -> 3 data + 2 parity = 5 drives; fails 4-bay limit
  assert.equal(calcRaidBuild(drive14, { layout: 'raid6', targetUsableTb: 40, maxBays: 4 }), null);
  const r6 = calcRaidBuild(drive14, { layout: 'raid6', targetUsableTb: 40, maxBays: 6 });
  assert.equal(r6.drives, 5);
  assert.equal(r6.usableTb, 42);

  // RAID 10 targeting 28 TB usable -> 2 pairs = 4 drives
  const r10 = calcRaidBuild(drive14, { layout: 'raid10', targetUsableTb: 28, maxBays: 4 });
  assert.equal(r10.drives, 4);
  assert.equal(r10.usableTb, 28);
  assert.equal(r10.usablePricePerTb, 40);

  // RAID 1 mirror requires single drive >= target
  assert.equal(calcRaidBuild(drive14, { layout: 'raid1', targetUsableTb: 16, maxBays: 2 }), null);
  const r1 = calcRaidBuild(drive14, { layout: 'raid1', targetUsableTb: 12, maxBays: 2 });
  assert.equal(r1.drives, 2);
  assert.equal(r1.usableTb, 14);
});

test('calcRamBuild enforces DIMM slot caps and calculates multi-kit build cost', () => {
  const kit32 = { capacity_gb: 32, modules: 2, total_price: 90 };

  // 64GB target in 4 slots -> 2 kits (4 sticks), $180
  const ok = calcRamBuild(kit32, { targetRamGb: 64, maxSlots: 4 });
  assert.deepEqual(ok, { kits: 2, totalSticks: 4, totalGb: 64, totalCost: 180, effectivePricePerGb: 2.81 });

  // 64GB target in 2 slots -> 2x(2 sticks) = 4 sticks > 2 slots -> null
  assert.equal(calcRamBuild(kit32, { targetRamGb: 64, maxSlots: 2 }), null);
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

test('calcGpuAiBuild and getGpuBuyerNotes calculate multi-GPU VRAM builds and hardware warnings', () => {
  const rtx3090 = { vram_gb: 24, total_price: 750, gpu_tdp: 350, vram_bw_gbs: 936, gpu_form: 'pcie', gpu_cooling: 'active' };
  const build70b = calcGpuAiBuild(rtx3090, { targetVramGb: 48, maxCards: 2, pcieOnly: true });
  assert.deepEqual(build70b, {
    cards: 2,
    totalVramGb: 48,
    totalCost: 1500,
    effectivePricePerVramGb: 31.25,
    totalTdp: 700,
    totalBwGbs: 1872,
  });

  // Fails 1-card cap
  assert.equal(calcGpuAiBuild(rtx3090, { targetVramGb: 48, maxCards: 1, pcieOnly: true }), null);

  // SXM excluded when pcieOnly=true
  const sxm = { vram_gb: 80, total_price: 7000, gpu_tdp: 400, vram_bw_gbs: 2039, gpu_form: 'sxm', gpu_cooling: 'passive' };
  assert.equal(calcGpuAiBuild(sxm, { targetVramGb: 80, maxCards: 1, pcieOnly: true }), null);
  assert.ok(calcGpuAiBuild(sxm, { targetVramGb: 80, maxCards: 1, pcieOnly: false }));

  const gpuNotes = getGpuBuyerNotes(sxm).map((n) => n.id);
  assert.ok(gpuNotes.includes('sxm'));
  assert.ok(gpuNotes.includes('passive'));
});
