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
  if (gpuMetric === 'tok_s') return item.price_per_tok_s;
  return item.price_per_g3d_1k;
}

export function formatGpuCooling(cooling) {
  if (cooling === 'passive') return 'Passive (server airflow)';
  if (cooling === 'blower') return 'Blower (rear exhaust)';
  if (cooling === 'active') return 'Active (axial fans)';
  return '';
}

export function formatGpuForm(form) {
  if (form === 'sxm') return 'SXM / OAM module';
  if (form === 'low_profile') return 'Low-profile / SFF';
  if (form === 'pcie') return 'Standard PCIe';
  return '';
}

export function formatDriveKind(kind) {
  const map = {
    enterprise: 'Enterprise',
    nas: 'NAS',
    surveillance: 'Surveillance',
    desktop: 'Desktop',
    external: 'External',
    white_label: 'White-label',
  };
  return map[kind] || '';
}

export function formatRecordingTech(rec) {
  if (rec === 'CMR') return 'CMR';
  if (rec === 'SMR') return 'SMR';
  if (rec === 'possible_smr') return 'Possible SMR';
  return '';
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

function conditionGroupOf(cond) {
  return cond === 'new' || cond === 'open_box' ? 'new' : 'preowned';
}

function storageCapBucket(capGb) {
  const gb = Number(capGb);
  if (!Number.isFinite(gb) || gb <= 0) return 'other';
  if (gb >= 2000) return `${Math.round(gb / 1000)}tb`;
  if (gb >= 900) return '1tb';
  if (gb >= 450) return '500gb';
  return 'small';
}

function peerMetricFor(item, category, metricKey) {
  if (category === 'cpu') return getCpuMetricValue(item, metricKey);
  if (category === 'gpu') return getGpuMetricValue(item, metricKey);
  if (category === 'storage') return item.price_per_tb;
  return item.price_per_gb;
}

function sellerBucketId(item) {
  return `${item.retailer || ''}|${(item.seller || '').toLowerCase()}`;
}

export function buildPeerStats(items, category, metricKey = 'passmark') {
  const exactMap = new Map();
  const broadMap = new Map();
  const usedStorageMap = new Map();

  const addEntry = (map, key, sellerKey, val) => {
    if (!key || !Number.isFinite(val) || val <= 0 || val >= 99999) return;
    if (!map.has(key)) map.set(key, { vals: [], bySeller: new Map() });
    const g = map.get(key);
    g.vals.push(val);
    const prev = g.bySeller.get(sellerKey);
    if (prev == null || val < prev) g.bySeller.set(sellerKey, val);
  };

  for (const item of items || []) {
    const val = peerMetricFor(item, category, metricKey);
    if (!Number.isFinite(val) || val <= 0 || val >= 99999) continue;
    const sKey = sellerBucketId(item);
    const cGrp = conditionGroupOf(item.condition);

    if (category === 'storage') {
      const capB = storageCapBucket(item.capacity_gb);
      const exactKey = `${item.disk_type}|${item.interface || ''}|${capB}|${cGrp}`;
      const broadKey = `${item.disk_type}|${cGrp}`;
      addEntry(exactMap, exactKey, sKey, val);
      addEntry(broadMap, broadKey, sKey, val);
      if (cGrp === 'preowned') {
        addEntry(usedStorageMap, `${item.disk_type}|${capB}`, sKey, val);
        addEntry(usedStorageMap, item.disk_type, sKey, val);
      }
    } else if (category === 'gpu') {
      const exactKey = item.gpu_model ? `${item.gpu_model}|${cGrp}` : '';
      const broadKey = `${item.gpu_tier || 'desktop'}|${cGrp}`;
      addEntry(exactMap, exactKey, sKey, val);
      addEntry(broadMap, broadKey, sKey, val);
    } else if (category === 'cpu') {
      const exactKey = item.cpu_model ? `${item.cpu_model}|${cGrp}` : '';
      const broadKey = item.cpu_socket ? `${item.cpu_socket}|${cGrp}` : '';
      addEntry(exactMap, exactKey, sKey, val);
      addEntry(broadMap, broadKey, sKey, val);
    } else {
      const exactKey = `${item.ram_type}|${item.ram_form_factor}|${cGrp}`;
      const broadKey = `${item.ram_type}|${item.ram_form_factor}`;
      addEntry(exactMap, exactKey, sKey, val);
      addEntry(broadMap, broadKey, sKey, val);
    }
  }

  const finalize = (map, trimOutliers = false) => {
    const out = new Map();
    for (const [key, g] of map.entries()) {
      const allSorted = [...g.vals].sort((a, b) => a - b);
      const sellerVals = [...g.bySeller.values()].sort((a, b) => a - b);
      const rawRef = sellerVals.length >= 3 ? sellerVals : allSorted;
      const rawMedian = computeMedian(rawRef);
      const outlierFloor = trimOutliers && rawMedian && rawRef.length >= 5 ? rawMedian * 0.45 : 0;
      const cleanRef = outlierFloor > 0 ? rawRef.filter((v) => v >= outlierFloor) : rawRef;
      const ref = cleanRef.length >= 3 ? cleanRef : rawRef;
      const sorted = outlierFloor > 0 ? allSorted.filter((v) => v >= outlierFloor) : allSorted;
      const rankSorted = sorted.length >= 3 ? sorted : allSorted;
      const pct = (p) => ref[Math.min(ref.length - 1, Math.max(0, Math.floor((ref.length - 1) * p)))];
      out.set(key, {
        count: rankSorted.length,
        sellerCount: g.bySeller.size,
        sorted: rankSorted,
        median: computeMedian(ref),
        p10: pct(0.10),
        p25: pct(0.25),
        p75: pct(0.75),
      });
    }
    return out;
  };

  return {
    exact: finalize(exactMap, true),
    broad: finalize(broadMap, false),
    usedStorage: finalize(usedStorageMap, true),
  };
}

export function evaluateListingMarket(item, category, peerStats, metricKey = 'passmark') {
  if (!peerStats || !item) return null;
  const val = peerMetricFor(item, category, metricKey);
  if (!Number.isFinite(val) || val <= 0 || val >= 99999) return null;
  const cGrp = conditionGroupOf(item.condition);

  let exactKey = '';
  let broadKey = '';
  if (category === 'storage') {
    exactKey = `${item.disk_type}|${item.interface || ''}|${storageCapBucket(item.capacity_gb)}|${cGrp}`;
    broadKey = `${item.disk_type}|${cGrp}`;
  } else if (category === 'gpu') {
    exactKey = item.gpu_model ? `${item.gpu_model}|${cGrp}` : '';
    broadKey = `${item.gpu_tier || 'desktop'}|${cGrp}`;
  } else if (category === 'cpu') {
    exactKey = item.cpu_model ? `${item.cpu_model}|${cGrp}` : '';
    broadKey = item.cpu_socket ? `${item.cpu_socket}|${cGrp}` : '';
  } else {
    exactKey = `${item.ram_type}|${item.ram_form_factor}|${cGrp}`;
    broadKey = `${item.ram_type}|${item.ram_form_factor}`;
  }

  const exactGrp = exactKey ? peerStats.exact.get(exactKey) : null;
  const broadGrp = broadKey ? peerStats.broad.get(broadKey) : null;
  const usingExact = Boolean(exactGrp && exactGrp.count >= 4 && exactGrp.sellerCount >= 2);
  const grp = usingExact
    ? exactGrp
    : (broadGrp && broadGrp.count >= 4 ? broadGrp : null);

  let pricedLikeUsed = false;
  if (category === 'storage' && item.condition === 'new' && peerStats.usedStorage) {
    const usedCap = peerStats.usedStorage.get(`${item.disk_type}|${storageCapBucket(item.capacity_gb)}`);
    const usedRef = usedCap && usedCap.count >= 3 ? usedCap : null;
    if (usedRef && usedRef.median > 0 && val <= usedRef.median * 1.02) {
      pricedLikeUsed = true;
    }
  }

  if (!grp || !grp.median || grp.median <= 0) {
    return pricedLikeUsed ? { grade: null, rank: null, groupSize: 0, discountPct: 0, pricedLikeUsed } : null;
  }

  const discountPct = Math.round(((grp.median - val) / grp.median) * 100);
  // Outlier guard: only flag prices under 32% of median within an exact model/capacity peer group,
  // avoiding false warnings on legitimate used enterprise bargains while catching mispriced listings.
  if (usingExact && val < grp.median * 0.32 && grp.count >= 5) {
    return { grade: 'check', rank: null, groupSize: grp.count, discountPct, pricedLikeUsed };
  }

  const rank = grp.sorted.findIndex((x) => x >= val - 1e-6) + 1;
  // Auctions have rising bids — don't award Great/Good grade
  const isAuction = item.buying_option === 'auction';
  let grade = null;
  if (!isAuction && grp.count >= 5) {
    if (val <= grp.p10 && discountPct >= 10) grade = 'great';
    else if (val <= grp.p25 && discountPct >= 5) grade = 'good';
    else if (val <= grp.p75) grade = 'fair';
    else grade = 'high';
  }

  return {
    grade,
    rank: rank > 0 ? rank : null,
    groupSize: grp.count,
    discountPct,
    pricedLikeUsed,
  };
}

export function getStorageBuyerNotes(item, marketInfo = null) {
  const notes = [];
  if (item.is_snapshot) {
    let dateLabel = 'earlier snapshot';
    if (item.updated_at) {
      const dt = new Date(item.updated_at);
      if (!Number.isNaN(dt.getTime())) {
        dateLabel = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
      }
    }
    notes.push({
      id: 'snapshot',
      tone: 'warn',
      label: `Snapshot (${dateLabel})`,
      detail: 'Price was recorded in a static snapshot and may have changed or sold out — verify live price before buying.',
    });
  }
  if (marketInfo?.grade === 'check') {
    notes.push({
      id: 'outlier',
      tone: 'warn',
      label: 'Check listing',
      detail: 'Price is under half typical peers — verify capacity, condition, and drive count before buying.',
    });
  }
  if (marketInfo?.pricedLikeUsed) {
    notes.push({
      id: 'priced_like_used',
      tone: 'warn',
      label: 'Priced like used',
      detail: 'Listed as new at or below typical used $/TB — verify SMART data and Seagate FARM hours.',
    });
  }
  if (item.interface === 'SAS' || item.disk_type === 'internal_sas') {
    notes.push({
      id: 'sas',
      tone: 'info',
      label: 'Needs SAS HBA',
      detail: 'SAS interface requires a SAS controller or backplane and will not plug into standard SATA ports.',
    });
  }
  if (item.array_pull) {
    notes.push({
      id: 'array_pull',
      tone: 'warn',
      label: 'Possible array pull',
      detail: 'Title mentions a storage array — may use 520-byte sectors or array firmware that needs reformatting.',
    });
  }
  if (item.recording_tech === 'SMR') {
    notes.push({
      id: 'smr',
      tone: 'warn',
      label: 'SMR drive',
      detail: 'Shingled magnetic recording slows sustained writes and RAID/ZFS rebuilds.',
    });
  } else if (item.recording_tech === 'possible_smr') {
    notes.push({
      id: 'possible_smr',
      tone: 'warn',
      label: 'Possible SMR',
      detail: 'This drive line mixes CMR and SMR models — verify the exact model number before NAS or ZFS use.',
    });
  }
  if (item.pwdis) {
    notes.push({
      id: 'pwdis',
      tone: 'info',
      label: '3.3V pin (PWDIS)',
      detail: 'Some older power supplies require a Molex-to-SATA adapter or taping pin 3 for this drive to spin up.',
    });
  }
  if (item.white_label) {
    notes.push({
      id: 'white_label',
      tone: 'info',
      label: 'White-label',
      detail: 'OEM or shucked drive without standard retail manufacturer warranty.',
    });
  }
  if (item.drive_count && item.drive_count > 1) {
    const perUnit = Number.isFinite(item.price_per_drive) ? `$${item.price_per_drive.toFixed(2)}/drive` : '';
    notes.push({
      id: 'lot',
      tone: 'info',
      label: `${item.drive_count}× lot${perUnit ? ` (${perUnit})` : ''}`,
      detail: `Multi-drive bundle containing ${item.drive_count} drives. Confirm quantity on the retailer page.`,
    });
  }
  return notes;
}

export function getGpuBuyerNotes(item, marketInfo = null) {
  const notes = [];
  if (marketInfo?.grade === 'check') {
    notes.push({
      id: 'outlier',
      tone: 'warn',
      label: 'Check listing',
      detail: 'Price is under half typical peers — confirm the exact card model, VRAM, and condition.',
    });
  }
  if (item.gpu_form === 'sxm') {
    notes.push({
      id: 'sxm',
      tone: 'warn',
      label: 'SXM / OAM module',
      detail: 'Server baseboard accelerator module — does not fit a standard desktop PCIe slot.',
    });
  }
  if (item.gpu_cooling === 'passive') {
    notes.push({
      id: 'passive',
      tone: 'warn',
      label: 'Passive cooling',
      detail: 'No onboard fan — requires high-airflow server chassis cooling or an aftermarket fan shroud.',
    });
  } else if (item.gpu_cooling === 'blower') {
    notes.push({
      id: 'blower',
      tone: 'info',
      label: 'Blower cooler',
      detail: 'Rear-exhaust single fan built for dense multi-GPU workstations and rack cases.',
    });
  }
  if (item.gpu_tdp && item.gpu_tdp <= 75) {
    notes.push({
      id: 'low_power',
      tone: 'info',
      label: `Low power (${item.gpu_tdp}W)`,
      detail: 'Runs at ≤75W — typically powered straight from the PCIe slot without an external PSU cable.',
    });
  }
  if (item.gpu_form === 'low_profile') {
    notes.push({
      id: 'low_profile',
      tone: 'info',
      label: 'Low-profile / SFF',
      detail: 'Half-height compact form factor for slim workstations and small homelab hosts.',
    });
  }
  return notes;
}

export function calcGpuAiBuild(item, { targetVramGb = 0, maxCards = 0, pcieOnly = true } = {}) {
  const target = Number(targetVramGb);
  if (!Number.isFinite(target) || target <= 0) return null;
  const vram = Number(item.vram_gb);
  if (!Number.isFinite(vram) || vram < 4) return null;
  if (pcieOnly && item.gpu_form === 'sxm') return null;

  const cards = Math.max(1, Math.ceil(target / vram));
  const cap = Number(maxCards);
  if (Number.isFinite(cap) && cap > 0 && cards > cap) return null;

  const totalVramGb = Math.round(cards * vram);
  const totalCost = Math.round(cards * item.total_price * 100) / 100;
  const effectivePricePerVramGb = Math.round((totalCost / totalVramGb) * 100) / 100;
  const totalTdp = item.gpu_tdp ? cards * item.gpu_tdp : null;
  const totalBwGbs = item.vram_bw_gbs ? cards * item.vram_bw_gbs : null;
  return {
    cards,
    totalVramGb,
    totalCost,
    effectivePricePerVramGb,
    totalTdp,
    totalBwGbs,
  };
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
