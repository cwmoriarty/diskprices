import { defineConfig } from "cf/config";

export default defineConfig({
  accountId: "85337500289cf3c629f77a2779bf7cbe",
  worker: {
    name: "diskprices-app",
    entrypoint: "./worker.js",
    compatibilityDate: "2026-12-14",
    domains: ["diskprices.app", "www.diskprices.app"],
    workersDev: false,
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
  },
});
