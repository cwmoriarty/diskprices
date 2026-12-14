# diskprices.app

Price-per-TB comparison table for disks, RAM, CPU, GPU, etc.



### Production (`diskprices.app` Cloudflare Cron Worker)

Attach API secrets directly to the `diskprices-app` Worker so the scheduled cron pulls live marketplace listings into `CATALOG_KV` automatically:

```bash
npx wrangler secret put EBAY_CLIENT_ID --name diskprices-app
npx wrangler secret put EBAY_CLIENT_SECRET --name diskprices-app
npx wrangler secret put EBAY_CAMPAIGN_ID --name diskprices-app          # Optional EPN ID

npx wrangler secret put AMAZON_CREATORS_CREDENTIAL_ID --name diskprices-app
npx wrangler secret put AMAZON_CREATORS_CREDENTIAL_SECRET --name diskprices-app
npx wrangler secret put AMAZON_PARTNER_TAG --name diskprices-app

npx wrangler secret put BESTBUY_API_KEY --name diskprices-app
```

## Deploying Updates

```bash
npm run sync                                             # Refresh local DB + Firebase fallback JSON
npx -y firebase-tools@latest deploy --only hosting       # Stamps .libleft commit SHA & deploys UI
cd cloudflare && npm run deploy                          # Deploys edge Worker, KV binding & cron trigger
```

## Legal

- Extracts  pricing and hardware specification fields only; links directly to each retailer's product page.
- Independent comparison utility not affiliated with or endorsed by any listed retailer or hardware manufacturer.
- No ad trackers or third-party tracking cookies.
