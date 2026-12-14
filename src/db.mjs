import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DB_PATH = path.resolve(process.cwd(), 'data', 'diskprices.sqlite');

export function openDb(dbPath = DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  return db;
}

const LISTINGS_DDL = `
  CREATE TABLE IF NOT EXISTS listings (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL CHECK(category IN ('storage', 'ram', 'cpu', 'gpu')),
    retailer TEXT NOT NULL,
    retailer_name TEXT NOT NULL,
    locale TEXT NOT NULL DEFAULT 'us',
    currency TEXT NOT NULL DEFAULT 'USD',
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    image_url TEXT NOT NULL DEFAULT '',
    brand TEXT NOT NULL DEFAULT '',
    sku TEXT NOT NULL DEFAULT '',
    price REAL NOT NULL,
    shipping REAL NOT NULL DEFAULT 0,
    total_price REAL NOT NULL,
    prev_price REAL,
    capacity_gb REAL NOT NULL,
    price_per_gb REAL NOT NULL,
    price_per_tb REAL NOT NULL,
    condition TEXT NOT NULL DEFAULT 'new',
    warranty TEXT NOT NULL DEFAULT '',
    in_stock INTEGER NOT NULL DEFAULT 1,
    buying_option TEXT NOT NULL DEFAULT 'buy_now',
    seller TEXT NOT NULL DEFAULT '',
    seller_rating REAL,

    -- Storage-specific metadata
    disk_type TEXT NOT NULL DEFAULT '',
    form_factor TEXT NOT NULL DEFAULT '',
    technology TEXT NOT NULL DEFAULT '',
    interface TEXT NOT NULL DEFAULT '',
    rpm INTEGER,
    recording_tech TEXT NOT NULL DEFAULT '',
    drive_count INTEGER NOT NULL DEFAULT 1,
    price_per_drive REAL,
    drive_kind TEXT NOT NULL DEFAULT '',
    helium INTEGER NOT NULL DEFAULT 0,
    pwdis INTEGER NOT NULL DEFAULT 0,
    array_pull INTEGER NOT NULL DEFAULT 0,
    white_label INTEGER NOT NULL DEFAULT 0,
    workload_tbyr INTEGER,

    -- RAM-specific metadata
    ram_type TEXT NOT NULL DEFAULT '',
    ram_form_factor TEXT NOT NULL DEFAULT '',
    ecc INTEGER NOT NULL DEFAULT 0,
    buffered TEXT NOT NULL DEFAULT '',
    speed_mts INTEGER,
    cas_latency INTEGER,
    modules INTEGER,
    module_gb REAL,
    kit_label TEXT NOT NULL DEFAULT '',

    -- CPU-specific metadata
    cpu_model TEXT NOT NULL DEFAULT '',
    cpu_socket TEXT NOT NULL DEFAULT '',
    cpu_cores INTEGER,
    cpu_threads INTEGER,
    cpu_base_ghz REAL,
    cpu_tdp INTEGER,
    passmark_score INTEGER,
    passmark_single INTEGER,
    gb6_multi INTEGER,
    gb6_single INTEGER,
    price_per_passmark_1k REAL,
    price_per_gb6_1k REAL,
    price_per_gb6_single_1k REAL,
    price_per_core REAL,

    -- GPU-specific metadata
    gpu_model TEXT NOT NULL DEFAULT '',
    gpu_vendor TEXT NOT NULL DEFAULT '',
    gpu_partner TEXT NOT NULL DEFAULT '',
    gpu_tier TEXT NOT NULL DEFAULT '',
    vram_gb REAL,
    vram_type TEXT NOT NULL DEFAULT '',
    gpu_tdp INTEGER,
    g3d_score INTEGER,
    gb6_opencl INTEGER,
    gb6_vulkan INTEGER,
    price_per_g3d_1k REAL,
    price_per_gb6_opencl_1k REAL,
    price_per_gb6_vulkan_1k REAL,
    price_per_vram_gb REAL,
    fp16_tflops REAL,
    vram_bw_gbs INTEGER,
    tensor_gen INTEGER,
    price_per_tflop REAL,
    gpu_cooling TEXT NOT NULL DEFAULT '',
    gpu_form TEXT NOT NULL DEFAULT '',
    est_tok_s REAL,
    cards_for_70b INTEGER,
    price_per_tok_s REAL,

    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_listings_cat_ppgb
    ON listings(category, in_stock, price_per_gb ASC);
  CREATE INDEX IF NOT EXISTS idx_listings_retailer
    ON listings(retailer, category);
  CREATE INDEX IF NOT EXISTS idx_listings_locale
    ON listings(locale, category);
`;

export function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sources (
      slug TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      categories TEXT NOT NULL DEFAULT 'storage,ram,cpu,gpu',
      locale TEXT NOT NULL DEFAULT 'us',
      website TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      configured INTEGER NOT NULL DEFAULT 1,
      requires_keys TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      item_count INTEGER NOT NULL DEFAULT 0,
      storage_count INTEGER NOT NULL DEFAULT 0,
      ram_count INTEGER NOT NULL DEFAULT 0,
      cpu_count INTEGER NOT NULL DEFAULT 0,
      gpu_count INTEGER NOT NULL DEFAULT 0,
      last_sync_at TEXT,
      last_error TEXT
    );
  `);

  const srcCols = db.prepare('PRAGMA table_info(sources)').all();
  if (!srcCols.some((c) => c.name === 'cpu_count')) {
    db.exec('ALTER TABLE sources ADD COLUMN cpu_count INTEGER NOT NULL DEFAULT 0;');
  }
  if (!srcCols.some((c) => c.name === 'gpu_count')) {
    db.exec('ALTER TABLE sources ADD COLUMN gpu_count INTEGER NOT NULL DEFAULT 0;');
  }

  // Detect existing listings table with legacy CHECK constraint lacking 'gpu'
  const existing = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='listings'").get();
  if (existing && !existing.sql.includes("'gpu'")) {
    const oldCols = db.prepare('PRAGMA table_info(listings)').all().map((c) => c.name);
    const keepCols = oldCols.join(', ');
    db.exec('BEGIN');
    try {
      db.exec('ALTER TABLE listings RENAME TO listings_old;');
      db.exec(LISTINGS_DDL);
      db.exec(`INSERT INTO listings (${keepCols}) SELECT ${keepCols} FROM listings_old;`);
      db.exec('DROP TABLE listings_old;');
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return;
  }

  db.exec(LISTINGS_DDL);

  // Safe column migrations for existing databases
  const cols = new Set(db.prepare('PRAGMA table_info(listings)').all().map((c) => c.name));
  const migrations = [
    ['prev_price', 'REAL'],
    ['image_url', "TEXT NOT NULL DEFAULT ''"],
    ['cpu_model', "TEXT NOT NULL DEFAULT ''"],
    ['cpu_socket', "TEXT NOT NULL DEFAULT ''"],
    ['cpu_cores', 'INTEGER'],
    ['cpu_threads', 'INTEGER'],
    ['cpu_base_ghz', 'REAL'],
    ['cpu_tdp', 'INTEGER'],
    ['passmark_score', 'INTEGER'],
    ['passmark_single', 'INTEGER'],
    ['gb6_multi', 'INTEGER'],
    ['gb6_single', 'INTEGER'],
    ['price_per_passmark_1k', 'REAL'],
    ['price_per_gb6_1k', 'REAL'],
    ['price_per_gb6_single_1k', 'REAL'],
    ['price_per_core', 'REAL'],
    ['gpu_model', "TEXT NOT NULL DEFAULT ''"],
    ['gpu_vendor', "TEXT NOT NULL DEFAULT ''"],
    ['gpu_partner', "TEXT NOT NULL DEFAULT ''"],
    ['gpu_tier', "TEXT NOT NULL DEFAULT ''"],
    ['vram_gb', 'REAL'],
    ['vram_type', "TEXT NOT NULL DEFAULT ''"],
    ['gpu_tdp', 'INTEGER'],
    ['g3d_score', 'INTEGER'],
    ['gb6_opencl', 'INTEGER'],
    ['gb6_vulkan', 'INTEGER'],
    ['price_per_g3d_1k', 'REAL'],
    ['price_per_gb6_opencl_1k', 'REAL'],
    ['price_per_gb6_vulkan_1k', 'REAL'],
    ['price_per_vram_gb', 'REAL'],
    ['fp16_tflops', 'REAL'],
    ['vram_bw_gbs', 'INTEGER'],
    ['tensor_gen', 'INTEGER'],
    ['price_per_tflop', 'REAL'],
    ['drive_count', 'INTEGER NOT NULL DEFAULT 1'],
    ['price_per_drive', 'REAL'],
    ['drive_kind', "TEXT NOT NULL DEFAULT ''"],
    ['helium', 'INTEGER NOT NULL DEFAULT 0'],
    ['pwdis', 'INTEGER NOT NULL DEFAULT 0'],
    ['array_pull', 'INTEGER NOT NULL DEFAULT 0'],
    ['white_label', 'INTEGER NOT NULL DEFAULT 0'],
    ['workload_tbyr', 'INTEGER'],
    ['gpu_cooling', "TEXT NOT NULL DEFAULT ''"],
    ['gpu_form', "TEXT NOT NULL DEFAULT ''"],
    ['est_tok_s', 'REAL'],
    ['cards_for_70b', 'INTEGER'],
    ['price_per_tok_s', 'REAL'],
  ];
  for (const [name, typeDef] of migrations) {
    if (!cols.has(name)) {
      db.exec(`ALTER TABLE listings ADD COLUMN ${name} ${typeDef};`);
    }
  }
}

export function upsertSource(db, source) {
  const stmt = db.prepare(`
    INSERT INTO sources (
      slug, name, kind, categories, locale, website,
      enabled, configured, requires_keys, status,
      item_count, storage_count, ram_count, cpu_count, gpu_count, last_sync_at, last_error
    ) VALUES (
      @slug, @name, @kind, @categories, @locale, @website,
      @enabled, @configured, @requires_keys, @status,
      @item_count, @storage_count, @ram_count, @cpu_count, @gpu_count, @last_sync_at, @last_error
    )
    ON CONFLICT(slug) DO UPDATE SET
      name = excluded.name,
      kind = excluded.kind,
      categories = excluded.categories,
      locale = excluded.locale,
      website = excluded.website,
      enabled = excluded.enabled,
      configured = excluded.configured,
      requires_keys = excluded.requires_keys,
      status = excluded.status,
      item_count = excluded.item_count,
      storage_count = excluded.storage_count,
      ram_count = excluded.ram_count,
      cpu_count = excluded.cpu_count,
      gpu_count = excluded.gpu_count,
      last_sync_at = excluded.last_sync_at,
      last_error = excluded.last_error
  `);

  stmt.run({
    slug: source.slug,
    name: source.name,
    kind: source.kind,
    categories: source.categories ?? 'storage,ram,cpu,gpu',
    locale: source.locale ?? 'us',
    website: source.website ?? '',
    enabled: source.enabled ? 1 : 0,
    configured: source.configured ? 1 : 0,
    requires_keys: source.requires_keys ?? '',
    status: source.status ?? 'pending',
    item_count: source.item_count ?? 0,
    storage_count: source.storage_count ?? 0,
    ram_count: source.ram_count ?? 0,
    cpu_count: source.cpu_count ?? 0,
    gpu_count: source.gpu_count ?? 0,
    last_sync_at: source.last_sync_at ?? null,
    last_error: source.last_error ?? null,
  });
}

export function replaceRetailerListings(db, retailerSlug, rows) {
  const existingStmt = db.prepare('SELECT id, total_price, prev_price FROM listings WHERE retailer = ?');
  const prevMap = new Map();
  for (const prev of existingStmt.all(retailerSlug)) {
    prevMap.set(prev.id, { total_price: prev.total_price, prev_price: prev.prev_price });
  }

  const deleteStmt = db.prepare('DELETE FROM listings WHERE retailer = ?');
  const insertStmt = db.prepare(`
    INSERT OR REPLACE INTO listings (
      id, category, retailer, retailer_name, locale, currency,
      title, url, image_url, brand, sku,
      price, shipping, total_price, prev_price, capacity_gb, price_per_gb, price_per_tb,
      condition, warranty, in_stock, buying_option, seller, seller_rating,
      disk_type, form_factor, technology, interface, rpm, recording_tech,
      drive_count, price_per_drive, drive_kind, helium, pwdis, array_pull, white_label, workload_tbyr,
      ram_type, ram_form_factor, ecc, buffered, speed_mts, cas_latency, modules, module_gb, kit_label,
      cpu_model, cpu_socket, cpu_cores, cpu_threads, cpu_base_ghz, cpu_tdp,
      passmark_score, passmark_single, gb6_multi, gb6_single,
      price_per_passmark_1k, price_per_gb6_1k, price_per_gb6_single_1k, price_per_core,
      gpu_model, gpu_vendor, gpu_partner, gpu_tier, vram_gb, vram_type, gpu_tdp,
      g3d_score, gb6_opencl, gb6_vulkan,
      price_per_g3d_1k, price_per_gb6_opencl_1k, price_per_gb6_vulkan_1k, price_per_vram_gb,
      fp16_tflops, vram_bw_gbs, tensor_gen, price_per_tflop,
      gpu_cooling, gpu_form, est_tok_s, cards_for_70b, price_per_tok_s,
      updated_at
    ) VALUES (
      @id, @category, @retailer, @retailer_name, @locale, @currency,
      @title, @url, @image_url, @brand, @sku,
      @price, @shipping, @total_price, @prev_price, @capacity_gb, @price_per_gb, @price_per_tb,
      @condition, @warranty, @in_stock, @buying_option, @seller, @seller_rating,
      @disk_type, @form_factor, @technology, @interface, @rpm, @recording_tech,
      @drive_count, @price_per_drive, @drive_kind, @helium, @pwdis, @array_pull, @white_label, @workload_tbyr,
      @ram_type, @ram_form_factor, @ecc, @buffered, @speed_mts, @cas_latency, @modules, @module_gb, @kit_label,
      @cpu_model, @cpu_socket, @cpu_cores, @cpu_threads, @cpu_base_ghz, @cpu_tdp,
      @passmark_score, @passmark_single, @gb6_multi, @gb6_single,
      @price_per_passmark_1k, @price_per_gb6_1k, @price_per_gb6_single_1k, @price_per_core,
      @gpu_model, @gpu_vendor, @gpu_partner, @gpu_tier, @vram_gb, @vram_type, @gpu_tdp,
      @g3d_score, @gb6_opencl, @gb6_vulkan,
      @price_per_g3d_1k, @price_per_gb6_opencl_1k, @price_per_gb6_vulkan_1k, @price_per_vram_gb,
      @fp16_tflops, @vram_bw_gbs, @tensor_gen, @price_per_tflop,
      @gpu_cooling, @gpu_form, @est_tok_s, @cards_for_70b, @price_per_tok_s,
      @updated_at
    )
  `);

  db.exec('BEGIN');
  try {
    deleteStmt.run(retailerSlug);
    for (const row of rows) {
      const old = prevMap.get(row.id);
      let prevPrice = row.prev_price ?? null;
      if (old) {
        if (Math.abs(old.total_price - row.total_price) >= 0.01) {
          prevPrice = old.total_price;
        } else {
          prevPrice = old.prev_price ?? null;
        }
      }

      insertStmt.run({
        id: row.id,
        category: row.category,
        retailer: row.retailer,
        retailer_name: row.retailer_name,
        locale: row.locale ?? 'us',
        currency: row.currency ?? 'USD',
        title: row.title,
        url: row.url,
        image_url: row.image_url ?? '',
        brand: row.brand ?? '',
        sku: row.sku ?? '',
        price: row.price,
        shipping: row.shipping ?? 0,
        total_price: row.total_price,
        prev_price: prevPrice,
        capacity_gb: row.capacity_gb ?? 0,
        price_per_gb: row.price_per_gb,
        price_per_tb: row.price_per_tb,
        condition: row.condition ?? 'new',
        warranty: row.warranty ?? '',
        in_stock: row.in_stock ? 1 : 0,
        buying_option: row.buying_option ?? 'buy_now',
        seller: row.seller ?? '',
        seller_rating: row.seller_rating ?? null,
        disk_type: row.disk_type ?? '',
        form_factor: row.form_factor ?? '',
        technology: row.technology ?? '',
        interface: row.interface ?? '',
        rpm: row.rpm ?? null,
        recording_tech: row.recording_tech ?? '',
        drive_count: row.drive_count ?? 1,
        price_per_drive: row.price_per_drive ?? null,
        drive_kind: row.drive_kind ?? '',
        helium: row.helium ? 1 : 0,
        pwdis: row.pwdis ? 1 : 0,
        array_pull: row.array_pull ? 1 : 0,
        white_label: row.white_label ? 1 : 0,
        workload_tbyr: row.workload_tbyr ?? null,
        ram_type: row.ram_type ?? '',
        ram_form_factor: row.ram_form_factor ?? '',
        ecc: row.ecc ? 1 : 0,
        buffered: row.buffered ?? '',
        speed_mts: row.speed_mts ?? null,
        cas_latency: row.cas_latency ?? null,
        modules: row.modules ?? null,
        module_gb: row.module_gb ?? null,
        kit_label: row.kit_label ?? '',
        cpu_model: row.cpu_model ?? '',
        cpu_socket: row.cpu_socket ?? '',
        cpu_cores: row.cpu_cores ?? null,
        cpu_threads: row.cpu_threads ?? null,
        cpu_base_ghz: row.cpu_base_ghz ?? null,
        cpu_tdp: row.cpu_tdp ?? null,
        passmark_score: row.passmark_score ?? null,
        passmark_single: row.passmark_single ?? null,
        gb6_multi: row.gb6_multi ?? null,
        gb6_single: row.gb6_single ?? null,
        price_per_passmark_1k: row.price_per_passmark_1k ?? null,
        price_per_gb6_1k: row.price_per_gb6_1k ?? null,
        price_per_gb6_single_1k: row.price_per_gb6_single_1k ?? null,
        price_per_core: row.price_per_core ?? null,
        gpu_model: row.gpu_model ?? '',
        gpu_vendor: row.gpu_vendor ?? '',
        gpu_partner: row.gpu_partner ?? '',
        gpu_tier: row.gpu_tier ?? '',
        vram_gb: row.vram_gb ?? null,
        vram_type: row.vram_type ?? '',
        gpu_tdp: row.gpu_tdp ?? null,
        g3d_score: row.g3d_score ?? null,
        gb6_opencl: row.gb6_opencl ?? null,
        gb6_vulkan: row.gb6_vulkan ?? null,
        price_per_g3d_1k: row.price_per_g3d_1k ?? null,
        price_per_gb6_opencl_1k: row.price_per_gb6_opencl_1k ?? null,
        price_per_gb6_vulkan_1k: row.price_per_gb6_vulkan_1k ?? null,
        price_per_vram_gb: row.price_per_vram_gb ?? null,
        fp16_tflops: row.fp16_tflops ?? null,
        vram_bw_gbs: row.vram_bw_gbs ?? null,
        tensor_gen: row.tensor_gen ?? null,
        price_per_tflop: row.price_per_tflop ?? null,
        gpu_cooling: row.gpu_cooling ?? '',
        gpu_form: row.gpu_form ?? '',
        est_tok_s: row.est_tok_s ?? null,
        cards_for_70b: row.cards_for_70b ?? null,
        price_per_tok_s: row.price_per_tok_s ?? null,
        updated_at: row.updated_at ?? new Date().toISOString(),
      });
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function queryListings(db, { category = 'storage', locale = '', includeOutOfStock = false } = {}) {
  const where = ['category = ?'];
  const params = [category];
  if (!includeOutOfStock) {
    where.push('in_stock = 1');
  }
  if (locale && locale !== 'all') {
    where.push('locale = ?');
    params.push(locale);
  }
  const sql = `
    SELECT * FROM listings
    WHERE ${where.join(' AND ')}
    ORDER BY price_per_gb ASC, total_price ASC
  `;
  return db.prepare(sql).all(...params);
}

export function listSources(db) {
  return db.prepare('SELECT * FROM sources ORDER BY configured DESC, item_count DESC, name ASC').all();
}

export function getSummaryStats(db) {
  const counts = db.prepare(`
    SELECT category, COUNT(*) as count, MIN(price_per_gb) as min_ppgb, MAX(updated_at) as last_updated
    FROM listings
    WHERE in_stock = 1
    GROUP BY category
  `).all();
  return counts;
}
