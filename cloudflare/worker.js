// Cloudflare Edge Worker for https://diskprices.app, https://ramprices.app, and https://cpuprices.app
// Serves live KV-backed catalog APIs and static UI assets directly from Cloudflare Workers Assets.
import { getAllAdapters } from "../src/adapters/index.mjs";
import { computeEbayChallengeResponse, DEFAULT_EBAY_DELETION_ENDPOINT } from "../src/ebay-deletion.mjs";
import { extractPublicAffiliateConfig } from "../public/affiliate.mjs";
import { buildRobotsTxt, buildRouteSeoMetadata, buildSeoCacheDoc, buildSitemapXml, injectSeoIntoHtml, resolveSeoRoute } from "../src/seo.mjs";
import { buildFilteredRssXml, buildJsonFeed, buildRssXml } from "../src/feeds.mjs";
import { updateCategoryPriceHistory } from "../src/history.mjs";
import { encodeFastCatalog } from "../public/fast-catalog.mjs";
import { isSupportedListing } from "../public/planner.mjs";

const MAX_REPORT_BODY_BYTES = 4096;
const MAX_FILTER_FEED_QUERY_BYTES = 512;
const MAX_REPORT_COUNT_KEYS = 500;
const PROD_REPORT_HOSTS = new Set([
  "diskprices.app",
  "www.diskprices.app",
  "ramprices.app",
  "www.ramprices.app",
  "cpuprices.app",
  "www.cpuprices.app",
]);
const CSP_HEADER = "default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests";

async function readBoundedText(request, maxBytes) {
  const clHeader = Number(request.headers.get("Content-Length") || 0);
  if (Number.isFinite(clHeader) && clHeader > maxBytes) {
    return { ok: false, status: 413, error: "Payload too large" };
  }
  if (!request.body) {
    const raw = await request.text();
    if (raw.length > maxBytes) return { ok: false, status: 413, error: "Payload too large" };
    return { ok: true, text: raw };
  }
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || !value.byteLength) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, status: 413, error: "Payload too large" };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return { ok: true, text: new TextDecoder("utf-8").decode(merged) };
}

function injectFastPreload(html, category) {
  if (!html || !category) return html;
  const link = `<link rel="preload" href="/api/fast/${category}" as="fetch" crossorigin="anonymous" fetchpriority="high">`;
  return html.includes("</head>") ? html.replace("</head>", `  ${link}\n</head>`) : html;
}

function etagMatches(inm, etag) {
  if (!inm || !etag) return false;
  const norm = (v) => String(v).trim().replace(/^W\//i, "");
  const target = norm(etag);
  return String(inm).split(",").some((part) => norm(part) === target || part.trim() === "*");
}

async function serveEdgeCachedKv(request, env, ctx, { kvKey, cacheControl, contentType = "application/json; charset=utf-8", extraHeaders = {}, fallbackText = null }) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const reqUrl = new URL(request.url);
  // Strip marketing/tracking query params (utm_*, fbclid, etc.) so traffic spikes share one PoP cache entry
  const normUrl = new URL(reqUrl.pathname, reqUrl.origin).toString();
  const cacheKey = cache ? new Request(normUrl, { method: "GET" }) : null;

  if (cache && cacheKey && (request.method === "GET" || request.method === "HEAD")) {
    const hit = await cache.match(cacheKey);
    if (hit) {
      const etag = hit.headers.get("ETag");
      if (etagMatches(request.headers.get("If-None-Match"), etag)) {
        return new Response(null, { status: 304, headers: hit.headers });
      }
      return request.method === "HEAD" ? new Response(null, { status: 200, headers: hit.headers }) : hit;
    }
  }

  const raw = env.CATALOG_KV ? await env.CATALOG_KV.get(kvKey, "text") : null;
  const body = raw ?? fallbackText;
  if (body == null) return null;

  // Lightweight weak ETag from payload length + generatedAt timestamp prefix
  const genMatch = body.slice(0, 220).match(/"generatedAt":"([^"]+)"|"updatedAt":"([^"]+)"/);
  const stamp = genMatch?.[1] || genMatch?.[2] || String(body.length);
  const etag = `W/"${kvKey}-${stamp}-${body.length}"`;

  const headers = securityHeaders({
    "Content-Type": contentType,
    "Cache-Control": cacheControl,
    ETag: etag,
    ...extraHeaders,
  });

  if (etagMatches(request.headers.get("If-None-Match"), etag)) {
    return new Response(null, { status: 304, headers });
  }

  const fullResp = new Response(body, { status: 200, headers });
  if (cache && cacheKey && raw !== null) {
    ctx?.waitUntil?.(cache.put(cacheKey, fullResp.clone()));
  }
  return request.method === "HEAD" ? new Response(null, { status: 200, headers }) : fullResp;
}

async function serveEdgeCachedResponse(request, ctx, { cacheUrl, cacheControl, contentType, build }) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = cache ? new Request(cacheUrl, { method: "GET" }) : null;
  if (cache && cacheKey && (request.method === "GET" || request.method === "HEAD")) {
    const hit = await cache.match(cacheKey);
    if (hit) {
      return request.method === "HEAD" ? new Response(null, { status: hit.status, headers: hit.headers }) : hit;
    }
  }
  const body = await build();
  const headers = securityHeaders({
    "Content-Type": contentType,
    "Cache-Control": cacheControl,
  });
  const fullResp = new Response(body, { status: 200, headers });
  if (cache && cacheKey) {
    ctx?.waitUntil?.(cache.put(cacheKey, fullResp.clone()));
  }
  return request.method === "HEAD" ? new Response(null, { status: 200, headers }) : fullResp;
}

const BOOL_ZERO_STRIP_KEYS = new Set(["helium", "pwdis", "array_pull", "white_label", "ecc", "shipping"]);

// Strip empty strings, null/undefined, and zero boolean/shipping flags to cut catalog JSON size ~35-45%.
// Preserves tensor_gen: 0 ("None (no Tensor hw)"), capacity_gb, total_price, price, and days_tracked.
function compactListingForCatalog(item) {
  const out = {};
  for (const [k, v] of Object.entries(item)) {
    if (v === null || v === undefined || v === "") continue;
    if (v === 0 && BOOL_ZERO_STRIP_KEYS.has(k)) continue;
    out[k] = v;
  }
  return out;
}

function securityHeaders(extra = {}) {
  return {
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Impact-Site-Verification": "4120d5d0-399d-4520-acd1-4324cf454bc2",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Content-Security-Policy": CSP_HEADER,
    ...extra,
  };
}

function assetCacheControl(pathname, searchParams) {
  if (pathname.endsWith(".html")) return "public, max-age=120, stale-while-revalidate=600";
  if (searchParams.has("v") && /\.(?:js|mjs|css)$/.test(pathname)) {
    return "public, max-age=31536000, immutable";
  }
  if (/\.(?:svg|ico|png|webmanifest)$/.test(pathname)) {
    return "public, max-age=86400, stale-while-revalidate=604800";
  }
  return "public, max-age=300, stale-while-revalidate=86400";
}

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: securityHeaders({
      "Content-Type": "application/json; charset=utf-8",
      ...extraHeaders,
    }),
  });
}

async function constantTimeEqual(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(String(a || ""));
  const bb = enc.encode(String(b || ""));
  if (ab.byteLength !== bb.byteLength || ab.byteLength === 0) return false;
  return crypto.subtle.timingSafeEqual(ab, bb);
}

function attachPrevPrices(newListings, prevListings) {
  const prevMap = new Map();
  for (const item of prevListings || []) {
    prevMap.set(item.id, { total_price: item.total_price, prev_price: item.prev_price ?? null });
  }
  return newListings.map((row) => {
    const old = prevMap.get(row.id);
    let prevPrice = row.prev_price ?? null;
    if (old) {
      if (Math.abs(old.total_price - row.total_price) >= 0.01) {
        prevPrice = old.total_price;
      } else {
        prevPrice = old.prev_price ?? null;
      }
    }
    return { ...row, prev_price: prevPrice };
  });
}

function toPublicSource(src) {
  return {
    slug: src.slug,
    name: src.name,
    kind: src.kind,
    categories: src.categories,
    locale: src.locale,
    website: src.website,
    status: src.status,
    item_count: src.item_count || 0,
    storage_count: src.storage_count || 0,
    ram_count: src.ram_count || 0,
    cpu_count: src.cpu_count || 0,
    gpu_count: src.gpu_count || 0,
    last_sync_at: src.last_sync_at || null,
  };
}

async function rebuildUnifiedCatalog(kv, allAdapters, env = {}) {
  const allStorage = [];
  const allRam = [];
  const allCpu = [];
  const allGpu = [];
  const allSources = [];

  const reportCounts = (await kv.get("reports:counts", "json")) || {};
  const reportCutoffMs = Date.now() - 14 * 86400 * 1000;

  for (const adapter of allAdapters) {
    if (!adapter.isConfigured()) continue;

    const [rawItems, rawSource] = await Promise.all([
      kv.get(`retailer:${adapter.slug}`, "json"),
      kv.get(`source:${adapter.slug}`, "json"),
    ]);

    const items = Array.isArray(rawItems) ? rawItems : [];
    let keptStorage = 0;
    let keptRam = 0;
    let keptCpu = 0;
    let keptGpu = 0;
    for (const item of items) {
      const cat = item.category === "ram" || item.category === "cpu" || item.category === "gpu" ? item.category : "storage";
      if (!isSupportedListing(item, cat)) continue;
      const rep = reportCounts[item.id];
      // Auto-suppress stale snapshot items confirmed dead/changed by 2+ reports,
      // or any listing confirmed sold_out by 3+ reports within the last 14 days
      if (rep) {
        if (item.is_snapshot && rep.count >= 2) continue;
        const soldOut = Number(rep?.reasons?.sold_out || 0);
        const lastAtMs = rep?.lastAt ? Date.parse(rep.lastAt) : 0;
        if (soldOut >= 3 && lastAtMs >= reportCutoffMs) continue;
      }
      if (cat === "ram") { allRam.push(item); keptRam++; }
      else if (cat === "cpu") { allCpu.push(item); keptCpu++; }
      else if (cat === "gpu") { allGpu.push(item); keptGpu++; }
      else { allStorage.push(item); keptStorage++; }
    }

    const keptTotal = keptStorage + keptRam + keptCpu + keptGpu;
    if (rawSource && rawSource.status !== "needs_key") {
      allSources.push(toPublicSource({
        ...rawSource,
        item_count: keptTotal,
        storage_count: keptStorage,
        ram_count: keptRam,
        cpu_count: keptCpu,
        gpu_count: keptGpu,
      }));
    } else if (!rawSource) {
      allSources.push(
        toPublicSource({
          slug: adapter.slug,
          name: adapter.name,
          kind: adapter.kind,
          categories: adapter.categories,
          locale: adapter.locale,
          website: adapter.website,
          status: "pending",
          item_count: keptTotal,
          storage_count: keptStorage,
          ram_count: keptRam,
          cpu_count: keptCpu,
          gpu_count: keptGpu,
          last_sync_at: null,
        })
      );
    }
  }

  const byBestValue = (a, b) => a.price_per_gb - b.price_per_gb || a.total_price - b.total_price;
  allStorage.sort(byBestValue);
  allRam.sort(byBestValue);
  allCpu.sort(byBestValue);
  allGpu.sort(byBestValue);
  allSources.sort((a, b) => (b.item_count - a.item_count) || a.name.localeCompare(b.name));

  const generatedAt = new Date().toISOString();
  const affiliate = extractPublicAffiliateConfig(env);

  const [prevHistStorage, prevHistRam, prevHistCpu, prevHistGpu] = await Promise.all([
    kv.get("history:storage", "json"),
    kv.get("history:ram", "json"),
    kv.get("history:cpu", "json"),
    kv.get("history:gpu", "json"),
  ]);
  const storageHist = updateCategoryPriceHistory(prevHistStorage, allStorage, generatedAt);
  const ramHist = updateCategoryPriceHistory(prevHistRam, allRam, generatedAt);
  const cpuHist = updateCategoryPriceHistory(prevHistCpu, allCpu, generatedAt);
  const gpuHist = updateCategoryPriceHistory(prevHistGpu, allGpu, generatedAt);

  const storageItems = storageHist.enrichedItems.map(compactListingForCatalog);
  const ramItems = ramHist.enrichedItems.map(compactListingForCatalog);
  const cpuItems = cpuHist.enrichedItems.map(compactListingForCatalog);
  const gpuItems = gpuHist.enrichedItems.map(compactListingForCatalog);
  const totalCatalogCount = allSources.reduce((sum, s) => sum + (s.item_count || 0), 0);
  const seoDoc = buildSeoCacheDoc(
    { storage: storageItems, ram: ramItems, cpu: cpuItems, gpu: gpuItems },
    { totalCatalogCount, retailerCount: allSources.length, generatedAt }
  );
  const counts = {
    storage: storageItems.length,
    ram: ramItems.length,
    cpu: cpuItems.length,
    gpu: gpuItems.length,
  };

  await Promise.all([
    kv.put("history:storage", JSON.stringify(storageHist.historyDoc)),
    kv.put("history:ram", JSON.stringify(ramHist.historyDoc)),
    kv.put("history:cpu", JSON.stringify(cpuHist.historyDoc)),
    kv.put("history:gpu", JSON.stringify(gpuHist.historyDoc)),
    kv.put("catalog:seo", JSON.stringify(seoDoc)),
    kv.put("fast:storage", JSON.stringify(encodeFastCatalog("storage", storageItems, { generatedAt, affiliate, sources: allSources }))),
    kv.put("fast:ram", JSON.stringify(encodeFastCatalog("ram", ramItems, { generatedAt, affiliate, sources: allSources }))),
    kv.put("fast:cpu", JSON.stringify(encodeFastCatalog("cpu", cpuItems, { generatedAt, affiliate, sources: allSources }))),
    kv.put("fast:gpu", JSON.stringify(encodeFastCatalog("gpu", gpuItems, { generatedAt, affiliate, sources: allSources }))),
    kv.put(
      "catalog:storage",
      JSON.stringify({
        category: "storage",
        locale: "all",
        generatedAt,
        liveApi: false,
        edgeSync: true,
        affiliate,
        count: storageItems.length,
        items: storageItems,
        sources: allSources,
      })
    ),
    kv.put(
      "catalog:ram",
      JSON.stringify({
        category: "ram",
        locale: "all",
        generatedAt,
        liveApi: false,
        edgeSync: true,
        affiliate,
        count: ramItems.length,
        items: ramItems,
        sources: allSources,
      })
    ),
    kv.put(
      "catalog:cpu",
      JSON.stringify({
        category: "cpu",
        locale: "all",
        generatedAt,
        liveApi: false,
        edgeSync: true,
        affiliate,
        count: cpuItems.length,
        items: cpuItems,
        sources: allSources,
      })
    ),
    kv.put(
      "catalog:gpu",
      JSON.stringify({
        category: "gpu",
        locale: "all",
        generatedAt,
        liveApi: false,
        edgeSync: true,
        affiliate,
        count: gpuItems.length,
        items: gpuItems,
        sources: allSources,
      })
    ),
    kv.put(
      "catalog:sources",
      JSON.stringify({
        generatedAt,
        edgeSync: true,
        syncing: false,
        affiliate,
        counts,
        sources: allSources,
      })
    ),
  ]);

  return {
    generatedAt,
    storageCount: allStorage.length,
    ramCount: allRam.length,
    cpuCount: allCpu.length,
    gpuCount: allGpu.length,
  };
}

async function runEdgeSync(env, batchFilter) {
  const kv = env.CATALOG_KV;
  if (!kv) throw new Error("CATALOG_KV binding is not configured");

  const allAdapters = getAllAdapters(env);
  const selected = batchFilter === "all"
    ? allAdapters
    : allAdapters.filter((a) => (a.batch ?? 0) === Number(batchFilter));

  const results = [];

  for (const adapter of selected) {
    const configured = adapter.isConfigured();
    if (!configured) {
      await kv.put(
        `source:${adapter.slug}`,
        JSON.stringify({
          slug: adapter.slug,
          name: adapter.name,
          kind: adapter.kind,
          categories: adapter.categories,
          locale: adapter.locale,
          website: adapter.website,
          enabled: 1,
          configured: 0,
          requires_keys: adapter.requiresKeys,
          status: "needs_key",
          item_count: 0,
          storage_count: 0,
          ram_count: 0,
          last_sync_at: null,
          last_error: null,
        })
      );
      results.push({ slug: adapter.slug, status: "needs_key" });
      continue;
    }

    try {
      const prevItems = await kv.get(`retailer:${adapter.slug}`, "json");
      const { listings = [], warnings = [], skipped = false, syncedAt = null } = await adapter.sync();
      if (skipped && listings.length === 0) {
        await kv.put(
          `source:${adapter.slug}`,
          JSON.stringify({
            slug: adapter.slug,
            name: adapter.name,
            kind: adapter.kind,
            categories: adapter.categories,
            locale: adapter.locale,
            website: adapter.website,
            enabled: 1,
            configured: 0,
            requires_keys: adapter.requiresKeys,
            status: "needs_key",
            item_count: 0,
            storage_count: 0,
            ram_count: 0,
            cpu_count: 0,
            gpu_count: 0,
            last_sync_at: null,
            last_error: null,
          })
        );
        results.push({ slug: adapter.slug, status: "needs_key" });
        continue;
      }
      const enriched = attachPrevPrices(listings, prevItems);
      const now = new Date().toISOString();
      const storageCount = enriched.filter((x) => x.category === "storage").length;
      const ramCount = enriched.filter((x) => x.category === "ram").length;
      const cpuCount = enriched.filter((x) => x.category === "cpu").length;
      const gpuCount = enriched.filter((x) => x.category === "gpu").length;

      await Promise.all([
        kv.put(`retailer:${adapter.slug}`, JSON.stringify(enriched)),
        kv.put(
          `source:${adapter.slug}`,
          JSON.stringify({
            slug: adapter.slug,
            name: adapter.name,
            kind: adapter.kind,
            categories: adapter.categories,
            locale: adapter.locale,
            website: adapter.website,
            enabled: 1,
            configured: 1,
            requires_keys: adapter.requiresKeys,
            status: "ok",
            item_count: enriched.length,
            storage_count: storageCount,
            ram_count: ramCount,
            cpu_count: cpuCount,
            gpu_count: gpuCount,
            last_sync_at: syncedAt || now,
            last_error: warnings.length ? warnings.slice(0, 2).join("; ") : null,
          })
        ),
      ]);
      results.push({ slug: adapter.slug, status: "ok", count: enriched.length });
    } catch (err) {
      console.error(JSON.stringify({ event: "adapter_sync_error", slug: adapter.slug, error: String(err) }));
      const prevSource = await kv.get(`source:${adapter.slug}`, "json");
      await kv.put(
        `source:${adapter.slug}`,
        JSON.stringify({
          ...(prevSource || {
            slug: adapter.slug,
            name: adapter.name,
            kind: adapter.kind,
            categories: adapter.categories,
            locale: adapter.locale,
            website: adapter.website,
            enabled: 1,
            configured: 1,
            requires_keys: adapter.requiresKeys,
            item_count: 0,
            storage_count: 0,
            ram_count: 0,
          }),
          status: "error",
          last_error: String(err?.message || err),
        })
      );
      results.push({ slug: adapter.slug, status: "error", error: String(err?.message || err) });
    }
  }

  const rebuilt = await rebuildUnifiedCatalog(kv, allAdapters, env);
  return { batch: batchFilter, ...rebuilt, results };
}

export default {
  async scheduled(controller, env) {
    const hour = new Date(controller.scheduledTime || Date.now()).getUTCHours();
    const batch = Math.floor(hour / 2) % 6;
    const summary = await runEdgeSync(env, batch);
    console.log(JSON.stringify({ event: "scheduled_sync_complete", ...summary }));
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Canonical apex redirect: www.diskprices.app -> diskprices.app
    // Canonicalize www.* -> apex
    if (url.hostname === "www.diskprices.app") {
      url.hostname = "diskprices.app";
      return Response.redirect(url.toString(), 301);
    }
    if (url.hostname === "www.ramprices.app") {
      url.hostname = "ramprices.app";
      return Response.redirect(url.toString(), 301);
    }
    if (url.hostname === "www.cpuprices.app") {
      url.hostname = "cpuprices.app";
      return Response.redirect(url.toString(), 301);
    }

    // Canonicalize category & preset paths across dedicated domains (ramprices.app, cpuprices.app, diskprices.app)
    const cleanPath = url.pathname.replace(/\/+$/, "") || "/";
    const RAM_PATHS = new Set(["/ram", "/ddr5-ram", "/server-ram"]);
    const CPU_PATHS = new Set(["/cpus", "/am5-cpus"]);
    const DISK_PATHS = new Set(["/storage", "/gpus", "/nas-drives", "/nvme-ssds", "/gaming-gpus", "/ai-gpus", "/low-power-gpus"]);

    if (url.hostname === "diskprices.app") {
      if (RAM_PATHS.has(cleanPath)) {
        const destPath = cleanPath === "/ram" ? "/" : cleanPath;
        return Response.redirect(new URL(`${destPath}${url.search}`, "https://ramprices.app").toString(), 301);
      }
      if (CPU_PATHS.has(cleanPath)) {
        const destPath = cleanPath === "/cpus" ? "/" : cleanPath;
        return Response.redirect(new URL(`${destPath}${url.search}`, "https://cpuprices.app").toString(), 301);
      }
    } else if (url.hostname === "ramprices.app") {
      if (cleanPath === "/ram") {
        return Response.redirect(new URL(`/${url.search}`, "https://ramprices.app").toString(), 301);
      }
      if (CPU_PATHS.has(cleanPath)) {
        const destPath = cleanPath === "/cpus" ? "/" : cleanPath;
        return Response.redirect(new URL(`${destPath}${url.search}`, "https://cpuprices.app").toString(), 301);
      }
      if (DISK_PATHS.has(cleanPath)) {
        const destPath = cleanPath === "/storage" ? "/" : cleanPath;
        return Response.redirect(new URL(`${destPath}${url.search}`, "https://diskprices.app").toString(), 301);
      }
    } else if (url.hostname === "cpuprices.app") {
      if (cleanPath === "/cpus") {
        return Response.redirect(new URL(`/${url.search}`, "https://cpuprices.app").toString(), 301);
      }
      if (RAM_PATHS.has(cleanPath)) {
        const destPath = cleanPath === "/ram" ? "/" : cleanPath;
        return Response.redirect(new URL(`${destPath}${url.search}`, "https://ramprices.app").toString(), 301);
      }
      if (DISK_PATHS.has(cleanPath)) {
        const destPath = cleanPath === "/storage" ? "/" : cleanPath;
        return Response.redirect(new URL(`${destPath}${url.search}`, "https://diskprices.app").toString(), 301);
      }
    }

    // eBay Marketplace Account Deletion/Closure Notification webhook
    // Spec: GET ?challenge_code=... -> SHA-256(challengeCode + verificationToken + endpoint)
    //       POST -> acknowledge with 200 OK (diskprices.app stores zero eBay user PII)
    if (url.pathname === "/api/ebay-deletion") {
      if (request.method === "GET") {
        const challengeCode = url.searchParams.get("challenge_code");
        if (!challengeCode) {
          return jsonResponse({ error: "Missing challenge_code" }, 400, { "Cache-Control": "no-store" });
        }
        if (!env.EBAY_VERIFICATION_TOKEN) {
          return jsonResponse({ error: "Verification token not configured" }, 503, { "Cache-Control": "no-store" });
        }
        const endpoint = env.EBAY_DELETION_ENDPOINT || DEFAULT_EBAY_DELETION_ENDPOINT;
        const challengeResponse = await computeEbayChallengeResponse(
          challengeCode,
          env.EBAY_VERIFICATION_TOKEN,
          endpoint
        );
        return jsonResponse({ challengeResponse }, 200, { "Cache-Control": "no-store" });
      }
      if (request.method === "POST") {
        let meta = {};
        try {
          const body = await request.json();
          meta = {
            topic: body?.metadata?.topic || null,
            notificationId: body?.notification?.notificationId || null,
          };
        } catch {}
        console.log(JSON.stringify({ event: "ebay_account_deletion_ack", ...meta }));
        return jsonResponse({ ok: true }, 200, { "Cache-Control": "no-store" });
      }
      return new Response("Method Not Allowed", {
        status: 405,
        headers: securityHeaders({ Allow: "GET, POST", "Cache-Control": "no-store" }),
      });
    }

    // User listing issue reports (sold out, wrong price, wrong spec) — origin-checked & edge rate-limited
    if (url.pathname === "/api/report" && request.method === "POST") {
      if (!env.CATALOG_KV) {
        return jsonResponse({ error: "Storage unavailable" }, 503, { "Cache-Control": "no-store" });
      }
      const isLocalDev = url.hostname === "localhost" || url.hostname === "127.0.0.1";
      const originHdr = request.headers.get("Origin");
      const secFetchSite = request.headers.get("Sec-Fetch-Site") || "";
      if (originHdr) {
        try {
          const oh = new URL(originHdr).hostname.toLowerCase();
          const allowed = PROD_REPORT_HOSTS.has(oh) || (isLocalDev && (oh === "localhost" || oh === "127.0.0.1"));
          if (!allowed) {
            return jsonResponse({ error: "Forbidden origin" }, 403, { "Cache-Control": "no-store" });
          }
        } catch {
          return jsonResponse({ error: "Invalid origin" }, 403, { "Cache-Control": "no-store" });
        }
      } else if (secFetchSite !== "same-origin") {
        return jsonResponse({ error: "Origin required" }, 403, { "Cache-Control": "no-store" });
      }
      const contentType = (request.headers.get("Content-Type") || "").toLowerCase();
      if (!contentType.includes("application/json")) {
        return jsonResponse({ error: "Expected application/json" }, 415, { "Cache-Control": "no-store" });
      }
      const clientIp = (request.headers.get("CF-Connecting-IP") || "unknown").replace(/[^a-fA-F0-9:.]/g, "").slice(0, 64);
      if (env.REPORT_LIMITER) {
        try {
          const { success } = await env.REPORT_LIMITER.limit({ key: `report:${clientIp}` });
          if (!success) {
            return jsonResponse({ error: "Too many reports, try again later" }, 429, { "Cache-Control": "no-store", "Retry-After": "60" });
          }
        } catch {
          // Fall through to caches.default limiter if binding unavailable in local dev
        }
      }
      const rawRead = await readBoundedText(request, MAX_REPORT_BODY_BYTES);
      if (!rawRead.ok) {
        return jsonResponse({ error: rawRead.error }, rawRead.status, { "Cache-Control": "no-store" });
      }
      let body = null;
      try {
        body = JSON.parse(rawRead.text);
      } catch {
        return jsonResponse({ error: "Invalid JSON" }, 400, { "Cache-Control": "no-store" });
      }
      const VALID_REASONS = new Set(["sold_out", "wrong_price", "wrong_spec", "broken_link"]);
      const VALID_CATS = new Set(["storage", "ram", "cpu", "gpu"]);
      const id = String(body?.id || "").trim().slice(0, 120);
      const reason = String(body?.reason || "").trim();
      const category = VALID_CATS.has(body?.category) ? body.category : "storage";
      if (!id || !VALID_REASONS.has(reason)) {
        return jsonResponse({ error: "Missing or invalid listing id / reason" }, 400, { "Cache-Control": "no-store" });
      }
      const edgeCache = typeof caches !== "undefined" ? caches.default : null;
      if (edgeCache) {
        const dedupeReq = new Request(`https://rate.internal/report/dedupe/${encodeURIComponent(clientIp)}/${encodeURIComponent(id)}`);
        if (await edgeCache.match(dedupeReq)) {
          return jsonResponse({ ok: true, deduplicated: true }, 200, { "Cache-Control": "no-store" });
        }
        const bucketReq = new Request(`https://rate.internal/report/ip/${encodeURIComponent(clientIp)}`);
        const bucketHit = await edgeCache.match(bucketReq);
        const ipCount = bucketHit ? Number(await bucketHit.text()) || 0 : 0;
        if (ipCount >= 5) {
          return jsonResponse({ error: "Too many reports, try again later" }, 429, { "Cache-Control": "no-store", "Retry-After": "600" });
        }
        ctx?.waitUntil?.(
          Promise.all([
            edgeCache.put(dedupeReq, new Response("1", { headers: { "Cache-Control": "max-age=3600" } })),
            edgeCache.put(bucketReq, new Response(String(ipCount + 1), { headers: { "Cache-Control": "max-age=600" } })),
          ])
        );
      }
      const now = new Date().toISOString();
      const entry = {
        id,
        category,
        reason,
        retailer: String(body?.retailer || "").trim().slice(0, 40),
        title: String(body?.title || "").trim().slice(0, 180),
        price: Number.isFinite(Number(body?.price)) ? Number(body.price) : null,
        at: now,
      };
      // Coalesce burst writes per listing (Cloudflare KV allows ~1 write/sec per key)
      if (edgeCache) {
        const writeLockReq = new Request("https://rate.internal/report/kv-write-lock");
        if (await edgeCache.match(writeLockReq)) {
          return jsonResponse({ ok: true, queued: true }, 202, { "Cache-Control": "no-store" });
        }
        ctx?.waitUntil?.(edgeCache.put(writeLockReq, new Response("1", { headers: { "Cache-Control": "max-age=3" } })));
      }
      try {
        const [prevLog, prevCounts] = await Promise.all([
          env.CATALOG_KV.get("reports:log", "json"),
          env.CATALOG_KV.get("reports:counts", "json"),
        ]);
        const nextLog = [entry, ...(Array.isArray(prevLog) ? prevLog : [])].slice(0, 250);
        const nextCounts = prevCounts && typeof prevCounts === "object" ? { ...prevCounts } : {};
        const cur = nextCounts[id] || { count: 0, reasons: {}, title: entry.title, retailer: entry.retailer, category, price: entry.price };
        cur.count += 1;
        cur.reasons[reason] = (cur.reasons[reason] || 0) + 1;
        cur.lastAt = now;
        nextCounts[id] = cur;
        // Bound reports:counts map so KV value cannot grow indefinitely
        const countEntries = Object.entries(nextCounts);
        const boundedCounts = countEntries.length > MAX_REPORT_COUNT_KEYS
          ? Object.fromEntries(
              countEntries
                .sort((a, b) => Date.parse(b[1]?.lastAt || 0) - Date.parse(a[1]?.lastAt || 0))
                .slice(0, MAX_REPORT_COUNT_KEYS)
            )
          : nextCounts;
        await Promise.all([
          env.CATALOG_KV.put("reports:log", JSON.stringify(nextLog)),
          env.CATALOG_KV.put("reports:counts", JSON.stringify(boundedCounts)),
        ]);
        return jsonResponse({ ok: true, count: cur.count }, 200, { "Cache-Control": "no-store" });
      } catch (err) {
        console.error(JSON.stringify({ event: "report_kv_error", error: String(err) }));
        return jsonResponse({ ok: true, queued: true }, 202, { "Cache-Control": "no-store" });
      }
    }

    // Authenticated report log inspection
    if (url.pathname === "/api/reports" && request.method === "GET") {
      if (!env.SYNC_TOKEN) {
        return jsonResponse({ error: "Disabled" }, 403);
      }
      const auth = request.headers.get("Authorization") || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      if (!(await constantTimeEqual(token, env.SYNC_TOKEN))) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      const [log, counts] = await Promise.all([
        env.CATALOG_KV.get("reports:log", "json"),
        env.CATALOG_KV.get("reports:counts", "json"),
      ]);
      return jsonResponse({ count: Array.isArray(log) ? log.length : 0, counts: counts || {}, log: log || [] }, 200, { "Cache-Control": "no-store" });
    }

    // Authenticated manual sync trigger (only active when SYNC_TOKEN secret is set)
    if (url.pathname === "/api/sync" && request.method === "POST") {
      if (!env.SYNC_TOKEN) {
        return jsonResponse({ error: "Manual edge sync is disabled" }, 403);
      }
      const auth = request.headers.get("Authorization") || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      if (!(await constantTimeEqual(token, env.SYNC_TOKEN))) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      const batch = url.searchParams.get("batch") ?? "0";
      const summary = await runEdgeSync(env, batch);
      return jsonResponse({ ok: true, summary }, 200, { "Cache-Control": "no-store" });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: securityHeaders({ Allow: "GET, HEAD", "Cache-Control": "no-store" }),
      });
    }

    if (url.pathname === "/api/affiliate") {
      return jsonResponse(
        { affiliate: extractPublicAffiliateConfig(env) },
        200,
        { "Cache-Control": "public, max-age=300" }
      );
    }

    // Dynamic host-aware XML Sitemap & robots.txt (edge-cached to protect KV under crawler bursts)
    if (url.pathname === "/sitemap.xml") {
      return serveEdgeCachedResponse(request, ctx, {
        cacheUrl: new URL("/sitemap.xml", `https://${url.hostname}`).toString(),
        cacheControl: "public, max-age=3600, stale-while-revalidate=86400",
        contentType: "application/xml; charset=utf-8",
        build: async () => {
          const src = env.CATALOG_KV ? await env.CATALOG_KV.get("catalog:sources", "json") : null;
          return buildSitemapXml(src?.generatedAt || new Date().toISOString(), url.hostname);
        },
      });
    }

    if (url.pathname === "/robots.txt") {
      const txt = buildRobotsTxt(url.hostname);
      return new Response(request.method === "HEAD" ? null : txt, {
        status: 200,
        headers: securityHeaders({
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        }),
      });
    }

    // Filter-scoped RSS 2.0 feed (/feeds/filter.xml?c=storage&min_cap=16&cmr=1&drops=1...)
    if (env.CATALOG_KV && url.pathname === "/feeds/filter.xml") {
      if (url.search.length > MAX_FILTER_FEED_QUERY_BYTES) {
        return new Response("Query string too long", {
          status: 400,
          headers: securityHeaders({ "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }),
        });
      }
      const rawCat = (url.searchParams.get("c") || url.searchParams.get("category") || "").toLowerCase();
      const defaultCat = url.hostname === "ramprices.app" ? "ram" : url.hostname === "cpuprices.app" ? "cpu" : "storage";
      const cat = rawCat === "ram" || rawCat === "cpu" || rawCat === "gpu" || rawCat === "storage"
        ? rawCat
        : rawCat === "cpus"
          ? "cpu"
          : rawCat === "gpus"
            ? "gpu"
            : defaultCat;
      const sortedParams = new URLSearchParams([...url.searchParams.entries()].sort((a, b) => a[0].localeCompare(b[0])));
      const cacheUrl = new URL(`/feeds/filter.xml?${sortedParams.toString()}`, `https://${url.hostname}`).toString();
      return serveEdgeCachedResponse(request, ctx, {
        cacheUrl,
        cacheControl: "public, max-age=600, s-maxage=900, stale-while-revalidate=3600",
        contentType: "application/rss+xml; charset=utf-8",
        build: async () => {
          const doc = await env.CATALOG_KV.get(`catalog:${cat}`, "json");
          return buildFilteredRssXml(doc?.items || [], {
            category: cat,
            params: url.searchParams,
            host: url.hostname,
            affiliateConfig: extractPublicAffiliateConfig(env),
            generatedAt: doc?.generatedAt || new Date().toISOString(),
          });
        },
      });
    }

    // Live Deals RSS 2.0 & JSON Feed 1.1 endpoints (edge-cached so RSS readers and bots never hammer KV)
    const RSS_SCOPES = {
      "/rss.xml": "all",
      "/deals.xml": "all",
      "/feeds/deals.xml": "all",
      "/feeds/storage.xml": "storage",
      "/feeds/ram.xml": "ram",
      "/feeds/cpus.xml": "cpu",
      "/feeds/gpus.xml": "gpu",
      "/feeds/drops.xml": "drops",
    };
    if (env.CATALOG_KV && (url.pathname in RSS_SCOPES || url.pathname === "/feeds/deals.json")) {
      const scope = RSS_SCOPES[url.pathname] || "all";
      const isJsonFeed = url.pathname === "/feeds/deals.json";
      return serveEdgeCachedResponse(request, ctx, {
        cacheUrl: new URL(url.pathname, `https://${url.hostname}`).toString(),
        cacheControl: "public, max-age=600, s-maxage=900, stale-while-revalidate=3600",
        contentType: isJsonFeed ? "application/feed+json; charset=utf-8" : "application/rss+xml; charset=utf-8",
        build: async () => {
          const needAll = scope === "all" || scope === "drops";
          const [storageDoc, ramDoc, cpuDoc, gpuDoc] = await Promise.all([
            needAll || scope === "storage" ? env.CATALOG_KV.get("catalog:storage", "json") : null,
            needAll || scope === "ram" ? env.CATALOG_KV.get("catalog:ram", "json") : null,
            needAll || scope === "cpu" ? env.CATALOG_KV.get("catalog:cpu", "json") : null,
            needAll || scope === "gpu" ? env.CATALOG_KV.get("catalog:gpu", "json") : null,
          ]);
          const catalogs = {
            storage: storageDoc?.items || [],
            ram: ramDoc?.items || [],
            cpu: cpuDoc?.items || [],
            gpu: gpuDoc?.items || [],
          };
          const generatedAt = storageDoc?.generatedAt || ramDoc?.generatedAt || cpuDoc?.generatedAt || gpuDoc?.generatedAt || new Date().toISOString();
          const affiliateConfig = extractPublicAffiliateConfig(env);
          if (isJsonFeed) {
            return JSON.stringify(buildJsonFeed(catalogs, { scope: "all", affiliateConfig, generatedAt }), null, 2);
          }
          return buildRssXml(catalogs, { scope, affiliateConfig, generatedAt });
        },
      });
    }

    // Live KV-backed catalog APIs
    if (env.CATALOG_KV && url.pathname === "/api/health") {
      return serveEdgeCachedResponse(request, ctx, {
        cacheUrl: new URL("/api/health", `https://${url.hostname}`).toString(),
        cacheControl: "public, max-age=60, stale-while-revalidate=300",
        contentType: "application/json; charset=utf-8",
        build: async () => {
          const src = await env.CATALOG_KV.get("catalog:sources", "json");
          let counts = src?.counts;
          if (!counts) {
            const [storage, ram, cpu, gpu] = await Promise.all([
              env.CATALOG_KV.get("catalog:storage", "json"),
              env.CATALOG_KV.get("catalog:ram", "json"),
              env.CATALOG_KV.get("catalog:cpu", "json"),
              env.CATALOG_KV.get("catalog:gpu", "json"),
            ]);
            counts = {
              storage: storage?.count ?? 0,
              ram: ram?.count ?? 0,
              cpu: cpu?.count ?? 0,
              gpu: gpu?.count ?? 0,
            };
          }
          return JSON.stringify({
            ok: true,
            source: src ? "cloudflare-kv" : "empty",
            generatedAt: src?.generatedAt || null,
            counts,
          });
        },
      });
    }

    // Ultra-compact columnar catalog endpoint for sub-100ms browser loads (Edge-cached + ETag 304)
    if (
      env.CATALOG_KV &&
      (url.pathname === "/api/fast/storage" ||
        url.pathname === "/api/fast/ram" ||
        url.pathname === "/api/fast/cpu" ||
        url.pathname === "/api/fast/gpu")
    ) {
      const cat = url.pathname.slice("/api/fast/".length);
      const fastResp = await serveEdgeCachedKv(request, env, ctx, {
        kvKey: `fast:${cat}`,
        cacheControl: "public, max-age=600, s-maxage=900, stale-while-revalidate=7200",
        extraHeaders: { "X-Catalog-Source": "cloudflare-kv-fast" },
      });
      if (fastResp) return fastResp;
      const stdResp = await serveEdgeCachedKv(request, env, ctx, {
        kvKey: `catalog:${cat}`,
        cacheControl: "public, max-age=600, s-maxage=900, stale-while-revalidate=7200",
        extraHeaders: { "X-Catalog-Source": "cloudflare-kv" },
      });
      if (stdResp) return stdResp;
    }

    if (
      env.CATALOG_KV &&
      (url.pathname === "/api/listings/storage" ||
        url.pathname === "/api/listings/ram" ||
        url.pathname === "/api/listings/cpu" ||
        url.pathname === "/api/listings/gpu" ||
        url.pathname === "/api/sources")
    ) {
      const key = url.pathname === "/api/listings/ram"
        ? "catalog:ram"
        : url.pathname === "/api/listings/cpu"
          ? "catalog:cpu"
          : url.pathname === "/api/listings/gpu"
            ? "catalog:gpu"
            : url.pathname === "/api/sources"
              ? "catalog:sources"
              : "catalog:storage";
      const resp = await serveEdgeCachedKv(request, env, ctx, {
        kvKey: key,
        cacheControl: "public, max-age=600, s-maxage=900, stale-while-revalidate=7200",
        extraHeaders: { "X-Catalog-Source": "cloudflare-kv" },
      });
      if (resp) return resp;
    }

    if (
      env.CATALOG_KV &&
      (url.pathname === "/api/history/storage" ||
        url.pathname === "/api/history/ram" ||
        url.pathname === "/api/history/cpu" ||
        url.pathname === "/api/history/gpu")
    ) {
      const histCat = url.pathname.slice("/api/history/".length);
      const resp = await serveEdgeCachedKv(request, env, ctx, {
        kvKey: `history:${histCat}`,
        cacheControl: "public, max-age=600, stale-while-revalidate=3600",
        fallbackText: '{"updatedAt":null,"days":{}}',
      });
      if (resp) return resp;
    }

    // Route-aware SEO HTML rewriting for /, /storage, /ram, /cpus, /gpus, and preset landing pages
    const effectiveSeoPath =
      cleanPath === "/" && url.hostname === "ramprices.app"
        ? "/ram"
        : cleanPath === "/" && url.hostname === "cpuprices.app"
          ? "/cpus"
          : url.pathname;
    const seoRoute = resolveSeoRoute(effectiveSeoPath, url.searchParams);
    if (seoRoute) {
      const cache = typeof caches !== "undefined" ? caches.default : null;
      const cacheUrl = new URL(seoRoute.path, `https://${url.hostname}`);
      const cacheKey = cache ? new Request(cacheUrl.toString(), { method: "GET" }) : null;

      if (cache && cacheKey && request.method === "GET") {
        const hit = await cache.match(cacheKey);
        if (hit) return hit;
      }

      try {
        const [assetRes, seoCacheDoc] = await Promise.all([
          env.ASSETS.fetch(new Request(new URL("/index.html", url.origin), { method: "GET" })),
          env.CATALOG_KV ? env.CATALOG_KV.get("catalog:seo", "json") : null,
        ]);

        const rawHtml = await assetRes.text();
        let seo = seoCacheDoc?.routes?.[seoRoute.path] || null;
        if (!seo) {
          // Cold-start fallback before first catalog:seo rebuild
          const [catDoc, srcDoc] = await Promise.all([
            env.CATALOG_KV ? env.CATALOG_KV.get(`catalog:${seoRoute.category}`, "json") : null,
            env.CATALOG_KV ? env.CATALOG_KV.get("catalog:sources", "json") : null,
          ]);
          const sources = Array.isArray(srcDoc?.sources) ? srcDoc.sources : [];
          const totalCatalogCount = sources.reduce((sum, s) => sum + (s.item_count || 0), 0);
          seo = buildRouteSeoMetadata(seoRoute, {
            items: catDoc?.items || [],
            totalCatalogCount,
            retailerCount: sources.length,
            host: url.hostname,
          });
        }
        const rewritten = injectFastPreload(injectSeoIntoHtml(rawHtml, seo), seoRoute.category);

        const headers = new Headers(assetRes.headers);
        for (const [k, v] of Object.entries(securityHeaders())) {
          headers.set(k, v);
        }
        headers.set("Content-Type", "text/html; charset=utf-8");
        headers.set("Cache-Control", "public, max-age=300, stale-while-revalidate=3600");
        headers.delete("content-length");

        const fullResp = new Response(rewritten, { status: assetRes.status, headers });
        if (cache && cacheKey && assetRes.status === 200 && request.method === "GET") {
          ctx?.waitUntil?.(cache.put(cacheKey, fullResp.clone()));
        }
        return request.method === "HEAD"
          ? new Response(null, { status: assetRes.status, headers })
          : fullResp;
      } catch (err) {
        console.error(JSON.stringify({ event: "seo_html_error", path: url.pathname, error: String(err) }));
      }
    }

    // Serve static UI assets directly from Cloudflare Workers Static Assets
    const assetPath = (cleanPath === "/cwm" || url.pathname === "/cwm/")
      ? "/cwm/index.html"
      : url.pathname;
    try {
      const assetReq = new Request(new URL(assetPath, url.origin), {
        method: request.method === "HEAD" ? "HEAD" : "GET",
      });
      let assetRes = await env.ASSETS.fetch(assetReq);
      let status = assetRes.status;

      if (status === 404) {
        const notFoundRes = await env.ASSETS.fetch(new Request(new URL("/404.html", url.origin), { method: "GET" }));
        if (notFoundRes.ok) {
          const nfHeaders = new Headers(notFoundRes.headers);
          for (const [k, v] of Object.entries(securityHeaders())) nfHeaders.set(k, v);
          nfHeaders.set("Content-Type", "text/html; charset=utf-8");
          nfHeaders.set("Cache-Control", "no-cache");
          return new Response(request.method === "HEAD" ? null : notFoundRes.body, {
            status: 404,
            headers: nfHeaders,
          });
        }
      }

      const headers = new Headers(assetRes.headers);
      for (const [k, v] of Object.entries(securityHeaders())) {
        headers.set(k, v);
      }
      headers.set("Cache-Control", assetCacheControl(assetPath, url.searchParams));

      return new Response(request.method === "HEAD" ? null : assetRes.body, {
        status,
        statusText: assetRes.statusText,
        headers,
      });
    } catch (err) {
      console.error(JSON.stringify({ event: "asset_error", path: url.pathname, error: String(err) }));
      return new Response("Asset unavailable", {
        status: 500,
        headers: securityHeaders({ "Content-Type": "text/plain; charset=utf-8" }),
      });
    }
  },
};
