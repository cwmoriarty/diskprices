import fs from 'node:fs';
import path from 'node:path';
import { listSources, openDb, queryListings } from '../src/db.mjs';

const db = openDb();
const generatedAt = new Date().toISOString();
const allSources = listSources(db);
const sources = allSources
  .filter((s) => s.configured && s.status !== 'needs_key')
  .map((s) => ({
    slug: s.slug,
    name: s.name,
    kind: s.kind,
    categories: s.categories,
    locale: s.locale,
    website: s.website,
    status: s.status,
    item_count: s.item_count || 0,
    storage_count: s.storage_count || 0,
    ram_count: s.ram_count || 0,
    cpu_count: s.cpu_count || 0,
    gpu_count: s.gpu_count || 0,
    last_sync_at: s.last_sync_at || null,
  }));
const storage = queryListings(db, { category: 'storage' });
const ram = queryListings(db, { category: 'ram' });
const cpu = queryListings(db, { category: 'cpu' });
const gpu = queryListings(db, { category: 'gpu' });

const byRetailer = new Map();
for (const item of [...storage, ...ram, ...cpu, ...gpu]) {
  if (!byRetailer.has(item.retailer)) byRetailer.set(item.retailer, []);
  byRetailer.get(item.retailer).push(item);
}

const entries = [];
for (const src of allSources) {
  entries.push({ key: `source:${src.slug}`, value: JSON.stringify(src) });
  entries.push({ key: `retailer:${src.slug}`, value: JSON.stringify(byRetailer.get(src.slug) || []) });
}

entries.push({
  key: 'catalog:storage',
  value: JSON.stringify({
    category: 'storage',
    locale: 'all',
    generatedAt,
    liveApi: false,
    edgeSync: true,
    count: storage.length,
    items: storage,
    sources,
  }),
});
entries.push({
  key: 'catalog:ram',
  value: JSON.stringify({
    category: 'ram',
    locale: 'all',
    generatedAt,
    liveApi: false,
    edgeSync: true,
    count: ram.length,
    items: ram,
    sources,
  }),
});
entries.push({
  key: 'catalog:cpu',
  value: JSON.stringify({
    category: 'cpu',
    locale: 'all',
    generatedAt,
    liveApi: false,
    edgeSync: true,
    count: cpu.length,
    items: cpu,
    sources,
  }),
});
entries.push({
  key: 'catalog:gpu',
  value: JSON.stringify({
    category: 'gpu',
    locale: 'all',
    generatedAt,
    liveApi: false,
    edgeSync: true,
    count: gpu.length,
    items: gpu,
    sources,
  }),
});
entries.push({
  key: 'catalog:sources',
  value: JSON.stringify({
    generatedAt,
    edgeSync: true,
    syncing: false,
    sources,
  }),
});

const outPath = path.resolve(process.cwd(), 'data', 'kv-seed.json');
fs.writeFileSync(outPath, JSON.stringify(entries), 'utf8');
db.close();
console.log(`[seed-kv] Wrote ${entries.length} KV entries (${storage.length} storage, ${ram.length} ram, ${cpu.length} cpu, ${gpu.length} gpu) to ${outPath}`);
