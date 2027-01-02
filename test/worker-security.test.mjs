import test from "node:test";
import assert from "node:assert/strict";
import worker from "../cloudflare/worker.js";

function makeKv(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    async get(key, type) {
      if (!store.has(key)) return null;
      const val = store.get(key);
      return type === "json" ? JSON.parse(val) : val;
    },
    async put(key, val) {
      store.set(key, String(val));
    },
  };
}

const noopCtx = { waitUntil() {} };

test("POST /api/report rejects missing Origin, localhost in prod, and non-JSON Content-Type", async () => {
  const env = { CATALOG_KV: makeKv() };

  const noOrigin = await worker.fetch(
    new Request("https://diskprices.app/api/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "item-1", reason: "sold_out" }),
    }),
    env,
    noopCtx
  );
  assert.equal(noOrigin.status, 403);

  const localhostOrigin = await worker.fetch(
    new Request("https://diskprices.app/api/report", {
      method: "POST",
      headers: { Origin: "http://localhost:3000", "Content-Type": "application/json" },
      body: JSON.stringify({ id: "item-1", reason: "sold_out" }),
    }),
    env,
    noopCtx
  );
  assert.equal(localhostOrigin.status, 403);

  const wrongCt = await worker.fetch(
    new Request("https://diskprices.app/api/report", {
      method: "POST",
      headers: { Origin: "https://diskprices.app", "Content-Type": "text/plain" },
      body: JSON.stringify({ id: "item-1", reason: "sold_out" }),
    }),
    env,
    noopCtx
  );
  assert.equal(wrongCt.status, 415);
});

test("POST /api/report enforces REPORT_LIMITER, bounded body size, and caps reports:counts at 500 keys", async () => {
  const kv = makeKv();
  const blockedEnv = {
    CATALOG_KV: kv,
    REPORT_LIMITER: { limit: async () => ({ success: false }) },
  };
  const rlRes = await worker.fetch(
    new Request("https://diskprices.app/api/report", {
      method: "POST",
      headers: {
        Origin: "https://diskprices.app",
        "Content-Type": "application/json",
        "CF-Connecting-IP": "198.51.100.1",
      },
      body: JSON.stringify({ id: "item-1", reason: "sold_out" }),
    }),
    blockedEnv,
    noopCtx
  );
  assert.equal(rlRes.status, 429);

  // Oversized streamed body without Content-Length returns 413
  const okEnv = {
    CATALOG_KV: kv,
    REPORT_LIMITER: { limit: async () => ({ success: true }) },
  };
  const bigStream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("x".repeat(5000)));
      controller.close();
    },
  });
  const bigRes = await worker.fetch(
    new Request("https://diskprices.app/api/report", {
      method: "POST",
      duplex: "half",
      headers: {
        Origin: "https://diskprices.app",
        "Content-Type": "application/json",
        "CF-Connecting-IP": "198.51.100.2",
      },
      body: bigStream,
    }),
    okEnv,
    noopCtx
  );
  assert.equal(bigRes.status, 413);

  // Seed 505 keys in reports:counts and verify write trims to 500 newest
  const seeded = {};
  for (let i = 0; i < 505; i++) {
    seeded[`old-${i}`] = {
      count: 1,
      reasons: { sold_out: 1 },
      lastAt: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString(),
    };
  }
  await kv.put("reports:counts", JSON.stringify(seeded));

  const validRes = await worker.fetch(
    new Request("https://diskprices.app/api/report", {
      method: "POST",
      headers: {
        Origin: "https://diskprices.app",
        "Content-Type": "application/json",
        "CF-Connecting-IP": "198.51.100.3",
      },
      body: JSON.stringify({ id: "fresh-item", reason: "sold_out", category: "storage" }),
    }),
    okEnv,
    noopCtx
  );
  assert.equal(validRes.status, 200);
  const storedCounts = await kv.get("reports:counts", "json");
  assert.equal(Object.keys(storedCounts).length, 500);
  assert.ok(storedCounts["fresh-item"]);
});

test("GET /feeds/filter.xml rejects oversized query strings with 400 and security headers", async () => {
  const env = { CATALOG_KV: makeKv() };
  const hugeQuery = "a=" + "x".repeat(600);
  const res = await worker.fetch(
    new Request(`https://diskprices.app/feeds/filter.xml?${hugeQuery}`),
    env,
    noopCtx
  );
  assert.equal(res.status, 400);
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
});
