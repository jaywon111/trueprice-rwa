# TruePrice RWA

## Overview: who it's for

TruePrice helps everyday buyers compare prices for tokenized real-world assets (RWAs), such as digital versions of gold or company shares. Instead of scanning a market table, enter the dollars you plan to spend and see the reported price per unit, how many units that budget could buy, and what other quotes are available for comparison.

It's a research tool for deciding what to look at next, not a place to trade. Every displayed price comes from CoinMarketCap. TruePrice does not ship sample assets or substitute prices when quotes are missing.

## The problem

Several issuers can offer tokens that track the same underlying asset, each with its own ticker and wrapper: the product structure that defines what the token represents and what its holder can do with it. A market table may give each token a separate row without making those relationships clear. It leaves three practical questions to the buyer: **What does one unit cost? How far does my budget go? Are two tickers tracking the same asset priced differently?**

## How TruePrice works

1. **Set a budget.** Start with **$100**, tap **$50**, **$100**, **$500**, or **$1,000**, or enter a custom USD amount. The four presets form a 2×2 grid on narrow screens. Buying power updates as you type: the card divides your budget by the reported aggregate USD price, and each token row uses that token's own USD price. Editing the budget does not make another API call.
2. **Narrow the view.** **All Live Assets** covers the usable quotes in the current snapshot. TruePrice checks **Gold & Metals**, **Company Stocks**, **Currencies**, and **Real Estate**, and only shows a category filter when it has at least one usable price. Switching filters does not refetch. If a selected category loses its quotes on refresh, the app switches back to **All Live Assets**.
3. **Compare issuers.** Cards show CoinMarketCap's asset logo, description, official site, and listing exchange when available. **Issuer & Token Comparison** lists every version in the quote with a positive USD price, ordered from lowest to highest. Each row shows the ticker, issuer when known, unit price, and the estimated units your budget buys. The lowest distinct unit price is highlighted. When CoinMarketCap also supplies a usable underlying market quote in USD, the card compares it with the reported average token price and flags differences greater than 1%.
4. **Verify the source if you want.** Open **Judge's Proof** at the bottom of the page. It's collapsed by default. It shows the snapshot time in UTC, each GET URL with its completion time and record count or failure state, summary counts, and short, sanitized excerpts of the upstream JSON. Request headers and the API key never go to the browser.

TruePrice fetches a snapshot on page load and when you select **Refresh prices**. A refresh can reuse a recently cached snapshot. If a refresh fails after a successful load, the app keeps that last successful snapshot and tells you it couldn't refresh.

## Price and unit transparency

- **A token unit isn't always the same amount of the underlying asset.** Two gold products, for example, can each quote a price for one token while each token represents a different weight of gold. Check the denomination before treating a lower sticker price as a better deal.
- **Matching the same asset doesn't mean matching terms.** Issuers and wrappers can differ in backing, custody, redemption rights, minimums, and liquidity. A price comparison doesn't verify those terms or tell you whether a product is safe to buy.
- **Buying power is a pre-fee estimate, not an executable order.** The card's headline estimate uses CoinMarketCap's reported aggregate quote when present. Each issuer estimate uses its own token quote. Fees, bid–ask spreads, slippage, and minimum order sizes can change how many units you receive. A fetch time records when TruePrice retrieved the data, not when a price last traded.
- **Directory matching identifies an issuer, not a guarantee.** A match means CoinMarketCap linked the quote to a tracked issuer ID. It does not certify the token's reserves, backing, or redemption terms.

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

The browser requests `GET /api/rwa?type=all`. This checks `commodity`, `stock`, `currency`, and `real_estate`. Direct API calls can request any of those types, `government_security`, or `etf` individually; omitting `type` defaults to `commodity`.

All four upstream endpoints are under `https://pro-api.coinmarketcap.com/v5/real-world-assets`:

| Endpoint | Role |
| --- | --- |
| [`GET /assets/list`](https://coinmarketcap.com/api/documentation/pro-api-reference/real-world-assets/rwa-list.md) | Fetches up to 12 ranked listings per requested `asset_type` in parallel. TruePrice selects up to six eligible `rwa_id` values per type and deduplicates them. |
| [`GET /quotes/latest`](https://coinmarketcap.com/api/documentation/pro-api-reference/real-world-assets/quotes-latest-5.md) | Batches those IDs into one call for aggregate USD quotes and the individual USD prices in `tokens[]`. Exchange listings are not used as underlying market prices. |
| [`GET /info`](https://coinmarketcap.com/api/documentation/pro-api-reference/real-world-assets/metadata-3.md) | Runs in parallel with the quotes request for the same IDs. Metadata joins by `rwa_id` and supplies `about.logo`, `about.description`, `about.website`, and nominal fields such as primary exchange, industry, founding date, employee count, and CIK when supplied. |
| [`GET /issuers/list`](https://coinmarketcap.com/api/documentation/pro-api-reference/real-world-assets/issuers-list.md) | Looks up the known `issuer_id` values from priced tokens in one batched request. Each match attaches the issuer ID, directory name, and `num_tokens` count. An unmatched token keeps its quote's issuer name, if supplied; tokens without a known ID do not trigger an unfiltered call. |

The server skips the quotes and info calls when no IDs qualify. It returns `items` only for assets with a usable aggregate or individual USD price. A token-only quote shows per-token buying power without substituting an aggregate price. Failed metadata or issuer lookups don't hide good quotes, and if some listing calls fail, the remaining categories can still load.

The response also includes `fetchedAt`, `counts`, `unavailableTypes`, per-request `requests` records (URL, UTC completion time, record count, and success flag), `rawSampleRequest` (URLs), and `rawSampleResponse` (allowlisted excerpts from successful responses). External logo and site URLs must use HTTPS; credentials, query strings, and fragments aren't published. Complete successes send `Cache-Control: s-maxage=60, stale-while-revalidate=30`; partial results and errors use `no-store`.

## Setup and deployment

### Run locally

Use **Node.js 22.x (22.12 or newer)**, npm, and a CoinMarketCap Pro API key with access to the four RWA endpoints above. From the project root:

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

   A successful response contains `items` and the proof fields. A missing key returns HTTP 500 with a `CMC_API_KEY` setup message. If CoinMarketCap rejects a quote request, check the returned status and message. If quotes load but enrichment is missing, check the per-request status in **Judge's Proof** and confirm your API plan covers the metadata and issuer endpoints.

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
