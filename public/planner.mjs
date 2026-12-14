// Shared pure math for NAS/RAID array planning, RAM slot planning, and peer-median value scoring.
// Imported by both public/app.js (browser) and test/planner.test.mjs (Node.js).

export function computeMedian(values) {
  const nums = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

export function getCpuMetricValue(item, cpuMetric = 'passmark') {
  if (cpuMetric === 'gb6_multi') return item.price_per_gb6_1k;
  if (cpuMetric === 'gb6_single') return item.price_per_gb6_single_1k;
  return item.price_per_passmark_1k;
}

export function getGpuMetricValue(item, gpuMetric = 'g3d') {
  if (gpuMetric === 'gb6_vulkan') return item.price_per_gb6_vulkan_1k;
  if (gpuMetric === 'gb6_opencl') return item.price_per_gb6_opencl_1k;
  if (gpuMetric === 'vram') return item.price_per_vram_gb;
  if (gpuMetric === 'tflop') return item.price_per_tflop;
  return item.price_per_g3d_1k;
}

export function estimateLocalLlmFit(vramGb) {
  const v = Number(vramGb);
  if (!Number.isFinite(v) || v <= 0) return '';
  if (v >= 80) return '70B Q8 / 120B+ Q4';
  if (v >= 40) return '70B Q4';
  if (v >= 20) return '30B–32B Q4';
  if (v >= 12) return '13B–14B Q4';
  if (v >= 8) return '7B–8B Q4';
  return 'Small / Embeddings';
}

export function formatTensorGen(tensorGen) {
  if (tensorGen == null) return '';
  const n = Number(tensorGen);
  if (!Number.isFinite(n)) return '';
  if (n >= 5) return 'Gen 5 (FP4/FP8/BF16)';
  if (n === 4) return 'Gen 4 (FP8/BF16)';
  if (n === 3) return 'Gen 3 (BF16/TF32)';
  if (n === 2) return 'Gen 2 (FP16)';
  if (n === 1) return 'Gen 1 (FP16)';
  return 'None (no Tensor hw)';
}

export function buildPeerMedians(items, category, metricKey = 'passmark') {
  const buckets = new Map();
  for (const item of items) {
    const key = category === 'ram'
      ? `${item.ram_type}|${item.ram_form_factor}`
      : category === 'cpu'
        ? item.cpu_socket
        : category === 'gpu'
          ? item.gpu_tier
          : item.disk_type;
    if (!key) continue;
    const val = category === 'cpu'
      ? getCpuMetricValue(item, metricKey)
      : category === 'gpu'
        ? getGpuMetricValue(item, metricKey)
        : item.price_per_gb;
    if (!Number.isFinite(val) || val <= 0 || val >= 99999) continue;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(val);
  }
  const medians = new Map();
  for (const [key, vals] of buckets.entries()) {
    if (vals.length >= 4) {
      medians.set(key, computeMedian(vals));
    }
  }
  return medians;
}

export function getPeerDiscountPct(item, category, medians, metricKey = 'passmark') {
  const key = category === 'ram'
    ? `${item.ram_type}|${item.ram_form_factor}`
    : category === 'cpu'
      ? item.cpu_socket
      : category === 'gpu'
        ? item.gpu_tier
        : item.disk_type;
  const median = medians.get(key);
  const val = category === 'cpu'
    ? getCpuMetricValue(item, metricKey)
    : category === 'gpu'
      ? getGpuMetricValue(item, metricKey)
      : item.price_per_gb;
  if (!median || median <= 0 || !Number.isFinite(val) || val <= 0 || val >= 99999) return 0;
  const pct = Math.round(((median - val) / median) * 100);
  return pct;
}

export function calcRaidBuild(item, { layout = 'raid5', targetUsableTb = 0, maxBays = 0 }) {
  const target = Number(targetUsableTb);
  if (!Number.isFinite(target) || target <= 0) return null;
  const driveTb = item.capacity_gb / 1000;
  if (!Number.isFinite(driveTb) || driveTb <= 0) return null;

  let drives = 0;
  let usableTb = 0;

  if (layout === 'single') {
    drives = Math.max(1, Math.ceil(target / driveTb));
    usableTb = drives * driveTb;
  } else if (layout === 'raid1') {
    // 2-drive mirror: single drive capacity must meet target
    if (driveTb < target) return null;
    drives = 2;
    usableTb = driveTb;
  } else if (layout === 'raid5') {
    const dataDrives = Math.max(2, Math.ceil(target / driveTb));
    drives = dataDrives + 1;
    usableTb = dataDrives * driveTb;
  } else if (layout === 'raid6') {
    const dataDrives = Math.max(2, Math.ceil(target / driveTb));
    drives = dataDrives + 2;
    usableTb = dataDrives * driveTb;
  } else if (layout === 'raid10') {
    const pairs = Math.max(2, Math.ceil(target / driveTb));
    drives = pairs * 2;
    usableTb = pairs * driveTb;
  } else {
    return null;
  }

  const baysCap = Number(maxBays);
  if (Number.isFinite(baysCap) && baysCap > 0 && drives > baysCap) {
    return null;
  }

  const totalCost = Math.round(drives * item.total_price * 100) / 100;
  const usablePricePerTb = Math.round((totalCost / usableTb) * 100) / 100;
  return {
    drives,
    usableTb: Math.round(usableTb * 100) / 100,
    totalCost,
    usablePricePerTb,
  };
}

export function calcRamBuild(item, { targetRamGb = 0, maxSlots = 0 }) {
  const target = Number(targetRamGb);
  if (!Number.isFinite(target) || target <= 0) return null;
  const kitGb = item.capacity_gb;
  if (!Number.isFinite(kitGb) || kitGb <= 0) return null;

  const sticksPerKit = item.modules && item.modules > 0 ? item.modules : 1;
  const kits = Math.max(1, Math.ceil(target / kitGb));
  const totalSticks = kits * sticksPerKit;
  const slotsCap = Number(maxSlots);
  if (Number.isFinite(slotsCap) && slotsCap > 0 && totalSticks > slotsCap) {
    return null;
  }

  const totalGb = Math.round(kits * kitGb);
  const totalCost = Math.round(kits * item.total_price * 100) / 100;
  const effectivePricePerGb = Math.round((totalCost / totalGb) * 100) / 100;
  return {
    kits,
    totalSticks,
    totalGb,
    totalCost,
    effectivePricePerGb,
  };
}

export function computeMarketBreakdown(items, category, labelLookup, metricKey = 'passmark') {
  const groups = new Map();
  for (const item of items) {
    const key = category === 'ram'
      ? item.ram_type
      : category === 'cpu'
        ? item.cpu_socket
        : category === 'gpu'
          ? item.gpu_tier
          : item.disk_type;
    if (!key) continue;
    const metric = category === 'ram'
      ? item.price_per_gb
      : category === 'cpu'
        ? getCpuMetricValue(item, metricKey)
        : category === 'gpu'
          ? getGpuMetricValue(item, metricKey)
          : item.price_per_tb;
    if (!Number.isFinite(metric) || metric <= 0 || metric >= 99999) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(metric);
  }

  const rows = [];
  for (const [key, vals] of groups.entries()) {
    vals.sort((a, b) => a - b);
    rows.push({
      key,
      label: labelLookup[key] || key,
      count: vals.length,
      min: vals[0],
      median: computeMedian(vals),
    });
  }

  return rows.sort((a, b) => a.min - b.min);
}
