import fs from 'node:fs';
import path from 'node:path';
import { listSources, openDb, queryListings } from '../src/db.mjs';

export function exportStaticData(db, outDir = path.resolve(process.cwd(), 'public', 'data')) {
  fs.mkdirSync(outDir, { recursive: true });
  const generatedAt = new Date().toISOString();
  const sources = listSources(db);

  for (const category of ['storage', 'ram']) {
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
