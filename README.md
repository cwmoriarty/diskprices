# diskprices.app

Independent price-per-TB and price-per-GB comparison table for **storage drives** and **RAM** across multiple retailers.

## Features

- **Drives & Storage (`$/TB` and `$/GB`)**: Internal 3.5"/2.5"/SAS HDDs, M.2 NVMe & SATA SSDs, 2.5" SATA/SAS SSDs, U.2/U.3 enterprise SSDs, external HDDs/SSDs, microSD/SD/CFexpress/CFast, and USB flash.
- **RAM / Memory (`$/GB`)**: DDR5, DDR4, and DDR3 desktop UDIMM, laptop SO-DIMM, ECC UDIMM, and server RDIMM/LRDIMM kits with kit configuration (`2×32 GB`), MT/s speed, and CAS latency.
- **Live storefront feeds**: Syncs public in-stock catalogs from ServerPartDeals, Silicon Power, Timetec, SaveMyServer, Water Panther, Oyen Digital, v-color, NEMIX RAM, Cloud Ninjas, and Sabrent (all respecting `robots.txt`).
- **Official marketplace adapters**: Ready-to-enable adapters for **eBay Buy Browse API**, **Amazon Creators API**, and **Best Buy Products API** via `.env` or Firebase Functions secrets.
- **Static CDN + Firebase backend**: Pre-rendered JSON snapshots serve directly from Firebase Hosting CDN for instant loads, with an optional Firebase Cloud Functions v2 backend (`functions/`) for live API refreshes and scheduled 4-hour syncs.

## Local Development

Requires Node.js 22.13+ (built-in `node:sqlite`, zero runtime dependencies for the local app).

```bash
npm run sync   # Pull live listings into SQLite and export public/data/*.json
npm start      # Start local server at http://127.0.0.1:3456
npm test       # Run parser and HTTP server tests
```

## Enabling eBay, Amazon, and Best Buy APIs

Copy `.env.example` to `.env` and add credentials for any marketplace you want included in the table:

```bash
cp .env.example .env
```

- **eBay (`EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`, optional `EBAY_CAMPAIGN_ID`)**: Uses the official eBay Buy Browse API (`item_summary/search`) with OAuth 2.0 client credentials, shipping included in total price, and fixed-price / best-offer / auction filtering.
- **Amazon (`AMAZON_CREATORS_CREDENTIAL_ID`, `AMAZON_CREATORS_CREDENTIAL_SECRET`, `AMAZON_PARTNER_TAG`)**: Uses the Amazon Creators API.
- **Best Buy (`BESTBUY_API_KEY`)**: Uses the official Best Buy Products API.

## Legal & Data Hygiene

- Extracts factual pricing and hardware specification fields only; links directly to each retailer's product page without copying descriptions, reviews, or product images.
- Independent comparison utility not affiliated with or endorsed by any listed retailer or hardware manufacturer.
- No ad trackers or third-party tracking cookies.
