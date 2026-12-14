import { createShopifyAdapter, SHOPIFY_RETAILERS } from './shopify.mjs';
import { createEbayAdapter } from './ebay.mjs';
import { createAmazonAdapter } from './amazon.mjs';
import { createBestBuyAdapter } from './bestbuy.mjs';

export function getAllAdapters(runtimeEnv = typeof process !== 'undefined' ? process.env : {}) {
  return [
    createEbayAdapter(runtimeEnv),
    createAmazonAdapter(runtimeEnv),
    createBestBuyAdapter(runtimeEnv),
    ...SHOPIFY_RETAILERS.map((cfg) => createShopifyAdapter(cfg)),
  ];
}
