import { createShopifyAdapter, SHOPIFY_RETAILERS } from './shopify.mjs';
import { createTechMikeAdapter } from './techmikeny.mjs';
import { createBigCommerceAdapter, BIGCOMMERCE_RETAILERS } from './bigcommerce.mjs';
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
    createTechMikeAdapter(),
    ...BIGCOMMERCE_RETAILERS.map((cfg) => createBigCommerceAdapter(cfg)),
    ...SHOPIFY_RETAILERS.map((cfg) => createShopifyAdapter(cfg)),
  ];
}
