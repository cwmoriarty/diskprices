import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScatterModel,
  computeParetoFrontier,
  fmtCompactAxisVal,
  getScatterYOptions,
  niceTicks,
} from '../public/scatter.mjs';

test('computeParetoFrontier selects unbeaten top-left value leaders', () => {
  const pts = [
    { id: 'cheap-low', x: 100, y: 5000 },
    { id: 'dominated', x: 250, y: 4000 },
    { id: 'mid-best', x: 200, y: 12000 },
    { id: 'same-y-costly', x: 350, y: 12000 },
    { id: 'top-best', x: 500, y: 25000 },
  ];
  const frontier = computeParetoFrontier(pts);
  assert.deepEqual(frontier.map((p) => p.id), ['cheap-low', 'mid-best', 'top-best']);
});

test('buildScatterModel handles GPU, CPU, RAM, and Storage modes + outlier trimming', () => {
  const gpus = Array.from({ length: 14 }, (_, i) => ({
    id: `g-${i}`,
    title: `GPU ${i}`,
    gpu_model: `RTX ${i}`,
    gpu_vendor: i % 2 === 0 ? 'NVIDIA' : 'AMD',
    total_price: i === 13 ? 42000 : 250 + i * 60,
    g3d_score: 12000 + i * 1800,
    price_per_g3d_1k: Number((((i === 13 ? 42000 : 250 + i * 60) / (12000 + i * 1800)) * 1000).toFixed(2)),
    vram_gb: 16,
  }));

  const clipped = buildScatterModel(gpus, { category: 'gpu', yMode: 'g3d', clipOutliers: true, logX: false });
  assert.equal(clipped.hasExtremeOutliers, true);
  assert.equal(clipped.clippedCount, 1);
  assert.equal(clipped.points.length, 14);
  assert.equal(clipped.points.filter((p) => p.clamped).length, 1);
  assert.ok(clipped.xMax < 2000);
  assert.ok(clipped.frontier.length >= 2);
  assert.equal(clipped.seriesList.length, 2);

  // Unclipped log mode retains full range without clamping
  const logModel = buildScatterModel(gpus, { category: 'gpu', yMode: 'g3d', clipOutliers: false, logX: true });
  assert.equal(logModel.clippedCount, 0);
  assert.equal(logModel.points.length, 14);

  // Series hiding filters out AMD
  const nvidiaOnly = buildScatterModel(gpus, { category: 'gpu', yMode: 'g3d', hiddenSeries: new Set(['amd']), clipOutliers: false });
  assert.ok(nvidiaOnly.points.every((p) => p.series === 'nvidia'));

  // Storage plots capacity TB
  const storageModel = buildScatterModel(
    [
      { id: 'd1', title: '14TB HDD', disk_type: 'internal_hdd', capacity_gb: 14000, total_price: 280, price_per_tb: 20 },
      { id: 'd2', title: '2TB NVMe', disk_type: 'm2_nvme', capacity_gb: 2000, total_price: 140, price_per_tb: 70 },
    ],
    { category: 'storage', yMode: 'capacity' }
  );
  assert.equal(storageModel.points.length, 2);
  assert.equal(storageModel.points[0].y, 14);
  assert.equal(storageModel.yLabel, 'TB');
});

test('niceTicks, fmtCompactAxisVal, and getScatterYOptions cover all 4 categories', () => {
  const gpuOpts = getScatterYOptions('gpu');
  assert.ok(gpuOpts.some((o) => o.id === 'g3d'));
  assert.ok(gpuOpts.some((o) => o.id === 'fp16'));
  assert.ok(gpuOpts.some((o) => o.id === 'bw'));
  assert.ok(gpuOpts.some((o) => o.id === 'tok_s'));
  assert.ok(getScatterYOptions('cpu').some((o) => o.id === 'passmark'));
  assert.ok(getScatterYOptions('ram').some((o) => o.id === 'capacity'));
  assert.ok(getScatterYOptions('storage').some((o) => o.id === 'capacity'));

  const linTicks = niceTicks(0, 1000, 5, false);
  assert.ok(linTicks.length >= 3);
  const logTicks = niceTicks(50, 10000, 5, true);
  assert.ok(logTicks.length >= 3);

  assert.equal(fmtCompactAxisVal(1500, 'price'), '$1.5k');
  assert.equal(fmtCompactAxisVal(14, 'tb'), '14 TB');
  assert.equal(fmtCompactAxisVal(82.6, 'tflop'), '82.6 TF');
  assert.equal(fmtCompactAxisVal(936, 'bw'), '936 GB/s');
  assert.equal(fmtCompactAxisVal(85, 'tok_s'), '85 tok/s');
  assert.equal(fmtCompactAxisVal(32000, 'number'), '32k');
});

test('buildScatterModel prevents far-edge X/Y outliers from squashing in-chart Y scale', () => {
  const drives = Array.from({ length: 12 }, (_, i) => ({
    id: `d-${i}`,
    title: `${(i + 1) * 2}TB HDD`,
    disk_type: 'internal_hdd',
    capacity_gb: (i + 1) * 2000,
    total_price: 40 + i * 35,
    price_per_tb: Number(((40 + i * 35) / ((i + 1) * 2)).toFixed(2)),
  }));
  // Add an extreme $18,000 122TB enterprise U.2 outlier
  drives.push({
    id: 'd-extreme',
    title: '122TB Enterprise U.2 SSD',
    disk_type: 'u2',
    capacity_gb: 122000,
    total_price: 18000,
    price_per_tb: 147.54,
  });

  const model = buildScatterModel(drives, { category: 'storage', yMode: 'capacity', clipOutliers: true, logX: true });
  const extreme = model.points.find((p) => p.id === 'd-extreme');
  assert.ok(extreme);
  assert.equal(extreme.clamped, true);
  assert.equal(extreme.clampedY, true);
  // yMax should stay scaled to the in-chart 24TB drives (~26TB), NOT 131TB
  assert.ok(model.yMax < 35, `Expected yMax < 35 TB, got ${model.yMax}`);
});
