const CMC_BASE_URL = 'https://pro-api.coinmarketcap.com/v5/real-world-assets';
const LIVE_TYPES = ['commodity', 'stock', 'currency', 'real_estate'];
const ASSET_TYPES = [...LIVE_TYPES, 'government_security', 'etf'];
const QUOTES_PER_TYPE = 6;
const ENRICHMENT_TIMEOUT = 3500;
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

function safeText(value, apiKey, limit = 160) {
  return typeof value === 'string' && value.trim()
    ? redact(value.trim(), apiKey).slice(0, limit)
    : null;
}

function publicUrl(value, apiKey) {
  if (typeof value !== 'string' || value.includes(apiKey)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    // Only publish the public URL, not tracking or credential-bearing query strings.
    url.search = '';
    url.hash = '';
    return url.href.includes(apiKey) ? null : url.href;
  } catch {
    return null;
  }
}

function nonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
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
  if (Array.isArray(rows)) return rows;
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

function issuerId(value, apiKey) {
  const id = safeText(value, apiKey);
  return id && /^[a-f0-9]{24}$/i.test(id) ? id.toLowerCase() : id;
}

function getIssuerRows(payload) {
  const rows = payload?.data?.issuers ?? payload?.data;
  if (Array.isArray(rows)) return rows;
  throw new UpstreamError(502, 'CoinMarketCap returned an unexpected issuer response.');
}

function normalizeIssuers(rows, apiKey) {
  const issuers = new Map();
  for (const row of rows) {
    const id = issuerId(row?.issuer_id, apiKey);
    if (id) issuers.set(id, {
      issuerId: id,
      name: safeText(row.name, apiKey),
      numTokens: nonNegativeInteger(row.num_tokens),
    });
  }
  return issuers;
}

function extractTokens(asset, apiKey) {
  const tokens = asset.tokens ?? asset.rwa_tokens;
  if (!Array.isArray(tokens)) return [];

  return tokens.flatMap((token) => {
    // The documented top-level price on a quotes/latest token is denominated in USD.
    const price = positivePrice(usdQuote(token)?.price, token?.usd_price, token?.price);
    return price === null ? [] : [{
      cryptoId: rwaId(token.crypto_id),
      symbol: safeText(token.symbol ?? token.ticker, apiKey),
      name: safeText(token.name, apiKey),
      issuerId: issuerId(token.issuer_id ?? token.issuer?.issuer_id, apiKey),
      issuerName: safeText(token.issuer_name ?? token.issuerName ?? token.issuer?.name ?? token.issuer, apiKey),
      price,
    }];
  }).sort((a, b) => a.price - b.price);
}

function normalizeMetadata(row, apiKey) {
  if (!row) return { about: null, nominal: null };
  const about = row.about;
  const description = typeof about?.description === 'string'
    ? about.description.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ')
    : null;
  return {
    about: {
      logo: publicUrl(about?.logo, apiKey),
      description: safeText(description, apiKey, 320),
      website: publicUrl(about?.website, apiKey) ?? publicUrl(row.website, apiKey),
    },
    nominal: {
      primaryExchange: safeText(row.primary_exchange, apiKey),
      industry: safeText(row.industry, apiKey),
      founded: safeText(row.founded, apiKey),
      employees: nonNegativeInteger(row.employees),
      cik: safeText(row.cik, apiKey),
    },
  };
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
  if (!name || !ASSET_TYPES.includes(assetType)) return null;

  const tokens = extractTokens(asset, apiKey);
  if (!tokenizedPrice && !tokens.length) return null;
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
  };
}

function enrichAsset(item, metadata, issuers, apiKey) {
  const tokens = item.tokens.map((token) => {
    const issuer = issuers.get(token.issuerId) ?? null;
    return { ...token, issuerName: issuer?.name ?? token.issuerName, issuer };
  });
  return {
    ...item,
    ...normalizeMetadata(metadata, apiKey),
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

function samplePayload(payload, rows, collection, sampleRow, apiKey) {
  return {
    status: excerptFields(payload.status, ['timestamp', 'error_code', 'credit_count'], apiKey),
    data: { [collection]: rows.slice(0, 2).map((row) => sampleRow(row, apiKey)) },
  };
}

function sampleAsset(asset, apiKey) {
  const sample = excerptFields(asset, [
    'rwa_id', 'name', 'symbol', 'asset_type', 'has_tokens', 'average_tokenized_price',
    'tradfi_price', 'tradfi_price_usd', 'underlying_price', 'underlying_price_usd', 'last_updated',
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
  if (Array.isArray(asset?.tokens)) {
    sample.tokens = asset.tokens.slice(0, 3).map((token) =>
      excerptFields(token, ['crypto_id', 'symbol', 'name', 'issuer_id', 'issuer_name', 'price'], apiKey)
    );
  }
  return sample;
}

function sampleMetadata(row, apiKey) {
  const sample = excerptFields(row, [
    'rwa_id', 'name', 'symbol', 'asset_type', 'primary_exchange', 'industry', 'founded', 'employees', 'cik',
  ], apiKey);
  if (row?.about && typeof row.about === 'object') {
    sample.about = excerptFields(row.about, ['description', 'date_added'], apiKey);
    for (const field of ['logo', 'website']) {
      const url = publicUrl(row.about[field], apiKey);
      if (url || row.about[field] === null) sample.about[field] = url;
    }
  }
  return sample;
}

function sampleIssuer(row, apiKey) {
  return excerptFields(row, ['issuer_id', 'name', 'num_tokens'], apiKey);
}

async function fetchJson(url, apiKey, timeout) {
  const signal = AbortSignal.timeout(timeout);
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'X-CMC_PRO_API_KEY': apiKey },
    signal,
    redirect: 'error',
  });
  const payload = await response.json().catch(() => {
    signal.throwIfAborted();
    return null;
  });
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

async function requestRows(url, readRows, apiKey, timeout = 8000) {
  try {
    const payload = await fetchJson(url, apiKey, timeout);
    const rows = readRows(payload);
    return { payload, rows, trace: { url, ok: true, fetchedAt: new Date().toISOString(), itemCount: rows.length } };
  } catch (error) {
    return { error, trace: { url, ok: false, fetchedAt: new Date().toISOString(), itemCount: null } };
  }
}

function issuerDirectoryUrl(items) {
  // Only send the IDs we need; the directory is paginated and never joined by name.
  const ids = [...new Set(items.flatMap(({ tokens }) => tokens.map(({ issuerId }) => issuerId)))];
  const validIds = ids.filter((id) => id && /^[0-9a-f]{24}$/.test(id));
  if (!validIds.length) return null;
  return `${CMC_BASE_URL}/issuers/list?issuer_id=${validIds.join(',')}&skip_invalid=true&limit=${Math.min(validIds.length, 250)}`;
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
    return sendJson(res, 400, { error: `Choose all or one of: ${ASSET_TYPES.join(', ')}.` });
  }

  const types = requestedType === 'all' ? LIVE_TYPES : [requestedType];
  const lists = await Promise.all(types.map(async (type) => ({
    type,
    ...await requestRows(`${CMC_BASE_URL}/assets/list?asset_type=${type}&limit=12`, getRows, apiKey),
  })));
  const successfulLists = lists.filter(({ trace }) => trace.ok);
  if (!successfulLists.length) return errorResponse(res, lists[0].error);

  const unavailableTypes = lists.filter(({ trace }) => !trace.ok).map(({ type }) => type);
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
    const requests = lists.map(({ trace }) => trace);
    const rawSampleResponse = {
      lists: successfulLists.map(({ type, payload, rows }) => ({
        asset_type: type,
        ...samplePayload(payload, rows, 'rwa_assets', sampleAsset, apiKey),
      })),
    };
    const counts = { requested: selections.size, quoted: 0, priced: 0, tokens: 0, metadata: 0, issuers: 0 };
    let items = [];
    if (selections.size) {
      const ids = [...selections.keys()].join(',');
      const quotesRequest = requestRows(`${CMC_BASE_URL}/quotes/latest?rwa_id=${ids}`, getRows, apiKey);
      const infoRequest = requestRows(`${CMC_BASE_URL}/info?rwa_id=${ids}&skip_invalid=true`, getRows, apiKey, ENRICHMENT_TIMEOUT);
      const latest = await quotesRequest;
      if (!latest.trace.ok) return errorResponse(res, latest.error);

      const quotes = new Map();
      for (const row of latest.rows) {
        const id = rowId(row);
        if (selections.has(id)) quotes.set(id, row);
      }
      counts.quoted = quotes.size;
      const pricedAssets = [...selections.values()].flatMap((listing) => {
        const quote = quotes.get(listing.id);
        const item = quote && normalizeAsset(quote, listing, apiKey);
        return item && types.includes(item.assetType) ? [item] : [];
      });
      const proofRows = pricedAssets.length ? pricedAssets.map(({ rwaId: id }) => quotes.get(id)) : latest.rows;
      rawSampleResponse.quotes = samplePayload(latest.payload, proofRows, 'rwa_assets', sampleAsset, apiKey);

      const issuerUrl = issuerDirectoryUrl(pricedAssets);
      const [info, directory] = await Promise.all([
        infoRequest,
        issuerUrl ? requestRows(issuerUrl, getIssuerRows, apiKey, ENRICHMENT_TIMEOUT) : null,
      ]);
      requests.push(latest.trace, info.trace);
      if (directory) requests.push(directory.trace);

      const metadata = new Map();
      if (info.trace.ok) {
        for (const row of info.rows) {
          const id = rowId(row);
          if (selections.has(id)) metadata.set(id, row);
        }
        const matchedRows = pricedAssets.flatMap(({ rwaId: id }) => metadata.has(id) ? [metadata.get(id)] : []);
        rawSampleResponse.info = samplePayload(
          info.payload, matchedRows.length ? matchedRows : info.rows, 'rwa_assets', sampleMetadata, apiKey,
        );
      }
      const issuers = normalizeIssuers(directory?.rows ?? [], apiKey);
      if (directory?.trace.ok) {
        rawSampleResponse.issuers = samplePayload(directory.payload, directory.rows, 'issuers', sampleIssuer, apiKey);
      }

      items = pricedAssets.map((item) => enrichAsset(item, metadata.get(item.rwaId), issuers, apiKey));
      counts.priced = items.length;
      counts.tokens = items.reduce((count, item) => count + item.tokens.length, 0);
      counts.metadata = items.filter(({ about }) => about !== null).length;
      counts.issuers = issuers.size;
    }

    if (requests.every(({ ok }) => ok)) res.setHeader('Cache-Control', CACHE_CONTROL);
    return sendJson(res, 200, {
      items,
      fetchedAt: new Date().toISOString(),
      counts,
      unavailableTypes,
      requests,
      rawSampleRequest: requests.map(({ url }) => url),
      rawSampleResponse,
    });
  } catch (error) {
    return errorResponse(res, error);
  }
}
