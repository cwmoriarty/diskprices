import { bindings, defineConfig, triggers } from "cf/config";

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
    env: {
      CATALOG_KV: bindings.kv({ id: "0c513c1802164358ab10684302c82f02" }),
    },
    triggers: [
      // Runs every 2 hours, rotating across batches 0, 1, 2, and 3 so every retailer refreshes every 8 hours
      triggers.scheduled({ schedule: "0 */2 * * *" }),
    ],
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
  },
});
