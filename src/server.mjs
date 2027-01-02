import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { loadEnv } from './env.mjs';
import { getSummaryStats, listSources, openDb, queryListings } from './db.mjs';
import { runSync } from './sync.mjs';
import { extractPublicAffiliateConfig } from '../public/affiliate.mjs';
import { buildRouteSeoMetadata, buildSitemapXml, injectSeoIntoHtml, resolveSeoRoute } from './seo.mjs';
import { buildFilteredRssXml, buildJsonFeed, buildRssXml } from './feeds.mjs';

loadEnv();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function sendBuffer(req, res, statusCode, contentType, buf, extraHeaders = {}) {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  const shouldGzip = buf.length > 1024 && /\bgzip\b/i.test(acceptEncoding);
  const headers = {
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  };
  if (shouldGzip) {
    const gz = zlib.gzipSync(buf, { level: 6 });
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
    headers['Content-Length'] = gz.length;
    res.writeHead(statusCode, headers);
    res.end(gz);
  } else {
    headers['Content-Length'] = buf.length;
    res.writeHead(statusCode, headers);
    res.end(buf);
  }
}

function sendJson(req, res, statusCode, payload, cacheControl = 'no-cache') {
  const buf = Buffer.from(JSON.stringify(payload), 'utf8');
  sendBuffer(req, res, statusCode, 'application/json; charset=utf-8', buf, {
    'Cache-Control': cacheControl,
  });
}

function publicSources(sources) {
  return sources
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
}

export function createAppServer({ db, publicDir = DEFAULT_PUBLIC_DIR, syncFn = runSync } = {}) {
  let syncInFlight = null;
  let lastSyncSummary = null;

  async function triggerSync(only = null) {
    if (syncInFlight) return syncInFlight;
    syncInFlight = (async () => {
      try {
        lastSyncSummary = await syncFn(db, { only });
        return lastSyncSummary;
      } finally {
        syncInFlight = null;
      }
    })();
    return syncInFlight;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      let pathname;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        return sendJson(req, res, 400, { error: 'Invalid URL encoding' });
      }

      if (pathname === '/api/health' && req.method === 'GET') {
        return sendJson(req, res, 200, {
          ok: true,
          syncing: Boolean(syncInFlight),
          stats: getSummaryStats(db),
        });
      }

      if (pathname === '/api/affiliate' && req.method === 'GET') {
        return sendJson(req, res, 200, {
          affiliate: extractPublicAffiliateConfig(process.env),
        });
      }

      if (pathname === '/api/sources' && req.method === 'GET') {
        return sendJson(req, res, 200, {
          syncing: Boolean(syncInFlight),
          lastSyncSummary,
          affiliate: extractPublicAffiliateConfig(process.env),
          sources: publicSources(listSources(db)),
        });
      }

      if ((pathname === '/api/listings' || pathname === '/api/listings/storage' || pathname === '/api/listings/ram' || pathname === '/api/listings/cpu' || pathname === '/api/listings/gpu') && req.method === 'GET') {
        const rawQCat = (url.searchParams.get('c') || url.searchParams.get('category') || '').toLowerCase();
        const qCat = rawQCat === 'cpus' ? 'cpu' : rawQCat === 'gpus' ? 'gpu' : rawQCat;
        const category = pathname === '/api/listings/ram' || qCat === 'ram'
          ? 'ram'
          : pathname === '/api/listings/cpu' || qCat === 'cpu'
            ? 'cpu'
            : pathname === '/api/listings/gpu' || qCat === 'gpu'
              ? 'gpu'
              : 'storage';
        const locale = (url.searchParams.get('locale') || '').toLowerCase();
        const includeOos = url.searchParams.get('oos') === '1';
        const items = queryListings(db, { category, locale, includeOutOfStock: includeOos });
        const sources = publicSources(listSources(db));
        return sendJson(
          req,
          res,
          200,
          {
            category,
            locale: locale || 'all',
            generatedAt: new Date().toISOString(),
            liveApi: true,
            affiliate: extractPublicAffiliateConfig(process.env),
            count: items.length,
            items,
            sources,
          },
          'public, max-age=60'
        );
      }

      if (pathname === '/api/sync' && req.method === 'POST') {
        const origin = req.headers.origin;
        const secFetchSite = req.headers['sec-fetch-site'] || '';
        if (secFetchSite === 'cross-site') {
          return sendJson(req, res, 403, { error: 'Forbidden origin' });
        }
        if (origin) {
          try {
            const oh = new URL(origin).hostname.toLowerCase();
            if (oh !== 'localhost' && oh !== '127.0.0.1' && oh !== '[::1]') {
              return sendJson(req, res, 403, { error: 'Forbidden origin' });
            }
          } catch {
            return sendJson(req, res, 403, { error: 'Invalid origin' });
          }
        }
        const onlyParam = url.searchParams.get('only');
        const only = onlyParam ? onlyParam.split(',').filter(Boolean) : null;
        const summary = await triggerSync(only);
        return sendJson(req, res, 200, {
          ok: true,
          summary,
          sources: publicSources(listSources(db)),
        });
      }

      if (pathname === '/sitemap.xml' && (req.method === 'GET' || req.method === 'HEAD')) {
        const xml = Buffer.from(buildSitemapXml(), 'utf8');
        if (req.method === 'HEAD') {
          res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Content-Length': xml.length });
          return res.end();
        }
        return sendBuffer(req, res, 200, 'application/xml; charset=utf-8', xml, { 'Cache-Control': 'public, max-age=3600' });
      }

      if (pathname === '/feeds/filter.xml' && (req.method === 'GET' || req.method === 'HEAD')) {
        const rawCat = (url.searchParams.get('c') || url.searchParams.get('category') || 'storage').toLowerCase();
        const cat = rawCat === 'ram' || rawCat === 'cpu' || rawCat === 'gpu' || rawCat === 'storage'
          ? rawCat
          : rawCat === 'cpus' ? 'cpu' : rawCat === 'gpus' ? 'gpu' : 'storage';
        const items = queryListings(db, { category: cat });
        const xml = Buffer.from(
          buildFilteredRssXml(items, {
            category: cat,
            params: url.searchParams,
            affiliateConfig: extractPublicAffiliateConfig(process.env),
          }),
          'utf8'
        );
        return sendBuffer(req, res, 200, 'application/rss+xml; charset=utf-8', xml, { 'Cache-Control': 'public, max-age=600' });
      }

      const rssScopes = {
        '/rss.xml': 'all',
        '/deals.xml': 'all',
        '/feeds/deals.xml': 'all',
        '/feeds/storage.xml': 'storage',
        '/feeds/ram.xml': 'ram',
        '/feeds/cpus.xml': 'cpu',
        '/feeds/gpus.xml': 'gpu',
        '/feeds/drops.xml': 'drops',
      };
      if ((pathname in rssScopes || pathname === '/feeds/deals.json') && (req.method === 'GET' || req.method === 'HEAD')) {
        const catalogs = {
          storage: queryListings(db, { category: 'storage' }),
          ram: queryListings(db, { category: 'ram' }),
          cpu: queryListings(db, { category: 'cpu' }),
          gpu: queryListings(db, { category: 'gpu' }),
        };
        const affiliateConfig = extractPublicAffiliateConfig(process.env);
        if (pathname === '/feeds/deals.json') {
          return sendJson(req, res, 200, buildJsonFeed(catalogs, { scope: 'all', affiliateConfig }), 'public, max-age=600');
        }
        const xml = Buffer.from(buildRssXml(catalogs, { scope: rssScopes[pathname], affiliateConfig }), 'utf8');
        return sendBuffer(req, res, 200, 'application/rss+xml; charset=utf-8', xml, { 'Cache-Control': 'public, max-age=600' });
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Method Not Allowed');
      }

      const seoRoute = resolveSeoRoute(pathname, url.searchParams);
      if (seoRoute) {
        const indexHtml = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
        const items = queryListings(db, { category: seoRoute.category });
        const sources = publicSources(listSources(db));
        const seo = buildRouteSeoMetadata(seoRoute, {
          items,
          totalCatalogCount: sources.reduce((s, x) => s + (x.item_count || 0), 0),
          retailerCount: sources.length,
        });
        const buf = Buffer.from(injectSeoIntoHtml(indexHtml, seo), 'utf8');
        if (req.method === 'HEAD') {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': buf.length });
          return res.end();
        }
        return sendBuffer(req, res, 200, 'text/html; charset=utf-8', buf, { 'Cache-Control': 'no-cache' });
      }

      // Static file serving
      const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const fullPath = path.resolve(publicDir, relPath);
      if (!fullPath.startsWith(publicDir + path.sep) && fullPath !== path.join(publicDir, 'index.html')) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Forbidden');
      }

      if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Not Found');
      }

      const ext = path.extname(fullPath).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      const content = fs.readFileSync(fullPath);
      if (req.method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': mime, 'Content-Length': content.length });
        return res.end();
      }
      return sendBuffer(req, res, 200, mime, content, {
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
      });
    } catch (err) {
      console.error('[server] Error:', err);
      sendJson(req, res, 500, { error: err.message });
    }
  });

  return { server, triggerSync };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isMain) {
  const port = Number(process.env.PORT || 3456);
  const host = process.env.HOST || '127.0.0.1';
  const intervalMinutes = Number(process.env.SYNC_INTERVAL_MINUTES ?? 240);
  const db = openDb();
  const { server, triggerSync } = createAppServer({ db });

  server.listen(port, host, async () => {
    console.log(`diskprices-multi running at http://${host}:${port}`);
    const stats = getSummaryStats(db);
    const total = stats.reduce((sum, r) => sum + r.count, 0);
    if (total === 0) {
      console.log('Database is empty — running initial sync in background...');
      triggerSync().catch((err) => console.error('[auto-sync] failed:', err));
    }
    if (intervalMinutes > 0) {
      setInterval(() => {
        triggerSync().catch((err) => console.error('[periodic-sync] failed:', err));
      }, intervalMinutes * 60 * 1000).unref();
    }
  });
}
