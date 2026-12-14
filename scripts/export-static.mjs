import fs from 'node:fs';
import path from 'node:path';
import { listSources, openDb, queryListings } from '../src/db.mjs';

export function exportStaticData(db, outDir = path.resolve(process.cwd(), 'public', 'data')) {
  fs.mkdirSync(outDir, { recursive: true });
  const generatedAt = new Date().toISOString();
  const sources = listSources(db)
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

  for (const category of ['storage', 'ram', 'cpu', 'gpu']) {
    const items = queryListings(db, { category });
    const payload = {
      category,
      locale: 'all',
      generatedAt,
      liveApi: false,
      count: items.length,
      items,
      sources,
    };
    fs.writeFileSync(path.join(outDir, `${category}.json`), JSON.stringify(payload), 'utf8');
  }

  fs.writeFileSync(
    path.join(outDir, 'sources.json'),
    JSON.stringify({ generatedAt, syncing: false, sources }, null, 2),
    'utf8'
  );

  return { generatedAt, outDir };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isMain) {
  const db = openDb();
  const res = exportStaticData(db);
  db.close();
  console.log(`[export] Wrote static JSON feeds to ${res.outDir}`);
}
