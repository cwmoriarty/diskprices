// Interactive XY Value Scatter Graph (Price vs Performance / Capacity)
// Modeled after PassMark's XY Value Scatter Plot for GPU, CPU, RAM, and Storage tabs.
// Exports pure math helpers (testable in Node) and SVG renderer (browser).

import { computeMedian } from './planner.mjs';

export const SCATTER_SERIES_STYLES = {
  nvidia: { label: 'NVIDIA', cssVar: '--xy-series-1', cls: 'xy-s-1' },
  amd: { label: 'AMD', cssVar: '--xy-series-2', cls: 'xy-s-2' },
  intel: { label: 'Intel', cssVar: '--xy-series-3', cls: 'xy-s-3' },
  hdd: { label: 'HDD', cssVar: '--xy-series-1', cls: 'xy-s-1' },
  ssd: { label: 'SSD', cssVar: '--xy-series-3', cls: 'xy-s-3' },
  external: { label: 'Ext', cssVar: '--xy-series-4', cls: 'xy-s-4' },
  flash: { label: 'Flash', cssVar: '--xy-series-5', cls: 'xy-s-5' },
  ddr5: { label: 'DDR5', cssVar: '--xy-series-1', cls: 'xy-s-1' },
  ddr4: { label: 'DDR4', cssVar: '--xy-series-3', cls: 'xy-s-3' },
  ddr3: { label: 'DDR3', cssVar: '--xy-series-4', cls: 'xy-s-4' },
  ddr2: { label: 'DDR2', cssVar: '--xy-series-5', cls: 'xy-s-5' },
  other: { label: 'Other', cssVar: '--xy-series-5', cls: 'xy-s-5' },
};

export function getScatterYOptions(category) {
  if (category === 'gpu') {
    return [
      { id: 'g3d', label: 'G3D' },
      { id: 'vram', label: 'VRAM' },
      { id: 'fp16', label: 'FP16' },
      { id: 'bw', label: 'BW' },
      { id: 'tok_s', label: 'tok/s' },
      { id: 'gb6_vulkan', label: 'Vulkan' },
      { id: 'gb6_opencl', label: 'OpenCL' },
    ];
  }
  if (category === 'cpu') {
    return [
      { id: 'passmark', label: 'PM' },
      { id: 'gb6_multi', label: 'GB' },
      { id: 'gb6_single', label: 'GB 1T' },
      { id: 'cores', label: 'Cores' },
    ];
  }
  if (category === 'ram') {
    return [
      { id: 'capacity', label: 'GB' },
      { id: 'speed', label: 'MT/s' },
    ];
  }
  return [
    { id: 'capacity', label: 'TB' },
  ];
}

function classifySeries(item, category) {
  if (category === 'gpu') {
    const v = String(item.gpu_vendor || item.brand || '').toLowerCase();
    if (v.includes('nvidia')) return 'nvidia';
    if (v.includes('amd')) return 'amd';
    if (v.includes('intel')) return 'intel';
    return 'other';
  }
  if (category === 'cpu') {
    const b = String(item.brand || item.cpu_model || '').toLowerCase();
    if (b.includes('amd') || b.includes('ryzen') || b.includes('epyc') || b.includes('threadripper')) return 'amd';
    if (b.includes('intel') || b.includes('xeon') || b.includes('core')) return 'intel';
    return 'other';
  }
  if (category === 'ram') {
    const rt = String(item.ram_type || '').toLowerCase();
    if (rt === 'ddr5' || rt === 'ddr4' || rt === 'ddr3' || rt === 'ddr2') return rt;
    return 'other';
  }
  const dt = String(item.disk_type || '');
  if (dt === 'internal_hdd' || dt === 'internal_hdd25' || dt === 'internal_sas' || dt === 'internal_sshd') return 'hdd';
  if (dt === 'm2_nvme' || dt === 'm2_ssd' || dt === 'internal_ssd' || dt === 'u2') return 'ssd';
  if (dt === 'external_hdd' || dt === 'external_hdd25' || dt === 'external_ssd') return 'external';
  return 'flash';
}

function extractYMetric(item, category, yMode) {
  if (category === 'gpu') {
    if (yMode === 'gb6_vulkan') {
      return { y: item.gb6_vulkan, yLabel: 'Vulkan', unitFmt: (p) => `$${p.toFixed(2)}/Vulkan`, ratio: item.price_per_gb6_vulkan_1k };
    }
    if (yMode === 'gb6_opencl') {
      return { y: item.gb6_opencl, yLabel: 'OpenCL', unitFmt: (p) => `$${p.toFixed(2)}/OpenCL`, ratio: item.price_per_gb6_opencl_1k };
    }
    if (yMode === 'vram') {
      return { y: item.vram_gb, yLabel: 'VRAM', unitFmt: (p) => `$${p.toFixed(2)}/VRAM`, ratio: item.price_per_vram_gb };
    }
    if (yMode === 'fp16') {
      return { y: item.fp16_tflops, yLabel: 'FP16', unitFmt: (p) => `$${p.toFixed(2)}/TFLOP`, ratio: item.price_per_tflop };
    }
    if (yMode === 'bw') {
      const ratio = item.vram_bw_gbs > 0 ? (item.total_price / item.vram_bw_gbs) * 100 : null;
      return { y: item.vram_bw_gbs, yLabel: 'BW', unitFmt: (p) => `$${p.toFixed(2)}/100 GB/s`, ratio };
    }
    if (yMode === 'tok_s') {
      return { y: item.est_tok_s, yLabel: 'tok/s', unitFmt: (p) => `$${p.toFixed(2)}/(tok/s)`, ratio: item.price_per_tok_s };
    }
    return { y: item.g3d_score, yLabel: 'G3D', unitFmt: (p) => `$${p.toFixed(2)}/G3D`, ratio: item.price_per_g3d_1k };
  }
  if (category === 'cpu') {
    if (yMode === 'gb6_multi') {
      return { y: item.gb6_multi, yLabel: 'GB', unitFmt: (p) => `$${p.toFixed(2)}/GB`, ratio: item.price_per_gb6_1k };
    }
    if (yMode === 'gb6_single') {
      return { y: item.gb6_single, yLabel: 'GB 1T', unitFmt: (p) => `$${p.toFixed(2)}/GB 1T`, ratio: item.price_per_gb6_single_1k };
    }
    if (yMode === 'cores') {
      return { y: item.cpu_cores, yLabel: 'Cores', unitFmt: (p) => `$${p.toFixed(2)}/core`, ratio: item.price_per_core };
    }
    return { y: item.passmark_score, yLabel: 'PM', unitFmt: (p) => `$${p.toFixed(2)}/PM`, ratio: item.price_per_passmark_1k };
  }
  if (category === 'ram') {
    if (yMode === 'speed') {
      return { y: item.speed_mts, yLabel: 'MT/s', unitFmt: () => `$${item.price_per_gb.toFixed(2)}/GB`, ratio: item.price_per_gb };
    }
    return { y: item.capacity_gb, yLabel: 'GB', unitFmt: (p) => `$${p.toFixed(2)}/GB`, ratio: item.price_per_gb };
  }
  const tb = item.capacity_gb ? item.capacity_gb / 1000 : null;
  return { y: tb, yLabel: 'TB', unitFmt: (p) => `$${p.toFixed(2)}/TB`, ratio: item.price_per_tb };
}

function shortLabelForItem(item, category) {
  if (category === 'gpu') {
    const raw = item.gpu_model || item.title || '';
    return raw
      .replace(/^NVIDIA\s+(GeForce\s+)?/i, '')
      .replace(/^AMD\s+(Radeon\s+)?/i, '')
      .replace(/^Intel\s+/i, '')
      .slice(0, 22);
  }
  if (category === 'cpu') {
    const raw = item.cpu_model || item.title || '';
    return raw
      .replace(/^AMD\s+/i, '')
      .replace(/^Intel\s+/i, '')
      .slice(0, 22);
  }
  if (category === 'ram') {
    const gen = (item.ram_type || '').toUpperCase();
    const speed = item.speed_mts ? ` ${item.speed_mts}` : '';
    return `${Math.round(item.capacity_gb)}GB ${gen}${speed}`.trim();
  }
  const dc = item.drive_count && item.drive_count > 1 ? item.drive_count : 1;
  const perDriveGb = dc > 1 ? item.capacity_gb / dc : item.capacity_gb;
  const unitCap = perDriveGb >= 1000
    ? `${Number((perDriveGb / 1000).toFixed(1))}TB`
    : `${Math.round(perDriveGb)}GB`;
  const capLabel = dc > 1 ? `${dc}×${unitCap}` : unitCap;
  const kind = item.disk_type === 'm2_nvme' ? 'NVMe' : item.technology || '';
  const brandShort = String(item.brand || '').replace(/^Western Digital$/i, 'WD').replace(/^Silicon Power$/i, 'SP');
  return [capLabel, kind, brandShort].filter(Boolean).join(' ').slice(0, 20).trim();
}

export function computeParetoFrontier(points) {
  if (!Array.isArray(points) || points.length === 0) return [];
  const sorted = [...points].sort((a, b) => a.x - b.x || b.y - a.y);
  const frontier = [];
  let maxY = -Infinity;
  for (const pt of sorted) {
    if (pt.y > maxY) {
      frontier.push(pt);
      maxY = pt.y;
    }
  }
  return frontier;
}

export function niceTicks(minVal, maxVal, count = 5, logScale = false) {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal) || maxVal <= minVal) {
    return [minVal || 0];
  }
  if (logScale && minVal > 0) {
    const logMin = Math.floor(Math.log10(minVal));
    const logMax = Math.ceil(Math.log10(maxVal));
    const ticks = [];
    const mults = logMax - logMin <= 2 ? [1, 2, 5] : [1, 3];
    for (let exp = logMin; exp <= logMax; exp++) {
      const base = 10 ** exp;
      for (const m of mults) {
        const v = base * m;
        if (v >= minVal * 0.99 && v <= maxVal * 1.01) ticks.push(v);
      }
    }
    if (ticks.length < 2) return [minVal, maxVal];
    return ticks;
  }

  const range = maxVal - minVal;
  const rawStep = range / Math.max(2, count);
  const mag = 10 ** Math.floor(Math.log10(rawStep));
  const norm = rawStep / mag;
  const stepMult = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = stepMult * mag;
  const start = Math.ceil(minVal / step) * step;
  const ticks = [];
  for (let v = start; v <= maxVal + step * 0.001; v += step) {
    ticks.push(Number(v.toPrecision(6)));
  }
  return ticks.length >= 2 ? ticks : [minVal, maxVal];
}

export function fmtCompactAxisVal(v, kind = 'number') {
  if (!Number.isFinite(v)) return '';
  if (kind === 'price') {
    if (v >= 10000) return `$${(v / 1000).toFixed(0)}k`;
    if (v >= 1000) return `$${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
    return `$${Math.round(v)}`;
  }
  if (kind === 'tb') {
    return v >= 1 ? `${Number(v.toFixed(1))} TB` : `${Math.round(v * 1000)} GB`;
  }
  if (kind === 'gb') {
    return `${Math.round(v)} GB`;
  }
  if (kind === 'tflop') {
    return `${v >= 100 ? Math.round(v) : Number(v.toFixed(1))} TF`;
  }
  if (kind === 'bw') {
    return `${Math.round(v)} GB/s`;
  }
  if (kind === 'tok_s') {
    return `${Math.round(v)} tok/s`;
  }
  if (v >= 100000) return `${Math.round(v / 1000)}k`;
  if (v >= 10000) return `${(v / 1000).toFixed(0)}k`;
  if (v >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
  return String(Math.round(v));
}

export function buildScatterModel(items, {
  category = 'gpu',
  yMode = 'g3d',
  logX = false,
  clipOutliers = true,
  hiddenSeries = new Set(),
  maxPoints = 25,
} = {}) {
  const allPoints = [];
  const seriesCounts = new Map();
  let yLabel = '';

  for (const item of items || []) {
    const x = Number(item.total_price);
    const meta = extractYMetric(item, category, yMode);
    if (!yLabel) yLabel = meta.yLabel;
    const y = Number(meta.y);
    if (!Number.isFinite(x) || x <= 0 || !Number.isFinite(y) || y <= 0) continue;

    const series = classifySeries(item, category);
    seriesCounts.set(series, (seriesCounts.get(series) || 0) + 1);
    if (hiddenSeries && hiddenSeries.has(series)) continue;

    allPoints.push({
      id: item.id,
      item,
      x,
      y,
      series,
      ratio: Number.isFinite(meta.ratio) && meta.ratio > 0 ? meta.ratio : x / y,
      valueText: Number.isFinite(meta.ratio) && meta.ratio > 0 ? meta.unitFmt(meta.ratio) : `$${x.toFixed(0)}`,
      shortLabel: shortLabelForItem(item, category),
    });
  }

  const seriesList = [...seriesCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => ({
      id,
      count,
      label: SCATTER_SERIES_STYLES[id]?.label || id,
      cssVar: SCATTER_SERIES_STYLES[id]?.cssVar || '--xy-series-5',
      cls: SCATTER_SERIES_STYLES[id]?.cls || 'xy-s-5',
      hidden: Boolean(hiddenSeries && hiddenSeries.has(id)),
    }));

  if (allPoints.length === 0) {
    return {
      points: [],
      frontier: [],
      frontierIds: new Set(),
      seriesList,
      clippedCount: 0,
      hasExtremeOutliers: false,
      xMin: 0,
      xMax: 100,
      yMin: 0,
      yMax: 100,
      yLabel: yLabel || 'Score',
      medianSlope: null,
      logX,
    };
  }

  let points = allPoints;

  // Median value ray (y / x) — points above-left beat market median
  const slopes = points.map((p) => p.y / p.x);
  const medianSlope = computeMedian(slopes);

  let frontier = computeParetoFrontier(points);
  let frontierIds = new Set(frontier.map((p) => p.id));

  // Cap plotted points at maxPoints (default 25), keeping frontier leaders + evenly spaced value spread
  if (Number.isFinite(maxPoints) && maxPoints > 0 && points.length > maxPoints) {
    const picked = [];
    const pickedIds = new Set();
    const frontierCap = Math.min(frontier.length, Math.max(1, Math.min(12, maxPoints)));
    if (frontier.length <= frontierCap) {
      for (const p of frontier) {
        picked.push(p);
        pickedIds.add(p.id);
      }
    } else {
      for (let i = 0; i < frontierCap; i++) {
        const idx = Math.round((i * (frontier.length - 1)) / Math.max(1, frontierCap - 1));
        const p = frontier[idx];
        if (p && !pickedIds.has(p.id)) {
          picked.push(p);
          pickedIds.add(p.id);
        }
      }
    }

    const remaining = points
      .filter((p) => !pickedIds.has(p.id))
      .sort((a, b) => a.ratio - b.ratio);
    const slots = maxPoints - picked.length;
    if (slots > 0 && remaining.length > 0) {
      if (remaining.length <= slots) {
        for (const p of remaining) {
          picked.push(p);
          pickedIds.add(p.id);
        }
      } else {
        for (let i = 0; i < slots; i++) {
          const idx = Math.round((i * (remaining.length - 1)) / Math.max(1, slots - 1));
          const p = remaining[idx];
          if (p && !pickedIds.has(p.id)) {
            picked.push(p);
            pickedIds.add(p.id);
          }
        }
      }
    }
    points = picked;
    frontier = computeParetoFrontier(points);
    frontierIds = new Set(frontier.map((p) => p.id));
  }

  // If fewer than 10% of plotted dots sit above a price point, cap the X-axis there and pin them to the far right edge
  const plotXs = points.map((p) => p.x).sort((a, b) => a - b);
  const rawMaxX = plotXs[plotXs.length - 1];
  const maxAboveCount = Math.floor((plotXs.length - 1) * 0.1);
  const cutIdx = Math.max(0, plotXs.length - 1 - maxAboveCount);
  const p90X = plotXs[cutIdx] ?? rawMaxX;
  const hasExtremeOutliers = maxAboveCount >= 1 && rawMaxX > p90X;

  let clippedCount = 0;
  for (const pt of points) {
    const isEdge = Boolean(clipOutliers && hasExtremeOutliers && pt.x > p90X);
    pt.clamped = isEdge;
    if (isEdge) clippedCount += 1;
    const slope = pt.y / pt.x;
    if (frontierIds.has(pt.id) || (medianSlope && slope >= medianSlope * 1.15)) {
      pt.valueTier = 'great';
    } else if (medianSlope && slope <= medianSlope * 0.75) {
      pt.valueTier = 'bad';
    } else {
      pt.valueTier = 'neutral';
    }
  }

  const inChartPoints = points.filter((p) => !p.clamped);
  const scalePoints = inChartPoints.length > 0 ? inChartPoints : points;
  const visXs = scalePoints.map((p) => p.x);
  const visYs = scalePoints.map((p) => p.y).sort((a, b) => a - b);
  const minXRaw = Math.min(...visXs);
  const maxXRaw = Math.max(...visXs);
  const minYRaw = visYs[0];
  let maxYRaw = visYs[visYs.length - 1];
  if (clipOutliers && visYs.length >= 6) {
    const p90YIdx = Math.max(0, visYs.length - 1 - Math.floor((visYs.length - 1) * 0.1));
    const p90Y = visYs[p90YIdx];
    if (p90Y > 0 && maxYRaw > p90Y * 2.2) {
      maxYRaw = p90Y;
    }
  }

  const xMin = logX ? Math.max(1, minXRaw * 0.85) : Math.max(0, minXRaw - (maxXRaw - minXRaw) * 0.04);
  const xMax = logX ? maxXRaw * 1.15 : maxXRaw + Math.max(10, (maxXRaw - minXRaw) * 0.06);
  const yMin = 0;
  const yMax = maxYRaw * 1.08;

  for (const pt of points) {
    pt.clampedY = Boolean(clipOutliers && pt.y > yMax);
  }

  // Keep the frontier line inside the chart scale (exclude far-edge clamped points from the polyline)
  frontier = computeParetoFrontier(inChartPoints.filter((p) => !p.clampedY));
  frontierIds = new Set(frontier.map((p) => p.id));

  return {
    points,
    frontier,
    frontierIds,
    seriesList,
    clippedCount,
    hasExtremeOutliers,
    xMin,
    xMax,
    yMin,
    yMax,
    minYRaw,
    yLabel,
    medianSlope,
    logX,
  };
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}, text = '') {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  }
  if (text) el.textContent = text;
  return el;
}

export function renderScatterSvg({
  svg,
  tooltip,
  model,
  category,
  yMode,
  selectedId = null,
  pinnedIds = new Set(),
  savedMap = {},
  onSelect,
}) {
  if (!svg) return;
  const width = Math.max(320, Math.round(svg.clientWidth || svg.parentElement?.clientWidth || 760));
  const height = width < 520 ? 270 : 320;
  const pad = { top: 20, right: 20, bottom: 40, left: width < 520 ? 50 : 62 };
  const plotW = Math.max(120, width - pad.left - pad.right);
  const plotH = Math.max(120, height - pad.top - pad.bottom);

  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.replaceChildren();

  if (!model || model.points.length === 0) {
    svg.append(
      svgEl('text', {
        x: width / 2,
        y: height / 2,
        'text-anchor': 'middle',
        class: 'xy-empty-text',
      }, 'No points.')
    );
    if (tooltip) tooltip.hidden = true;
    return;
  }

  const mapX = (x) => {
    if (model.logX) {
      const lMin = Math.log10(Math.max(1, model.xMin));
      const lMax = Math.log10(Math.max(model.xMin + 1, model.xMax));
      const t = (Math.log10(Math.max(1, x)) - lMin) / Math.max(1e-6, lMax - lMin);
      return pad.left + Math.max(0, Math.min(1, t)) * plotW;
    }
    const t = (x - model.xMin) / Math.max(1e-6, model.xMax - model.xMin);
    return pad.left + Math.max(0, Math.min(1, t)) * plotW;
  };

  const mapY = (y) => {
    const t = (y - model.yMin) / Math.max(1e-6, model.yMax - model.yMin);
    return pad.top + plotH - Math.max(0, Math.min(1, t)) * plotH;
  };

  const yKind = category === 'storage'
    ? 'tb'
    : (category === 'ram' && yMode === 'capacity') || (category === 'gpu' && yMode === 'vram')
      ? 'gb'
      : category === 'gpu' && yMode === 'fp16'
        ? 'tflop'
        : category === 'gpu' && yMode === 'bw'
          ? 'bw'
          : category === 'gpu' && yMode === 'tok_s'
            ? 'tok_s'
            : 'number';

  // Grid & axes
  const gridGroup = svgEl('g', { class: 'xy-grid' });
  const xTicks = niceTicks(model.xMin, model.xMax, width < 520 ? 4 : 6, model.logX);
  const yTicks = niceTicks(model.yMin, model.yMax, 5, false);

  for (const xt of xTicks) {
    const px = mapX(xt);
    gridGroup.append(svgEl('line', { x1: px, y1: pad.top, x2: px, y2: pad.top + plotH, class: 'xy-grid-line' }));
    gridGroup.append(svgEl('text', { x: px, y: pad.top + plotH + 16, 'text-anchor': 'middle', class: 'xy-tick-label' }, fmtCompactAxisVal(xt, 'price')));
  }
  for (const yt of yTicks) {
    const py = mapY(yt);
    gridGroup.append(svgEl('line', { x1: pad.left, y1: py, x2: pad.left + plotW, y2: py, class: 'xy-grid-line' }));
    gridGroup.append(svgEl('text', { x: pad.left - 8, y: py + 3.5, 'text-anchor': 'end', class: 'xy-tick-label' }, fmtCompactAxisVal(yt, yKind)));
  }

  // Axis border lines & titles
  gridGroup.append(svgEl('line', { x1: pad.left, y1: pad.top + plotH, x2: pad.left + plotW, y2: pad.top + plotH, class: 'xy-axis-line' }));
  gridGroup.append(svgEl('line', { x1: pad.left, y1: pad.top, x2: pad.left, y2: pad.top + plotH, class: 'xy-axis-line' }));
  gridGroup.append(svgEl('text', {
    x: pad.left + plotW / 2,
    y: height - 6,
    'text-anchor': 'middle',
    class: 'xy-axis-title',
  }, model.logX ? '$ (log)' : '$'));
  gridGroup.append(svgEl('text', {
    x: 13,
    y: pad.top + plotH / 2,
    'text-anchor': 'middle',
    transform: `rotate(-90 13 ${pad.top + plotH / 2})`,
    class: 'xy-axis-title',
  }, model.yLabel));

  // Top-left value direction cue
  gridGroup.append(svgEl('text', {
    x: pad.left + 8,
    y: pad.top + 13,
    class: 'xy-best-cue',
  }, '↖ Best'));
  svg.append(gridGroup);

  // Median value reference line (linear scale only so straight ray is mathematically accurate)
  if (!model.logX && model.medianSlope && model.medianSlope > 0) {
    const endX = Math.min(model.xMax, model.yMax / model.medianSlope);
    const endY = endX * model.medianSlope;
    if (endX > model.xMin && endY > 0) {
      const refGroup = svgEl('g', { class: 'xy-ref-group' });
      refGroup.append(svgEl('line', {
        x1: mapX(model.xMin),
        y1: mapY(model.xMin * model.medianSlope),
        x2: mapX(endX),
        y2: mapY(endY),
        class: 'xy-median-ray',
      }));
      svg.append(refGroup);
    }
  }

  // Pareto Best-Value Frontier curve
  if (model.frontier.length >= 2) {
    const pathD = model.frontier
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${mapX(pt.x).toFixed(1)} ${mapY(pt.y).toFixed(1)}`)
      .join(' ');
    svg.append(svgEl('path', { d: pathD, class: 'xy-frontier-line' }));
  }

  const showTooltipFor = (pt, cx, cy) => {
    if (!tooltip) return;
    tooltip.replaceChildren();
    const title = document.createElement('div');
    title.className = 'xy-tip-title';
    title.textContent = pt.item.gpu_model || pt.item.cpu_model || pt.item.title;

    const metrics = document.createElement('div');
    metrics.className = 'xy-tip-metrics';
    const yStr = yKind === 'tb'
      ? `${Number(pt.y.toFixed(2))} TB`
      : yKind === 'gb'
        ? `${Math.round(pt.y)} GB`
        : yKind === 'tflop'
          ? `${Number(pt.y.toFixed(1))} TF`
          : yKind === 'bw'
            ? `${Math.round(pt.y)} GB/s`
            : yKind === 'tok_s'
              ? `~${Number(pt.y.toFixed(1))} tok/s`
              : Math.round(pt.y).toLocaleString();
    metrics.textContent = `$${pt.x.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · ${yStr} · ${pt.valueText}`;

    const sub = document.createElement('div');
    sub.className = 'xy-tip-sub';
    const bits = [pt.item.retailer_name, pt.item.condition];
    if (category === 'gpu' && pt.item.vram_gb) bits.push(`${pt.item.vram_gb}GB ${pt.item.vram_type || ''}`.trim());
    if (category === 'cpu' && pt.item.cpu_socket) bits.push(pt.item.cpu_socket);
    if (category === 'storage' && pt.item.recording_tech) {
      bits.push(pt.item.recording_tech === 'possible_smr' ? 'Possible SMR' : pt.item.recording_tech);
    }
    if (category === 'ram' && pt.item.kit_label) bits.push(pt.item.kit_label);
    sub.textContent = bits.filter(Boolean).join(' · ');

    tooltip.append(title, metrics, sub);
    tooltip.hidden = false;

    const tipW = tooltip.offsetWidth || 230;
    const tipH = tooltip.offsetHeight || 68;
    const left = cx + 14 + tipW > width - 8 ? Math.max(8, cx - tipW - 14) : cx + 14;
    const top = cy - tipH - 12 < 4 ? Math.min(height - tipH - 4, cy + 14) : cy - tipH - 12;
    tooltip.style.left = `${Math.round(left)}px`;
    tooltip.style.top = `${Math.round(top)}px`;
  };

  const hideTooltip = () => {
    if (tooltip) tooltip.hidden = true;
  };

  // Draw dots: non-frontier first, then frontier, then selected on top
  const ordered = [...model.points].sort((a, b) => {
    const aSel = a.id === selectedId ? 2 : model.frontierIds.has(a.id) ? 1 : 0;
    const bSel = b.id === selectedId ? 2 : model.frontierIds.has(b.id) ? 1 : 0;
    return aSel - bSel;
  });

  const dotsGroup = svgEl('g', { class: 'xy-dots' });
  const placedLabels = [];

  for (const pt of ordered) {
    const cx = pt.clamped ? pad.left + plotW : mapX(pt.x);
    const cy = pt.clampedY ? pad.top + 6 : mapY(pt.y);
    const isFrontier = model.frontierIds.has(pt.id);
    const isSelected = pt.id === selectedId;
    const isPinned = pinnedIds.has(pt.id);
    const isSaved = Boolean(savedMap[pt.id]);
    const seriesCls = SCATTER_SERIES_STYLES[pt.series]?.cls || 'xy-s-5';

    const r = isSelected ? 6.5 : isFrontier ? 5.2 : 4.2;
    const classes = ['xy-dot', seriesCls];
    if (isFrontier) classes.push('is-frontier');
    if (pt.clamped || pt.clampedY) classes.push('is-edge');
    if (pt.valueTier === 'great') classes.push('is-great-value');
    else if (pt.valueTier === 'bad') classes.push('is-bad-value');
    if (isSelected) classes.push('is-selected');
    if (isPinned || isSaved) classes.push('is-marked');

    if (isSelected) {
      dotsGroup.append(svgEl('circle', { cx, cy, r: 10.5, class: 'xy-selected-ring' }));
    }

    const dot = svgEl('circle', {
      cx: cx.toFixed(1),
      cy: cy.toFixed(1),
      r,
      class: classes.join(' '),
      role: 'button',
      tabindex: isFrontier || isSelected || ordered.length <= 60 ? '0' : '-1',
      'aria-label': `${pt.item.gpu_model || pt.item.cpu_model || pt.item.title}, $${pt.x.toFixed(2)}, ${pt.valueText}`,
      'data-id': pt.id,
    });

    dot.addEventListener('pointerenter', () => showTooltipFor(pt, cx, cy));
    dot.addEventListener('focus', () => showTooltipFor(pt, cx, cy));
    dot.addEventListener('pointerleave', hideTooltip);
    dot.addEventListener('blur', hideTooltip);
    dot.addEventListener('click', (e) => {
      e.stopPropagation();
      if (onSelect) onSelect(pt);
    });
    dot.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (onSelect) onSelect(pt);
      } else if (e.key === 'Escape') {
        hideTooltip();
      }
    });

    dotsGroup.append(dot);
  }
  svg.append(dotsGroup);

  // Non-overlapping callout labels for key frontier leaders (desktop viewports)
  if (width >= 560 && model.frontier.length > 0) {
    const labelsGroup = svgEl('g', { class: 'xy-labels', 'aria-hidden': 'true' });
    const step = Math.max(1, Math.floor(model.frontier.length / 6));
    const candidates = model.frontier.filter((_, idx) => idx === 0 || idx === model.frontier.length - 1 || idx % step === 0);
    const plottedDotCoords = model.points.map((p) => ({
      id: p.id,
      x: p.clamped ? pad.left + plotW : mapX(p.x),
      y: p.clampedY ? pad.top + 6 : mapY(p.y),
    }));

    for (const pt of candidates) {
      const cx = pt.clamped ? pad.left + plotW : mapX(pt.x);
      const cy = pt.clampedY ? pad.top + 6 : mapY(pt.y);
      const approxW = Math.min(140, pt.shortLabel.length * 6.8 + 8);
      const preferRight = cx <= pad.left + plotW * 0.68;
      const offsets = preferRight
        ? [
            { dx: 10, dy: -8, anchor: 'start' },
            { dx: -10, dy: -8, anchor: 'end' },
            { dx: 10, dy: 16, anchor: 'start' },
          ]
        : [
            { dx: -10, dy: -8, anchor: 'end' },
            { dx: 10, dy: -8, anchor: 'start' },
            { dx: -10, dy: 16, anchor: 'end' },
          ];

      let chosen = null;
      for (const opt of offsets) {
        const lx = cx + opt.dx;
        const ly = Math.max(pad.top + 14, Math.min(pad.top + plotH - 4, cy + opt.dy));
        const box = {
          x1: opt.anchor === 'end' ? lx - approxW : lx,
          x2: opt.anchor === 'end' ? lx : lx + approxW,
          y1: ly - 12,
          y2: ly + 4,
        };
        if (box.x1 < pad.left + 2 || box.x2 > pad.left + plotW - 2) continue;
        const hitsLabel = placedLabels.some((b) => !(box.x2 < b.x1 - 8 || box.x1 > b.x2 + 8 || box.y2 < b.y1 - 6 || box.y1 > b.y2 + 6));
        if (hitsLabel) continue;
        const hitsDot = plottedDotCoords.some((d) => d.id !== pt.id && d.x >= box.x1 - 7 && d.x <= box.x2 + 7 && d.y >= box.y1 - 7 && d.y <= box.y2 + 7);
        if (hitsDot) continue;
        chosen = { lx, ly, anchor: opt.anchor, box };
        break;
      }
      if (!chosen) continue;
      placedLabels.push(chosen.box);
      labelsGroup.append(svgEl('text', {
        x: chosen.lx.toFixed(1),
        y: chosen.ly.toFixed(1),
        'text-anchor': chosen.anchor,
        class: 'xy-point-label',
      }, pt.shortLabel));
    }
    svg.append(labelsGroup);
  }
}
