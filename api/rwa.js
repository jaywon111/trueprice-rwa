const CMC_BASE_URL = 'https://pro-api.coinmarketcap.com/v5/real-world-assets';
const ASSET_TYPES = ['commodity', 'stock', 'government_security', 'etf'];
const QUOTES_PER_TYPE = 6;
const CACHE_CONTROL = 's-maxage=60, stale-while-revalidate=30';

class UpstreamError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function redact(value, apiKey) {
  return value.replaceAll(apiKey, '[redacted]');
}

function safeText(value, apiKey) {
  return typeof value === 'string' && value.trim()
    ? redact(value.trim(), apiKey).slice(0, 160)
    : null;
}

function positivePrice(...values) {
  for (const value of values) {
    if (typeof value !== 'number' && typeof value !== 'string') continue;
    const number = Number(value);
    if (Number.isFinite(number) && number > 0) return number;
  }
  return null;
}

function rwaId(value) {
  const id = typeof value === 'number' || typeof value === 'string' ? String(value).trim() : '';
  return /^[1-9]\d*$/.test(id) ? id : null;
}

function rowId(row) {
  return rwaId(row?.rwa_id ?? row?.rwaId ?? row?.id);
}

function getRows(payload) {
  const data = payload?.data;
  const rows = data?.rwa_assets ?? data;
  if (Array.isArray(rows) && (!rows.length || rows.some(rowId))) return rows;
  if (rows && typeof rows === 'object' && !Array.isArray(rows)) {
    const entries = Object.entries(rows);
    if (entries.length && entries.every(([id]) => rwaId(id))) {
      const keyedRows = entries.flatMap(([id, entry]) =>
        (Array.isArray(entry) ? entry : [entry])
          .filter((row) => row && typeof row === 'object')
          .map((row) => ({ ...row, rwa_id: rowId(row) ?? id }))
      );
      if (keyedRows.length) return keyedRows;
    }
  }
  throw new UpstreamError(502, 'CoinMarketCap returned an unexpected RWA response.');
}

function timestamp(value) {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function usdQuote(row) {
  if (Array.isArray(row?.quotes)) return row.quotes.find((quote) => quote?.symbol === 'USD');
  return row?.quote?.USD ?? row?.quotes?.USD;
}

function extractTokens(asset, apiKey) {
  const tokens = asset.tokens ?? asset.rwa_tokens;
  if (!Array.isArray(tokens)) return [];

  return tokens.flatMap((token) => {
    const price = positivePrice(usdQuote(token)?.price, token?.usd_price, token?.price);
    return price === null ? [] : [{
      symbol: safeText(token?.symbol ?? token?.ticker, apiKey),
      name: safeText(token?.name, apiKey),
      issuerName: safeText(token?.issuer_name ?? token?.issuerName ?? token?.issuer?.name ?? token?.issuer, apiKey),
      price,
    }];
  }).sort((a, b) => a.price - b.price);
}

function aggregateUsdPrice(asset, usd = usdQuote(asset)) {
  return positivePrice(usd?.average_tokenized_price, asset?.average_tokenized_price);
}

function normalizeAsset(asset, listing, apiKey) {
  const usd = usdQuote(asset);
  const tokenizedPrice = aggregateUsdPrice(asset, usd);
  const assetType = String(asset.asset_type ?? asset.assetType ?? listing.row.asset_type ?? listing.type)
    .trim().toLowerCase();
  const symbol = safeText(asset.symbol, apiKey) ?? safeText(listing.row.symbol, apiKey);
  const name = safeText(asset.name, apiKey) ?? safeText(listing.row.name, apiKey) ?? symbol;
  if (!tokenizedPrice || !name || !ASSET_TYPES.includes(assetType)) return null;

  const tokens = extractTokens(asset, apiKey);
  return {
    rwaId: listing.id,
    name,
    symbol,
    assetType,
    tokenizedPrice,
    // tradfi_markets lists venues, not an underlying USD benchmark.
    tradfiPrice: positivePrice(
      usd?.tradfi_price, usd?.underlying_price, asset.tradfi_price_usd, asset.underlying_price_usd,
      asset.tradfi_quote?.USD?.price, asset.underlying_quote?.USD?.price,
      asset.tradfi_currency === 'USD' ? asset.tradfi_price ?? asset.tradfiPrice : null,
      asset.underlying_currency === 'USD' ? asset.underlying_price : null
    ),
    lastUpdated: timestamp(usd?.last_updated) ?? timestamp(asset.last_updated ?? asset.lastUpdated),
    tokens,
    cheapestToken: tokens[0] ?? null,
    mostExpensiveToken: tokens.length > 1 ? tokens[tokens.length - 1] : null,
  };
}

function excerptFields(row, fields, apiKey) {
  return Object.fromEntries(fields.flatMap((field) => {
    const value = row?.[field];
    if (typeof value === 'string') return [[field, redact(value, apiKey).slice(0, 160)]];
    if (value === null || typeof value === 'number' || typeof value === 'boolean') return [[field, value]];
    return [];
  }));
}

function samplePayload(payload, rows, apiKey, includeTokens = false) {
  return {
    status: excerptFields(payload.status, ['timestamp', 'error_code', 'credit_count'], apiKey),
    data: {
      rwa_assets: rows.slice(0, 2).map((asset) => {
        const sample = excerptFields(asset, [
          'rwa_id', 'name', 'symbol', 'asset_type', 'has_tokens', 'average_tokenized_price',
          'tradfi_price', 'tradfiPrice', 'tradfi_price_usd', 'tradfi_currency',
          'underlying_price', 'underlying_price_usd', 'underlying_currency', 'last_updated',
        ], apiKey);
        const usd = usdQuote(asset);
        if (usd) {
          const excerpt = excerptFields(usd, [
            'symbol', 'average_tokenized_price', 'tradfi_price', 'underlying_price', 'last_updated',
          ], apiKey);
          if (Array.isArray(asset.quotes)) sample.quotes = [excerpt];
          else if (asset.quote?.USD) sample.quote = { USD: excerpt };
          else sample.quotes = { USD: excerpt };
        }
        for (const field of ['tradfi_quote', 'underlying_quote']) {
          if (asset?.[field]?.USD) sample[field] = { USD: excerptFields(asset[field].USD, ['price'], apiKey) };
        }
        if (includeTokens && Array.isArray(asset?.tokens)) {
          sample.tokens = asset.tokens.slice(0, 3).map((token) =>
            excerptFields(token, ['symbol', 'name', 'issuer_name', 'price'], apiKey)
          );
        }
        return sample;
      }),
    },
  };
}

async function fetchJson(url, apiKey) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'X-CMC_PRO_API_KEY': apiKey },
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  });
  const payload = await response.json().catch(() => null);
  const apiMessage = payload?.status?.error_message;
  const apiCode = Number(payload?.status?.error_code);
  if (!response.ok || apiCode > 0) {
    const status = !response.ok ? response.status : apiCode >= 400 && apiCode <= 599 ? apiCode : 502;
    throw new UpstreamError(status, typeof apiMessage === 'string' && apiMessage
      ? redact(apiMessage, apiKey)
      : `CoinMarketCap request failed (${status}).`);
  }
  return payload;
}

function sendJson(res, status, payload) {
  // Vercel adds status/json helpers; Vite's local middleware provides a Node response.
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(status).json(payload);
  }
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function errorResponse(res, error) {
  const timedOut = error?.name === 'TimeoutError';
  return sendJson(res, error instanceof UpstreamError ? error.status : timedOut ? 504 : 502, {
    error: error instanceof UpstreamError ? error.message : timedOut
      ? 'CoinMarketCap took too long to respond.'
      : 'CoinMarketCap could not be reached.',
  });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const apiKey = process.env.CMC_API_KEY?.trim();
  if (!apiKey) {
    return sendJson(res, 500, {
      error: 'Missing CMC_API_KEY environment variable. Add it to .env locally or Vercel Environment Variables.',
    });
  }

  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Use GET to request live prices.' });
  }

  const type = req.query?.type ?? new URL(req.url ?? '/', 'http://localhost').searchParams.get('type');
  const requestedType = String(type ?? 'commodity').trim().toLowerCase();
  if (requestedType !== 'all' && !ASSET_TYPES.includes(requestedType)) {
    return sendJson(res, 400, { error: 'Choose all, commodity, stock, government_security, or etf.' });
  }

  const types = requestedType === 'all' ? ASSET_TYPES : [requestedType];
  const rawSampleRequest = types.map((type) => `${CMC_BASE_URL}/assets/list?asset_type=${type}&limit=12`);
  const lists = await Promise.allSettled(rawSampleRequest.map(async (url, index) => {
    const payload = await fetchJson(url, apiKey);
    return { type: types[index], payload, rows: getRows(payload) };
  }));
  const successfulLists = lists.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
  if (!successfulLists.length) return errorResponse(res, lists[0].reason);

  const unavailableTypes = types.filter((_, index) => lists[index].status === 'rejected');
  const byType = successfulLists.map(({ type, rows }) => {
    const listings = new Map();
    for (const row of rows) {
      if (row?.has_tokens === false && !aggregateUsdPrice(row)) continue;
      const id = rowId(row);
      if (id && !listings.has(id)) listings.set(id, { id, type, row });
      if (listings.size === QUOTES_PER_TYPE) break;
    }
    return [...listings.values()];
  });
  const selections = new Map();
  // Mix categories in the All view without changing CoinMarketCap's rank within each category.
  for (let index = 0; index < QUOTES_PER_TYPE; index++) {
    for (const group of byType) {
      const listing = group[index];
      if (listing && !selections.has(listing.id)) selections.set(listing.id, listing);
    }
  }

  try {
    const rawSampleResponse = {
      lists: successfulLists.map(({ type, payload, rows }) => ({
        asset_type: type,
        ...samplePayload(payload, rows, apiKey),
      })),
    };
    let quoted = 0;
    let items = [];
    if (selections.size) {
      const quotesUrl = `${CMC_BASE_URL}/quotes/latest?rwa_id=${[...selections.keys()].join(',')}`;
      rawSampleRequest.push(quotesUrl);
      const payload = await fetchJson(quotesUrl, apiKey);
      const rows = getRows(payload);
      const quotes = new Map();
      for (const row of rows) {
        const id = rowId(row);
        if (selections.has(id)) quotes.set(id, row);
      }
      quoted = quotes.size;
      items = [...selections.values()].flatMap((listing) => {
        const quote = quotes.get(listing.id);
        const item = quote && normalizeAsset(quote, listing, apiKey);
        return item && (requestedType === 'all' || item.assetType === requestedType) ? [item] : [];
      });
      const proofRows = items.length ? items.map(({ rwaId: id }) => quotes.get(id)) : rows;
      rawSampleResponse.quotes = samplePayload(payload, proofRows, apiKey, true);
    }

    if (!unavailableTypes.length) res.setHeader('Cache-Control', CACHE_CONTROL);
    return sendJson(res, 200, {
      items,
      fetchedAt: new Date().toISOString(),
      counts: { requested: selections.size, quoted, priced: items.length },
      unavailableTypes,
      rawSampleRequest,
      rawSampleResponse,
    });
  } catch (error) {
    return errorResponse(res, error);
  }
}
