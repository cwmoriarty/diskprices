import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  accountId: "85337500289cf3c629f77a2779bf7cbe",
  worker: {
    name: "diskprices-app",
    entrypoint: "./worker.js",
    compatibilityDate: "2026-12-14",
    domains: [
      "diskprices.app",
      "www.diskprices.app",
      "ramprices.app",
      "www.ramprices.app",
      "cpuprices.app",
      "www.cpuprices.app",
    ],
    workersDev: false,
    assets: {
      runWorkerFirst: true,
      htmlHandling: "none",
      notFoundHandling: "none",
    },
    env: {
      CATALOG_KV: bindings.kv({ id: "0c513c1802164358ab10684302c82f02" }),
      ASSETS: bindings.assets(),
      REPORT_LIMITER: bindings.rateLimit({
        namespace: "1001",
        simple: {
          limit: 10,
          period: 60,
        },
      }),
    },
    observability: {
      enabled: true,
      redactQueryString: true,
      traces: {
        enabled: true,
      },
    },
  },
});
