# diskprices.app

Independent price-per-TB and price-per-GB comparison table for **storage drives** and **RAM** across multiple retailers.

## Features

- **Drives & Storage (`$/TB` and `$/GB`)**: Internal 3.5"/2.5"/SAS HDDs, M.2 NVMe & SATA SSDs, 2.5" SATA/SAS SSDs, U.2/U.3 enterprise SSDs, external HDDs/SSDs, microSD/SD/CFexpress/CFast, and USB flash, with Brand, Interface (`SATA`/`SAS`/`PCIe 4.0`/`PCIe 5.0`/`USB-C`), and **CMR-only** filtering.
- **RAM / Memory (`$/GB`)**: DDR5, DDR4, and DDR3 desktop UDIMM, laptop SO-DIMM, ECC UDIMM, and server RDIMM/LRDIMM kits with kit configuration (`2×32 GB`), MT/s speed, CAS latency, and Brand filtering.
- **Buyer workflow tools**: Price-drop badges (`↓ -$XX` vs previous sync), side-by-side comparison modal (pin up to 4 items), URL-synced shareable filter links, CSV export, and pre-filtered cross-check links to eBay, Amazon, Best Buy, and Newegg.
- **11 live zero-key retailers**: Syncs public in-stock catalogs from ServerPartDeals, Silicon Power, Timetec, SaveMyServer, Water Panther, Oyen Digital, v-color, NEMIX RAM, A-Tech Memory, Cloud Ninjas, and Sabrent (all respecting `robots.txt`).
- **Official marketplace adapters**: Ready-to-enable adapters for **eBay Buy Browse API**, **Amazon Creators API**, and **Best Buy Products API**.
- **Autonomous edge refresh**: Cloudflare Worker (`cloudflare/`) runs an alternating 2-hour cron trigger (`0 */2 * * *`) that refreshes every retailer every 4 hours into Workers KV (`CATALOG_KV`), serving `/api/listings/*` and `/api/sources` directly from the edge while fronting static UI assets on Firebase Hosting (`diskprices-app`).

## Local Development

Requires Node.js 22.13+ (built-in `node:sqlite`, zero runtime dependencies for the local app).

```bash
npm run sync   # Pull live listings into SQLite and export public/data/*.json
npm start      # Start local server at http://127.0.0.1:3456
npm test       # Run parser, price-drop, and HTTP server tests
```

## Enabling eBay, Amazon, and Best Buy APIs

### Local development (`.env`)

Copy `.env.example` to `.env` and add credentials for any marketplace you want included:

```bash
cp .env.example .env
```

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

## Legal & Data Hygiene

- Extracts factual pricing and hardware specification fields only; links directly to each retailer's product page without copying descriptions, reviews, or product images.
- Independent comparison utility not affiliated with or endorsed by any listed retailer or hardware manufacturer.
- No ad trackers or third-party tracking cookies.
