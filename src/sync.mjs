import { loadEnv } from './env.mjs';
import { openDb, replaceRetailerListings, upsertSource } from './db.mjs';
import { getAllAdapters } from './adapters/index.mjs';

loadEnv();

export async function runSync(db, { only = null, logger = console } = {}) {
  const adapters = getAllAdapters().filter((a) => !only || only.includes(a.slug));
  const summary = {
    startedAt: new Date().toISOString(),
    finishedAt: null,
    results: [],
    totalListings: 0,
  };

  await Promise.all(
    adapters.map(async (adapter) => {
      const configured = adapter.isConfigured();
      if (!configured) {
        upsertSource(db, {
          slug: adapter.slug,
          name: adapter.name,
          kind: adapter.kind,
          categories: adapter.categories,
          locale: adapter.locale,
          website: adapter.website,
          enabled: true,
          configured: false,
          requires_keys: adapter.requiresKeys,
          status: 'needs_key',
          item_count: 0,
          storage_count: 0,
          ram_count: 0,
          cpu_count: 0,
          gpu_count: 0,
          last_sync_at: null,
          last_error: null,
        });
        summary.results.push({ slug: adapter.slug, status: 'needs_key', count: 0 });
        return;
      }

      try {
        const { listings = [], warnings = [], skipped = false, syncedAt = null } = await adapter.sync();
        if (skipped && listings.length === 0) {
          upsertSource(db, {
            slug: adapter.slug,
            name: adapter.name,
            kind: adapter.kind,
            categories: adapter.categories,
            locale: adapter.locale,
            website: adapter.website,
            enabled: true,
            configured: false,
            requires_keys: adapter.requiresKeys,
            status: 'needs_key',
            item_count: 0,
            storage_count: 0,
            ram_count: 0,
            cpu_count: 0,
            gpu_count: 0,
            last_sync_at: null,
            last_error: null,
          });
          summary.results.push({ slug: adapter.slug, status: 'needs_key', count: 0 });
          return;
        }
        const now = syncedAt || new Date().toISOString();
        replaceRetailerListings(db, adapter.slug, listings);
        const storageCount = listings.filter((x) => x.category === 'storage').length;
        const ramCount = listings.filter((x) => x.category === 'ram').length;
        const cpuCount = listings.filter((x) => x.category === 'cpu').length;
        const gpuCount = listings.filter((x) => x.category === 'gpu').length;

        upsertSource(db, {
          slug: adapter.slug,
          name: adapter.name,
          kind: adapter.kind,
          categories: adapter.categories,
          locale: adapter.locale,
          website: adapter.website,
          enabled: true,
          configured: true,
          requires_keys: adapter.requiresKeys,
          status: 'ok',
          item_count: listings.length,
          storage_count: storageCount,
          ram_count: ramCount,
          cpu_count: cpuCount,
          gpu_count: gpuCount,
          last_sync_at: now,
          last_error: warnings.length ? warnings.slice(0, 2).join('; ') : null,
        });

        summary.totalListings += listings.length;
        summary.results.push({
          slug: adapter.slug,
          status: 'ok',
          count: listings.length,
          storageCount,
          ramCount,
          cpuCount,
          gpuCount,
          warnings: warnings.length,
        });
        logger.log(`[sync] ${adapter.name}: ${listings.length} items (${storageCount} storage, ${ramCount} ram, ${cpuCount} cpu, ${gpuCount} gpu)`);
      } catch (err) {
        const now = syncedAt || new Date().toISOString();
        upsertSource(db, {
          slug: adapter.slug,
          name: adapter.name,
          kind: adapter.kind,
          categories: adapter.categories,
          locale: adapter.locale,
          website: adapter.website,
          enabled: true,
          configured: true,
          requires_keys: adapter.requiresKeys,
          status: 'error',
          item_count: 0,
          storage_count: 0,
          ram_count: 0,
          cpu_count: 0,
          gpu_count: 0,
          last_sync_at: now,
          last_error: err.message,
        });
        summary.results.push({ slug: adapter.slug, status: 'error', error: err.message });
        logger.error(`[sync] ${adapter.name} failed: ${err.message}`);
      }
    })
  );

  summary.finishedAt = new Date().toISOString();
  return summary;
}

// CLI execution when run directly
const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isMain) {
  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const only = onlyArg ? onlyArg.slice('--only='.length).split(',').filter(Boolean) : null;
  const db = openDb();
  const res = await runSync(db, { only });
  console.log(`\nSync finished: ${res.totalListings} total listings across live retailers.`);
  db.close();
}
