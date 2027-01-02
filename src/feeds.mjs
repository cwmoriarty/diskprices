// Live Hardware Deals RSS 2.0 & JSON Feed 1.1 generator.
// Ranks live price drops and deep below-median value deals across Storage, RAM, CPUs, and GPUs.

import { buildPeerMedians, getCpuMetricValue, getGpuMetricValue, getPeerDiscountPct } from '../public/planner.mjs';
import { buildRetailerCheckLinks, decorateOutboundListingUrl } from '../public/affiliate.mjs';
import { DOMAIN_CONFIG, SITE_ORIGIN } from './seo.mjs';

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmtMoney(n, currency = 'USD') {
  const sym = currency === 'GBP' ? '£' : currency === 'EUR' ? '€' : currency === 'JPY' ? '¥' : currency === 'INR' ? '₹' : '$';
  return `${sym}${Number(n).toFixed(2)}`;
}

function formatUnitMetric(item) {
  if (item.category === 'storage') return `${fmtMoney(item.price_per_tb, item.currency)}/TB`;
  if (item.category === 'ram') return `${fmtMoney(item.price_per_gb, item.currency)}/GB`;
  if (item.category === 'cpu') {
    const v = getCpuMetricValue(item, 'passmark');
    return Number.isFinite(v) ? `${fmtMoney(v, item.currency)}/PM` : fmtMoney(item.total_price, item.currency);
  }
  if (item.category === 'gpu') {
    const v = getGpuMetricValue(item, 'g3d');
    if (Number.isFinite(v)) return `${fmtMoney(v, item.currency)}/G3D`;
    if (Number.isFinite(item.price_per_vram_gb)) return `${fmtMoney(item.price_per_vram_gb, item.currency)}/VRAM`;
    return fmtMoney(item.total_price, item.currency);
  }
  return fmtMoney(item.total_price, item.currency);
}

function formatSpecsLine(item) {
  const bits = [];
  if (item.category === 'storage') {
    const cap = item.capacity_gb >= 1000 ? `${Number((item.capacity_gb / 1000).toFixed(1))} TB` : `${Math.round(item.capacity_gb)} GB`;
    bits.push(cap);
    if (item.form_factor) bits.push(item.form_factor);
    if (item.interface) bits.push(item.interface);
    if (item.recording_tech) bits.push(item.recording_tech);
    if (item.warranty) bits.push(`${item.warranty} warranty`);
  } else if (item.category === 'ram') {
    bits.push(`${Math.round(item.capacity_gb)} GB`);
    if (item.kit_label) bits.push(item.kit_label);
    if (item.ram_type) bits.push(item.ram_type.toUpperCase());
    if (item.speed_mts) bits.push(`${item.speed_mts} MT/s`);
    if (item.ecc) bits.push('ECC');
  } else if (item.category === 'cpu') {
    if (item.cpu_cores) bits.push(item.cpu_threads ? `${item.cpu_cores}C/${item.cpu_threads}T` : `${item.cpu_cores}C`);
    if (item.cpu_socket) bits.push(item.cpu_socket);
    if (item.passmark_score) bits.push(`PassMark ${item.passmark_score.toLocaleString()}`);
    if (item.gb6_multi) bits.push(`GB ${item.gb6_multi.toLocaleString()}`);
  } else if (item.category === 'gpu') {
    if (item.vram_gb) bits.push(`${item.vram_gb} GB ${item.vram_type || ''}`.trim());
    if (item.g3d_score) bits.push(`G3D ${item.g3d_score.toLocaleString()}`);
    if (item.gb6_vulkan) bits.push(`GB ${item.gb6_vulkan.toLocaleString()}`);
    if (item.gpu_tier) bits.push(item.gpu_tier);
  }
  if (item.condition) bits.push(item.condition);
  if (item.retailer_name) bits.push(item.retailer_name);
  return bits.join(' · ');
}

function categoryPageUrl(category) {
  if (category === 'ram') return 'https://ramprices.app/';
  if (category === 'cpu') return 'https://cpuprices.app/';
  if (category === 'gpu') return `${SITE_ORIGIN}/gpus`;
  return `${SITE_ORIGIN}/`;
}

export function selectTopDeals({ storage = [], ram = [], cpu = [], gpu = [] }, { scope = 'all', limit = 40 } = {}) {
  const byCategory = { storage, ram, cpu, gpu };
  const cats = scope === 'all' || scope === 'drops' ? ['storage', 'ram', 'cpu', 'gpu'] : [scope];
  const scored = [];

  for (const cat of cats) {
    const items = byCategory[cat] || [];
    if (items.length === 0) continue;
    const metricKey = cat === 'gpu' ? 'g3d' : 'passmark';
    const medians = buildPeerMedians(items, cat, metricKey);

    for (const item of items) {
      if (!item || !item.url || !(item.total_price > 0) || item.is_snapshot) continue;
      const discountPct = getPeerDiscountPct(item, cat, medians, metricKey);
      const dropAmt = item.prev_price && item.prev_price - item.total_price >= 1
        ? Number((item.prev_price - item.total_price).toFixed(2))
        : 0;
      const dropPct = dropAmt > 0 ? Math.round((dropAmt / item.prev_price) * 100) : 0;

      if (scope === 'drops' && dropAmt <= 0) continue;
      if (scope !== 'drops' && discountPct < 10 && dropAmt <= 0) continue;

      // Composite deal score: prioritize real price drops + steep below-median percentage
      const score = dropPct * 2.2 + discountPct;
      scored.push({ item, cat, discountPct, dropAmt, dropPct, score });
    }
  }

  // Fallback for drops feed or tiny category: fill with top best-value items if fewer than 10 qualify
  if (scored.length < 10) {
    const seenIds = new Set(scored.map((s) => s.item.id));
    for (const cat of cats) {
      const items = (byCategory[cat] || []).slice(0, 15);
      const metricKey = cat === 'gpu' ? 'g3d' : 'passmark';
      const medians = buildPeerMedians(byCategory[cat] || [], cat, metricKey);
      for (const item of items) {
        if (!item?.url || item.is_snapshot || seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        const discountPct = getPeerDiscountPct(item, cat, medians, metricKey);
        scored.push({ item, cat, discountPct, dropAmt: 0, dropPct: 0, score: discountPct });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.price_per_gb - b.item.price_per_gb);

  // For 'all' scope, interleave categories so one category doesn't dominate all top slots
  if (scope === 'all') {
    const buckets = new Map();
    for (const entry of scored) {
      if (!buckets.has(entry.cat)) buckets.set(entry.cat, []);
      buckets.get(entry.cat).push(entry);
    }
    const balanced = [];
    let round = 0;
    while (balanced.length < limit) {
      let added = false;
      for (const cat of ['storage', 'gpu', 'cpu', 'ram']) {
        const list = buckets.get(cat);
        if (list && round < list.length) {
          balanced.push(list[round]);
          added = true;
          if (balanced.length >= limit) break;
        }
      }
      if (!added) break;
      round++;
    }
    return balanced;
  }

  return scored.slice(0, limit);
}

const FEED_META = {
  all: {
    title: 'diskprices.app — Top Hardware Deals (Disk, RAM, CPU & GPU)',
    description: 'Live below-median deals and price drops across storage drives, RAM, CPUs, and GPUs from independent retailers.',
    feedPath: '/rss.xml',
    sitePath: '/',
  },
  storage: {
    title: 'diskprices.app — Best Hard Drive & SSD Deals ($/TB)',
    description: 'Live hard drive, NAS CMR HDD, and NVMe SSD deals ranked by discount below peer median price per TB.',
    feedPath: '/feeds/storage.xml',
    sitePath: '/storage',
  },
  ram: {
    title: 'diskprices.app — Best RAM Deals ($/GB)',
    description: 'Live DDR5, DDR4, and ECC server RAM deals ranked by discount below peer median price per GB.',
    feedPath: '/feeds/ram.xml',
    sitePath: '/ram',
  },
  cpu: {
    title: 'diskprices.app — Best CPU Value Deals ($/PM)',
    description: 'Live AMD Ryzen, Intel Core, EPYC, and Xeon processor deals ranked by benchmark value.',
    feedPath: '/feeds/cpus.xml',
    sitePath: '/cpus',
  },
  gpu: {
    title: 'diskprices.app — Best GPU Value Deals ($/G3D & $/VRAM)',
    description: 'Live GeForce RTX, Radeon RX, workstation, and AI GPU deals ranked by G3D Mark and $/VRAM.',
    feedPath: '/feeds/gpus.xml',
    sitePath: '/gpus',
  },
  drops: {
    title: 'diskprices.app — Live Hardware Price Drops',
    description: 'Freshly detected price drops across hard drives, SSDs, RAM, CPUs, and GPUs.',
    feedPath: '/feeds/drops.xml',
    sitePath: '/',
  },
};

function safeHttpUrl(rawUrl, fallback = '') {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return fallback;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href;
  } catch {}
  return fallback;
}

function buildDealEntry(entry, affiliateCfg, generatedAt) {
  const { item, cat, discountPct, dropAmt } = entry;
  const unitText = formatUnitMetric(item);
  const priceText = fmtMoney(item.total_price, item.currency);
  const badge = dropAmt >= 1
    ? `↓ -${fmtMoney(dropAmt, item.currency)}`
    : discountPct >= 10
      ? `-${discountPct}% vs median`
      : 'Top value';

  const title = `[${badge}] ${unitText} · ${item.title} — ${priceText} (${item.retailer_name})`;
  const pageLink = categoryPageUrl(cat);
  const primary = decorateOutboundListingUrl(item, affiliateCfg, { placement: 'rss' });
  const primaryUrl = safeHttpUrl(primary.url, pageLink);
  const checks = buildRetailerCheckLinks(item, cat, affiliateCfg, { placement: 'rss' });
  const rawAmzCheck = checks.find((c) => c.id === 'amazon');
  const amzUrl = rawAmzCheck ? safeHttpUrl(rawAmzCheck.url, '') : '';
  const specs = formatSpecsLine(item);
  const pubIso = item.updated_at || generatedAt || new Date().toISOString();

  // Stable GUID keyed by listing ID + whole-dollar price so RSS clients only re-alert on genuine price changes
  const guid = `diskprices:${item.id}:${Math.round(item.total_price)}`;

  const summaryHtml = [
    `<p><strong>${escapeXml(unitText)}</strong> — <strong>${escapeXml(priceText)}</strong>${dropAmt >= 1 ? ` (down from ${escapeXml(fmtMoney(item.prev_price, item.currency))})` : ''}${discountPct >= 10 ? ` · ${discountPct}% below peer median` : ''}.</p>`,
    `<p>${escapeXml(specs)}</p>`,
    `<p><a href="${escapeXml(primaryUrl)}">View listing at ${escapeXml(item.retailer_name)}</a>${amzUrl ? ` · <a href="${escapeXml(amzUrl)}">Check price on Amazon</a>` : ''} · <a href="${escapeXml(pageLink)}">Compare on diskprices.app</a></p>`,
  ].join('');

  return {
    guid,
    title,
    link: primaryUrl,
    pageLink,
    category: cat,
    pubIso,
    summaryHtml,
    summaryText: `${unitText} — ${priceText} (${badge}). ${specs}`,
  };
}

export function buildRssXml(catalogs, { scope = 'all', affiliateConfig, generatedAt = new Date().toISOString(), limit = 40 } = {}) {
  const meta = FEED_META[scope] || FEED_META.all;
  const deals = selectTopDeals(catalogs, { scope, limit });
  const lastBuild = new Date(generatedAt).toUTCString();
  const selfUrl = `${SITE_ORIGIN}${meta.feedPath}`;
  const siteUrl = `${SITE_ORIGIN}${meta.sitePath}`;

  const itemXml = deals.map((entry) => {
    const d = buildDealEntry(entry, affiliateConfig, generatedAt);
    const pubDate = new Date(d.pubIso).toUTCString();
    return [
      '    <item>',
      `      <title>${escapeXml(d.title)}</title>`,
      `      <link>${escapeXml(d.link)}</link>`,
      `      <guid isPermaLink="false">${escapeXml(d.guid)}</guid>`,
      `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
      `      <category>${escapeXml(d.category)}</category>`,
      `      <comments>${escapeXml(d.pageLink)}</comments>`,
      `      <description>${escapeXml(d.summaryHtml)}</description>`,
      '    </item>',
    ].join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(meta.title)}</title>`,
    `    <link>${escapeXml(siteUrl)}</link>`,
    `    <description>${escapeXml(meta.description)}</description>`,
    '    <language>en-us</language>',
    `    <lastBuildDate>${escapeXml(lastBuild)}</lastBuildDate>`,
    '    <ttl>60</ttl>',
    `    <atom:link href="${escapeXml(selfUrl)}" rel="self" type="application/rss+xml" />`,
    ...itemXml,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

export function buildJsonFeed(catalogs, { scope = 'all', affiliateConfig, generatedAt = new Date().toISOString(), limit = 40 } = {}) {
  const meta = FEED_META[scope] || FEED_META.all;
  const deals = selectTopDeals(catalogs, { scope, limit });

  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: meta.title,
    home_page_url: `${SITE_ORIGIN}${meta.sitePath}`,
    feed_url: `${SITE_ORIGIN}/feeds/deals.json`,
    description: meta.description,
    icon: `${SITE_ORIGIN}/apple-touch-icon.png`,
    favicon: `${SITE_ORIGIN}/favicon.svg`,
    items: deals.map((entry) => {
      const d = buildDealEntry(entry, affiliateConfig, generatedAt);
      return {
        id: d.guid,
        url: d.link,
        external_url: d.pageLink,
        title: d.title,
        content_html: d.summaryHtml,
        summary: d.summaryText,
        date_published: d.pubIso,
        tags: [d.category, entry.item.retailer, entry.item.condition].filter(Boolean),
      };
    }),
  };
}

export function isItemPriceDrop(item) {
  if (!item || item.is_snapshot) return false;
  if (item.prev_price && item.prev_price - item.total_price >= 1) return true;
  if (item.days_tracked >= 2 && item.high_30d && item.high_30d - item.total_price >= 1) return true;
  return false;
}

export function isItemAt30dLow(item) {
  if (!item || item.is_snapshot) return false;
  return Boolean(
    item.days_tracked >= 2 &&
    Number.isFinite(item.low_30d) &&
    Number.isFinite(item.high_30d) &&
    item.high_30d - item.low_30d >= 1 &&
    item.total_price <= item.low_30d + 0.01
  );
}

function splitCsvParam(params, key) {
  const raw = params.get(key);
  if (!raw || raw === 'all') return null;
  const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 ? new Set(parts) : null;
}

export function filterCatalogItems(items, category, params = new URLSearchParams()) {
  const minPrice = params.get('min_price') ? Number(params.get('min_price')) : null;
  const maxPrice = params.get('max_price') ? Number(params.get('max_price')) : null;
  const minCap = params.get('min_cap') ? Number(params.get('min_cap')) : null;
  const maxCap = params.get('max_cap') ? Number(params.get('max_cap')) : null;
  const conditions = splitCsvParam(params, 'condition');
  const retailers = splitCsvParam(params, 'retailers');
  const brands = splitCsvParam(params, 'brand');
  const ifaces = splitCsvParam(params, 'iface');
  const diskTypes = splitCsvParam(params, 'disk_types');
  const ramTypes = splitCsvParam(params, 'ram_types');
  const ramFfs = splitCsvParam(params, 'ram_ff');
  const sockets = splitCsvParam(params, 'sockets');
  const gpuTiers = splitCsvParam(params, 'gpu_tiers');
  const driveKind = params.get('kind') || 'all';
  const ecc = params.get('ecc') || 'all';
  const minSpeed = params.get('min_speed') ? Number(params.get('min_speed')) : 0;
  const kit = params.get('kit') || 'all';
  const cooling = params.get('cooling') || 'all';
  const cmrOnly = params.get('cmr') === '1';
  const hideArray = params.get('no_array') === '1';
  const singleOnly = params.get('single') === '1';
  const tensor3 = params.get('tensor3') === '1';
  const lowPower = params.get('low_power') === '1';
  const pcieOnly = params.get('pcie_only') === '1';
  const dropsOnly = params.get('drops') === '1';
  const low30Only = params.get('low30') === '1';
  const liveOnly = params.get('live') !== '0';
  const qTokens = (params.get('q') || '').trim().toLowerCase().split(/\s+/).filter(Boolean);

  return (items || []).filter((item) => {
    if (!item || !item.url || !(item.total_price > 0)) return false;
    if (liveOnly && item.is_snapshot) return false;
    if (dropsOnly && !isItemPriceDrop(item)) return false;
    if (low30Only && !isItemAt30dLow(item)) return false;
    if (Number.isFinite(minPrice) && minPrice > 0 && item.total_price < minPrice) return false;
    if (Number.isFinite(maxPrice) && maxPrice > 0 && item.total_price > maxPrice) return false;
    if (conditions && !conditions.has(item.condition)) return false;
    if (retailers && !retailers.has(item.retailer)) return false;

    if (brands) {
      const bVal = category === 'gpu' ? (item.gpu_vendor || item.brand) : item.brand;
      if (!brands.has(bVal)) return false;
    }

    const capVal = category === 'storage'
      ? item.capacity_gb / 1000
      : category === 'cpu'
        ? (item.cpu_cores || 0)
        : category === 'gpu'
          ? (item.vram_gb || 0)
          : item.capacity_gb;
    if (Number.isFinite(minCap) && minCap > 0 && capVal < minCap) return false;
    if (Number.isFinite(maxCap) && maxCap > 0 && capVal > maxCap) return false;

    if (category === 'storage') {
      if (diskTypes && !diskTypes.has(item.disk_type)) return false;
      if (ifaces && !ifaces.has(item.interface)) return false;
      if (driveKind !== 'all' && item.drive_kind !== driveKind) return false;
      if (cmrOnly && item.recording_tech !== 'CMR') return false;
      if (hideArray && item.array_pull) return false;
      if (singleOnly && item.drive_count && item.drive_count > 1) return false;
    } else if (category === 'ram') {
      if (ramTypes && !ramTypes.has(item.ram_type)) return false;
      if (ramFfs && !ramFfs.has(item.ram_form_factor)) return false;
      if (ecc === 'yes' && !item.ecc) return false;
      if (ecc === 'no' && item.ecc) return false;
      if (minSpeed > 0 && (!item.speed_mts || item.speed_mts < minSpeed)) return false;
      if (kit !== 'all') {
        if (kit === '8+' && (!item.modules || item.modules < 8)) return false;
        if (kit !== '8+' && item.modules !== Number(kit)) return false;
      }
    } else if (category === 'cpu') {
      if (sockets && !sockets.has(item.cpu_socket)) return false;
    } else if (category === 'gpu') {
      if (gpuTiers && !gpuTiers.has(item.gpu_tier)) return false;
      if (cooling !== 'all' && item.gpu_cooling !== cooling) return false;
      if (tensor3 && (!Number.isFinite(item.tensor_gen) || item.tensor_gen < 3)) return false;
      if (lowPower && (!Number.isFinite(item.gpu_tdp) || item.gpu_tdp <= 0 || item.gpu_tdp > 75)) return false;
      if (pcieOnly && item.gpu_form === 'sxm') return false;
    }

    if (qTokens.length > 0) {
      const hay = `${item.title || ''} ${item.brand || ''} ${item.sku || ''} ${item.retailer_name || ''} ${item.interface || ''} ${item.ram_type || ''} ${item.cpu_model || ''} ${item.cpu_socket || ''} ${item.gpu_model || ''} ${item.vram_type || ''}`.toLowerCase();
      for (const tok of qTokens) {
        if (!hay.includes(tok)) return false;
      }
    }
    return true;
  });
}

export function buildFilteredRssXml(items, {
  category = 'storage',
  params = new URLSearchParams(),
  host = 'diskprices.app',
  affiliateConfig,
  generatedAt = new Date().toISOString(),
  limit = 40,
} = {}) {
  const siteCfg = DOMAIN_CONFIG[host] || DOMAIN_CONFIG['diskprices.app'];
  const filtered = filterCatalogItems(items, category, params);
  const metricKey = category === 'gpu' ? 'g3d' : 'passmark';
  const medians = buildPeerMedians(items || [], category, metricKey);

  const entries = filtered.slice(0, limit).map((item) => {
    const discountPct = getPeerDiscountPct(item, category, medians, metricKey);
    const dropAmt = item.prev_price && item.prev_price - item.total_price >= 1
      ? Number((item.prev_price - item.total_price).toFixed(2))
      : (item.days_tracked >= 2 && item.high_30d && item.high_30d - item.total_price >= 1
        ? Number((item.high_30d - item.total_price).toFixed(2))
        : 0);
    return { item, cat: category, discountPct, dropAmt, dropPct: 0, score: discountPct };
  });

  const qs = params.toString();
  const selfUrl = `${siteCfg.origin}/feeds/filter.xml${qs ? `?${qs}` : ''}`;
  const siteUrl = categoryPageUrl(category);
  const catLabel = category === 'ram' ? 'RAM' : category === 'cpu' ? 'CPU' : category === 'gpu' ? 'GPU' : 'Disk';
  const filterBits = [];
  if (params.get('q')) filterBits.push(`"${params.get('q')}"`);
  if (params.get('min_cap')) filterBits.push(`>=${params.get('min_cap')}${category === 'storage' ? 'TB' : category === 'cpu' ? 'c' : 'GB'}`);
  if (params.get('max_price')) filterBits.push(`<=$${params.get('max_price')}`);
  if (params.get('cmr') === '1') filterBits.push('CMR');
  if (params.get('drops') === '1') filterBits.push('Price drops');
  if (params.get('low30') === '1') filterBits.push('30d low');
  const titleSuffix = filterBits.length ? ` (${filterBits.join(', ')})` : '';

  const lastBuild = new Date(generatedAt).toUTCString();
  const itemXml = entries.map((entry) => {
    const d = buildDealEntry(entry, affiliateConfig, generatedAt);
    const pubDate = new Date(d.pubIso).toUTCString();
    return [
      '    <item>',
      `      <title>${escapeXml(d.title)}</title>`,
      `      <link>${escapeXml(d.link)}</link>`,
      `      <guid isPermaLink="false">${escapeXml(d.guid)}</guid>`,
      `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
      `      <category>${escapeXml(d.category)}</category>`,
      `      <comments>${escapeXml(d.pageLink)}</comments>`,
      `      <description>${escapeXml(d.summaryHtml)}</description>`,
      '    </item>',
    ].join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(`${siteCfg.name} — ${catLabel} Feed${titleSuffix}`)}</title>`,
    `    <link>${escapeXml(siteUrl)}</link>`,
    `    <description>${escapeXml(`Live filtered ${catLabel} listings sorted by best unit value.`)}</description>`,
    '    <language>en-us</language>',
    `    <lastBuildDate>${escapeXml(lastBuild)}</lastBuildDate>`,
    '    <ttl>60</ttl>',
    `    <atom:link href="${escapeXml(selfUrl)}" rel="self" type="application/rss+xml" />`,
    ...itemXml,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}
