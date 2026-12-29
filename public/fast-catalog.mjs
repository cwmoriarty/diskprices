// Compact columnar catalog codec shared between Cloudflare Worker (encoder) and browser UI (decoder).
// v3 adds string-table interning for repeated categorical values and strips near-identical live timestamps.

const DISK_TYPE_META = {
  internal_hdd: ['Internal 3.5"', 'HDD'],
  internal_hdd25: ['Internal 2.5"', 'HDD'],
  internal_sas: ['Internal SAS', 'HDD'],
  internal_sshd: ['Internal Hybrid', 'SSHD'],
  external_hdd: ['External 3.5"', 'HDD'],
  external_hdd25: ['External 2.5"', 'HDD'],
  m2_nvme: ['M.2 NVMe', 'SSD'],
  m2_ssd: ['M.2 SATA', 'SSD'],
  internal_ssd: ['Internal 2.5"', 'SSD'],
  u2: ['U.2 / U.3', 'SSD'],
  external_ssd: ['External', 'SSD'],
  microsd: ['microSD', 'Flash'],
  sd_card: ['SD Card', 'Flash'],
  cfexpress: ['CFexpress', 'Flash'],
  cfast_card: ['CFast', 'Flash'],
  cf_card: ['CompactFlash', 'Flash'],
  usb_flash: ['USB Flash', 'Flash'],
  tape: ['Tape', 'Tape'],
  optical: ['Optical', 'Optical'],
};

const INTERN_COLS = new Set([
  'retailer', 'condition', 'disk_type', 'interface', 'brand', 'drive_kind', 'recording_tech',
  'ram_type', 'ram_form_factor', 'buffered', 'cpu_socket', 'gpu_vendor', 'gpu_tier',
  'gpu_partner', 'vram_type', 'gpu_cooling', 'gpu_form', 'warranty',
]);

const COLS = {
  storage: [
    'id', 'retailer', 'title', 'url', 'total_price', 'capacity_gb', 'condition', 'disk_type',
    'interface', 'brand', 'image_url', 'sku', 'shipping', 'drive_count', 'warranty', 'rpm',
    'recording_tech', 'drive_kind', 'helium', 'pwdis', 'array_pull', 'white_label', 'workload_tbyr',
    'prev_price', 'low_30d', 'high_30d', 'days_tracked', 'is_snapshot', 'updated_at',
    'buying_option', 'seller', 'seller_rating', 'currency', 'locale',
  ],
  ram: [
    'id', 'retailer', 'title', 'url', 'total_price', 'capacity_gb', 'condition', 'ram_type',
    'ram_form_factor', 'brand', 'image_url', 'sku', 'shipping', 'warranty', 'ecc', 'buffered',
    'speed_mts', 'cas_latency', 'modules', 'module_gb',
    'prev_price', 'low_30d', 'high_30d', 'days_tracked', 'is_snapshot', 'updated_at',
    'buying_option', 'seller', 'seller_rating', 'currency', 'locale',
  ],
  cpu: [
    'id', 'retailer', 'title', 'url', 'total_price', 'cpu_model', 'cpu_socket', 'condition',
    'brand', 'image_url', 'sku', 'shipping', 'warranty', 'cpu_cores', 'cpu_threads',
    'cpu_base_ghz', 'cpu_tdp', 'passmark_score', 'passmark_single', 'gb6_multi', 'gb6_single',
    'prev_price', 'low_30d', 'high_30d', 'days_tracked', 'is_snapshot', 'updated_at',
    'buying_option', 'seller', 'seller_rating', 'currency', 'locale',
  ],
  gpu: [
    'id', 'retailer', 'title', 'url', 'total_price', 'gpu_model', 'gpu_vendor', 'gpu_tier',
    'condition', 'vram_gb', 'vram_type', 'interface', 'gpu_partner', 'image_url', 'sku',
    'shipping', 'warranty', 'gpu_tdp', 'g3d_score', 'gb6_opencl', 'gb6_vulkan', 'fp16_tflops',
    'vram_bw_gbs', 'tensor_gen', 'gpu_cooling', 'gpu_form', 'est_tok_s',
    'prev_price', 'low_30d', 'high_30d', 'days_tracked', 'is_snapshot', 'updated_at',
    'buying_option', 'seller', 'seller_rating', 'currency', 'locale',
  ],
};

function roundN(n, d = 2) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

function normVal(key, val, item, generatedAt, genMs) {
  if (val === null || val === undefined || val === '') return null;
  if (key === 'currency' && val === 'USD') return null;
  if (key === 'locale' && val === 'us') return null;
  if (key === 'buying_option' && val === 'buy_now') return null;
  if (key === 'drive_count' && val === 1) return null;
  if (key === 'shipping' && val === 0) return null;
  if (key === 'updated_at' && generatedAt) {
    if (val === generatedAt) return null;
    if (!item.is_snapshot && genMs) {
      const ms = Date.parse(val);
      if (Number.isFinite(ms) && Math.abs(genMs - ms) < 6 * 3600 * 1000) return null;
    }
  }
  if ((key === 'helium' || key === 'pwdis' || key === 'array_pull' || key === 'white_label' || key === 'ecc' || key === 'is_snapshot') && !val) {
    return null;
  }
  return val;
}

export function encodeFastCatalog(category, items, { generatedAt = null, affiliate = null, sources = [] } = {}) {
  const cols = COLS[category] || COLS.storage;
  const genMs = generatedAt ? Date.parse(generatedAt) : 0;
  const dict = [];
  const dictMap = new Map();
  const intern = (s) => {
    let idx = dictMap.get(s);
    if (idx === undefined) {
      idx = dict.length;
      dict.push(s);
      dictMap.set(s, idx);
    }
    return idx;
  };

  const rows = new Array(items.length);
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const row = new Array(cols.length);
    let lastNonNull = -1;
    for (let c = 0; c < cols.length; c++) {
      const col = cols[c];
      let v = normVal(col, it[col], it, generatedAt, genMs);
      if (v !== null && typeof v === 'string' && INTERN_COLS.has(col)) {
        v = intern(v);
      }
      row[c] = v;
      if (v !== null) lastNonNull = c;
    }
    row.length = lastNonNull + 1;
    rows[i] = row;
  }
  return {
    v: 3,
    category,
    generatedAt,
    edgeSync: true,
    liveApi: false,
    affiliate,
    count: rows.length,
    sources,
    dict,
    rows,
  };
}

export function decodeFastCatalog(doc) {
  if (!doc || (doc.v !== 2 && doc.v !== 3) || !Array.isArray(doc.rows)) return doc;
  const category = doc.category || 'storage';
  const cols = COLS[category] || COLS.storage;
  const dict = doc.v === 3 && Array.isArray(doc.dict) ? doc.dict : null;
  const generatedAt = doc.generatedAt || '';
  const retailerNames = new Map();
  for (const s of doc.sources || []) {
    if (s?.slug) retailerNames.set(s.slug, s.name || s.slug);
  }

  const rows = doc.rows;
  const items = new Array(rows.length);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const item = {
      category,
      in_stock: true,
      currency: 'USD',
      locale: 'us',
      buying_option: 'buy_now',
      shipping: 0,
    };
    for (let c = 0; c < r.length; c++) {
      const v = r[c];
      if (v !== null && v !== undefined) {
        const col = cols[c];
        item[col] = dict && typeof v === 'number' && INTERN_COLS.has(col) ? (dict[v] ?? '') : v;
      }
    }
    item.retailer_name = retailerNames.get(item.retailer) || item.retailer || '';
    if (!item.updated_at && generatedAt) item.updated_at = generatedAt;
    item.price = roundN(item.total_price - (item.shipping || 0), 2);

    if (category === 'storage') {
      const cap = item.capacity_gb || 0;
      const dc = item.drive_count || 1;
      item.drive_count = dc;
      item.price_per_gb = cap > 0 ? roundN(item.total_price / cap, 4) : 0;
      item.price_per_tb = cap > 0 ? roundN((item.total_price / cap) * 1000, 2) : 0;
      item.price_per_drive = roundN(item.total_price / dc, 2);
      const dtMeta = DISK_TYPE_META[item.disk_type];
      if (dtMeta) {
        item.form_factor = dtMeta[0];
        item.technology = dtMeta[1];
      }
    } else if (category === 'ram') {
      const cap = item.capacity_gb || 0;
      item.price_per_gb = cap > 0 ? roundN(item.total_price / cap, 2) : 0;
      item.price_per_tb = roundN(item.price_per_gb * 1000, 2);
      item.kit_label = item.modules && item.module_gb ? `${item.modules}×${item.module_gb} GB` : `${cap} GB`;
    } else if (category === 'cpu') {
      item.capacity_gb = item.cpu_cores || 0;
      item.price_per_passmark_1k = item.passmark_score ? roundN((item.total_price / item.passmark_score) * 1000, 2) : null;
      item.price_per_gb6_1k = item.gb6_multi ? roundN((item.total_price / item.gb6_multi) * 1000, 2) : null;
      item.price_per_gb6_single_1k = item.gb6_single ? roundN((item.total_price / item.gb6_single) * 1000, 2) : null;
      item.price_per_core = item.cpu_cores ? roundN(item.total_price / item.cpu_cores, 2) : null;
      const sortMetric = item.price_per_passmark_1k ?? item.price_per_gb6_1k ?? 999999;
      item.price_per_gb = sortMetric;
      item.price_per_tb = sortMetric;
    } else if (category === 'gpu') {
      item.brand = item.gpu_vendor || '';
      item.capacity_gb = item.vram_gb || 0;
      item.technology = item.vram_type || '';
      item.form_factor = item.gpu_tier === 'datacenter' ? 'Datacenter' : item.gpu_tier === 'workstation' ? 'Workstation' : 'Desktop';
      item.price_per_g3d_1k = item.g3d_score ? roundN((item.total_price / item.g3d_score) * 1000, 2) : null;
      item.price_per_gb6_opencl_1k = item.gb6_opencl ? roundN((item.total_price / item.gb6_opencl) * 1000, 2) : null;
      item.price_per_gb6_vulkan_1k = item.gb6_vulkan ? roundN((item.total_price / item.gb6_vulkan) * 1000, 2) : null;
      item.price_per_vram_gb = item.vram_gb >= 1 ? roundN(item.total_price / item.vram_gb, 2) : null;
      item.price_per_tflop = item.fp16_tflops > 0 ? roundN(item.total_price / item.fp16_tflops, 2) : null;
      item.price_per_tok_s = item.est_tok_s > 0 ? roundN(item.total_price / item.est_tok_s, 2) : null;
      item.cards_for_70b = item.vram_gb >= 6 ? Math.ceil(46 / item.vram_gb) : null;
      const primary = item.price_per_g3d_1k ?? item.price_per_gb6_vulkan_1k ?? item.price_per_vram_gb ?? item.total_price;
      item.price_per_gb = roundN(primary, 4);
      item.price_per_tb = roundN(primary, 4);
    }

    items[i] = item;
  }

  return {
    category,
    locale: 'all',
    generatedAt: doc.generatedAt,
    liveApi: Boolean(doc.liveApi),
    edgeSync: Boolean(doc.edgeSync),
    affiliate: doc.affiliate,
    count: items.length,
    items,
    sources: doc.sources || [],
  };
}
