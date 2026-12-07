# TruePrice RWA

## Overview: who it's for

TruePrice helps everyday buyers compare prices for tokenized real-world assets (RWAs), such as digital versions of gold or company shares. Instead of scanning a market table, enter the dollars you plan to spend and see the reported price per unit, how many units that budget could buy, and what other quotes are available for comparison.

It's a research tool for deciding what to look at next, not a place to trade. Every displayed price comes from CoinMarketCap. TruePrice does not ship sample assets or substitute prices when quotes are missing.

## The problem

Several issuers can offer tokens that track the same underlying asset, each with its own ticker and wrapper: the product structure that defines what the token represents and what its holder can do with it. A market table may give each token a separate row without making those relationships clear. It leaves three practical questions to the buyer: **What does one unit cost? How far does my budget go? Are two tickers tracking the same asset priced differently?**

## How TruePrice works

1. **Set a budget.** Start with **$100**, tap **$50**, **$100**, **$500**, or **$1,000**, or enter a custom USD amount. Each card updates instantly using `budget ÷ reported aggregate USD price per unit`. Editing the budget does not make another API call.
2. **Narrow the view.** Choose **All Live Assets**, **Gold & Metals**, or **Company Stocks**. The filters use the same snapshot, so switching is instant. **All Live Assets** also includes usable quotes from types without a dedicated filter. If a category is empty, TruePrice offers a shortcut back to **All Live Assets** instead of displaying blank cards.
3. **Read the price comparison.** When CoinMarketCap supplies a usable underlying market price in USD, the card puts it beside the tokenized price and flags differences greater than 1% in either direction. Otherwise, when two or more issuer tokens have usable quotes, the card compares the lowest and highest reported token unit prices by ticker when available. If neither comparison is possible, the card simply shows the latest reported aggregate price.
4. **Verify the source if you want.** Open **Judge's Proof** at the bottom of the page. It's collapsed by default and shows the CoinMarketCap request URLs, the UTC time the server fetched the snapshot, counts of requested IDs, returned quotes and priced assets, and sanitized excerpts of the upstream JSON. The drawer does not expose request headers or API keys.

TruePrice fetches a snapshot on page load and when you select **Refresh prices**. A refresh can reuse a recently cached snapshot. If a refresh fails after a successful load, the app keeps that last successful snapshot and tells you it couldn't refresh.

## Price and unit transparency

- **A token unit isn't always the same amount of the underlying asset.** Two gold products, for example, can each quote a price for one token while each token represents a different weight of gold. Check the denomination before treating a lower sticker price as a better deal.
- **Matching the same asset doesn't mean matching terms.** Issuers and wrappers can differ in backing, custody, redemption rights, minimums, and liquidity. A price comparison doesn't verify those terms or tell you whether a product is safe to buy.
- **Buying power is a pre-fee estimate, not an executable order.** It uses CoinMarketCap's reported aggregate quote, not a guaranteed fill for any particular issuer token. Fees, bid–ask spreads, slippage, and minimum order sizes can change how many units you actually receive. The drawer's fetch time is for the snapshot, not necessarily the time each asset quote was last updated.

## Tech stack and project structure

React renders the calculator and comparison cards, Vite runs the local dev server and builds the frontend, and Tailwind CSS supports the UI styling. The browser calls the same-origin `/api/rwa` endpoint. Only the serverless function sends `CMC_API_KEY` to CoinMarketCap.

| Path | Role |
| --- | --- |
| `src/main.jsx` | Mounts the React app and imports its styles. |
| `src/App.jsx` | Budget, filters, asset cards, and the Judge's Proof drawer. |
| `src/index.css` | Tailwind CSS styles and the navy-and-amber halftone treatment. |
| `api/rwa.js` | Vercel function that fetches, validates, normalizes, and redacts CoinMarketCap data. |
| `vite.config.js` | Runs the same API handler as middleware in local Vite development. |
| `vercel.json` | Selects the Vite framework preset on Vercel. |

### Live data flow

- The app requests `GET /api/rwa?type=all`. Direct API calls can also specify `commodity`, `stock`, `government_security`, or `etf`; omitting `type` defaults to `commodity`.
- The handler calls CoinMarketCap's [RWA asset list](https://coinmarketcap.com/api/documentation/pro-api-reference/real-world-assets#rwa-list) at `/v5/real-world-assets/assets/list?asset_type=…&limit=12` for each requested type. It selects up to six eligible, distinct `rwa_id` values per type and batches the deduplicated IDs into [Latest RWA Quotes](https://coinmarketcap.com/api/documentation/pro-api-reference/real-world-assets#quotes-latest-5) at `/v5/real-world-assets/quotes/latest?rwa_id=…`. If no IDs qualify, it skips the quotes call.
- The function returns only normalized assets with usable aggregate USD prices in `items`, alongside `fetchedAt`, `counts`, `unavailableTypes`, `rawSampleRequest` (URLs), and `rawSampleResponse` (sanitized excerpts). Market listings are not treated as underlying prices. If only some list requests fail, the function can return the available categories and report the failed types separately.
- Complete successes send `Cache-Control: s-maxage=60, stale-while-revalidate=30`. Partial results and errors use `no-store`.

## Setup and deployment

### Run locally

Use **Node.js 22.x (22.12 or newer)**, npm, and a CoinMarketCap Pro API key with access to both RWA endpoints. From the project root:

1. Create `.env` and set `CMC_API_KEY` to your real CoinMarketCap key. `.env` is ignored by Git. Do not add a `VITE_` prefix: this credential must stay server-side. Restart the dev server after changing it.
2. Install dependencies and start Vite:

   ```sh
   npm ci
   npm run dev
   ```

3. Open the URL Vite prints. To check the live API from a second terminal, use Vite's printed port in place of `5173` if it differs:

   ```sh
   curl -i 'http://localhost:5173/api/rwa?type=all'
   ```

   A successful response contains `items` and the proof fields. A missing key returns HTTP 500 with a `CMC_API_KEY` setup message. If CoinMarketCap rejects the request, check the returned status and message and confirm your key has access to both RWA endpoints.

To develop against the Vercel runtime instead, run `npx vercel dev` from the root and follow the CLI prompts to link the project.

### Build and deploy

Build the frontend locally with:

```sh
npm run build
```

The output goes to `dist/`. `npm run preview` serves that static build but does not run `/api/rwa`; use `npm run dev` or `npx vercel dev` to check the live app locally.

1. Import the repository into Vercel and keep the **Vite** preset, the default `npm run build` build command, and `dist` output directory. Use the project root as the Vercel root directory.
2. In **Settings → Environment Variables**, set `CMC_API_KEY` for **Production** and for **Preview** if preview deployments should show live prices. Do not commit the key or add it to frontend source.
3. Deploy (or redeploy after changing the environment variable). Vercel serves `api/rwa.js` at `/api/rwa` alongside the Vite frontend. On the deployed app, check that live cards load and expand **Judge's Proof** to confirm the request URLs and fetch timestamp.
