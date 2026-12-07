# TruePrice RWA

A Vite, React, and Tailwind CSS app backed by the live CoinMarketCap Pro API. Market records and prices come from CoinMarketCap; the app does not ship a dataset.

## Run locally

1. Use Node.js 22.12 or newer in the Node 22 release line.
2. In the project root, add `CMC_API_KEY` to `.env` with your real CoinMarketCap Pro API key. Use a key with access to both RWA endpoints. Keep the variable server-side; don't prefix it with `VITE_`.
3. Install dependencies and start either local server:

   ```sh
   npm install
   npx vercel dev --local
   ```

   For a linked Vercel project use `npx vercel dev` instead. To run without the Vercel CLI, use `npm run dev`; the Vite development server mounts the same `api/rwa.js` handler. Open the URL the server prints. `npm run build` builds the frontend into `dist/`; a static-only preview of that directory does not run the API.

4. With Vercel dev running on its default port, check the live route from a second terminal:

   ```sh
   curl -i 'http://localhost:3000/api/rwa?type=commodity'
   ```

   For Vite dev, use the port it prints instead. A successful response includes the asset list and quote traces; if CoinMarketCap rejects the request, the route returns its HTTP status and error message.

## Deploy to Vercel

Import the repository with the Vite preset. Add `CMC_API_KEY` under **Settings → Environment Variables** for each environment you deploy to, then deploy or redeploy. The root `api/` directory makes the function available at `/api/rwa`; no SPA rewrite is needed.

## API

`GET /api/rwa` defaults to `commodity`. Set `type` to `commodity`, `stock`, `government_security`, or `etf`.

The function fetches the first page from CoinMarketCap's [RWA List](https://coinmarketcap.com/api/documentation/pro-api-reference/real-world-assets#rwa-list) with `limit=12`. It requests [Quotes Latest](https://coinmarketcap.com/api/documentation/pro-api-reference/real-world-assets#quotes-latest-5) in one batch for up to the first six distinct, valid `rwa_id` values. Success responses use `Cache-Control: s-maxage=60, stale-while-revalidate=30`. Non-OK upstream responses retain their HTTP status and CoinMarketCap error message; errors are not cached.

- `items` preserves the list order. `tokenizedPrice` is the aggregate USD price from the latest quotes. CoinMarketCap's documented `tradfi_markets` entries are listings, not underlying quotes, so they are never used as prices. `tradfiPrice` and `tradfiCurrency` are `null` unless the latest-quotes response explicitly supplies the underlying price and its currency, respectively.
- `rawSampleRequest.list` and `.quotes` show the URL and headers used, with the key redacted. The same entries in `rawSampleResponse` contain `json` excerpts and a `truncated` flag. An empty list skips the quote call, so its request and response samples are `null`.

Treat this as an API viewer; the timestamp and completeness of each quote depend on what CoinMarketCap returns.
