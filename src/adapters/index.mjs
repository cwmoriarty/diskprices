import { createShopifyAdapter, SHOPIFY_RETAILERS } from './shopify.mjs';
import { createEbayAdapter } from './ebay.mjs';
import { createAmazonAdapter } from './amazon.mjs';
import { createBestBuyAdapter } from './bestbuy.mjs';
import { createNeweggAdapter } from './rakuten.mjs';
import { createImpactAdapters } from './impact.mjs';

export function getAllAdapters(runtimeEnv = typeof process !== 'undefined' ? process.env : {}) {
  return [
    createEbayAdapter(runtimeEnv),
    createAmazonAdapter(runtimeEnv),
    createBestBuyAdapter(runtimeEnv),
    createNeweggAdapter(runtimeEnv),
    ...createImpactAdapters(runtimeEnv),
    ...SHOPIFY_RETAILERS.map((cfg) => createShopifyAdapter(cfg)),
  ];
}
