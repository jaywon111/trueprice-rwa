const CMC = 'https://pro-api.coinmarketcap.com/v5/real-world-assets';
const KEY_HEADER = 'X-CMC_PRO_API_KEY';
const ASSET_TYPES = ['commodity', 'stock', 'government_security', 'etf'];
const SAMPLE_LIMIT = 4800;

class UpstreamError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', status === 200 ? 's-maxage=60, stale-while-revalidate=30' : 'no-store');
  res.end(JSON.stringify(body));
}

function redact(text, apiKey) {
  return text.replaceAll(apiKey, '[redacted]');
}

async function getCmc(url, apiKey) {
  const signal = AbortSignal.timeout(10_000);
  let response;
  let payload;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json', [KEY_HEADER]: apiKey },
      redirect: 'manual',
      signal,
    });
    payload = await response.json();
  } catch {
    if (!response || response.ok) {
      if (signal.aborted) throw new UpstreamError(504, 'CoinMarketCap did not respond in time.');
      throw new UpstreamError(502, response ? 'CoinMarketCap returned invalid JSON.' : 'Could not reach CoinMarketCap.');
    }
  }

  if (!response.ok) {
    const message = payload?.status?.error_message ?? payload?.error ?? payload?.message;
    throw new UpstreamError(response.status, redact(
      typeof message === 'string' ? message : `CoinMarketCap returned HTTP ${response.status}.`,
      apiKey,
    ));
  }

  return payload;
}

function rwaAssets(payload, endpoint) {
  const data = payload?.data;
  const assets = Array.isArray(data) ? data : data?.rwa_assets;
  if (!Array.isArray(assets)) {
    throw new UpstreamError(502, `CoinMarketCap returned an unexpected ${endpoint} response.`);
  }
  return assets;
}

function firstSix(assets) {
  const selected = new Map();
  for (const asset of assets) {
    const id = String(asset?.rwa_id);
    if (/^\d+$/.test(id) && !selected.has(id)) selected.set(id, asset);
    if (selected.size === 6) break;
  }
  if (assets.length && !selected.size) {
    throw new UpstreamError(502, 'CoinMarketCap returned asset records without RWA IDs.');
  }
  return selected;
}

function positivePrice(value) {
  return Number.isFinite(value) && value > 0 ? value : null;
}

function normalize(quote, listedAsset) {
  const usd = Array.isArray(quote.quotes) ? quote.quotes.find((entry) => entry?.symbol === 'USD') : undefined;
  const tokens = (Array.isArray(quote.tokens) ? quote.tokens : [])
    .map((token) => ({
      symbol: token?.symbol ?? null,
      name: token?.name ?? null,
      issuerName: token?.issuer_name ?? null,
      price: positivePrice(token?.price),
    }))
    .filter((token) => token.price !== null)
    .sort((a, b) => a.price - b.price);

  // Market listings don't provide a benchmark price for the underlying asset.
  const currency = quote.tradfi_currency;
  const topLevelTradfiPrice = currency == null || String(currency).trim().toUpperCase() === 'USD'
    ? positivePrice(quote.tradfi_price) ?? positivePrice(quote.tradfi_market_price)
    : null;

  return {
    rwaId: quote.rwa_id,
    name: quote.name ?? listedAsset?.name ?? null,
    symbol: quote.symbol ?? listedAsset?.symbol ?? null,
    assetType: quote.asset_type ?? listedAsset?.asset_type ?? null,
    tokenizedPrice: positivePrice(usd?.average_tokenized_price) ?? positivePrice(quote.average_tokenized_price),
    tradfiPrice: positivePrice(usd?.tradfi_price) ?? positivePrice(usd?.tradfi_market_price) ?? topLevelTradfiPrice,
    lastUpdated: quote.last_updated ?? usd?.last_updated ?? null,
    tokens,
    cheapestToken: tokens[0] ?? null,
    mostExpensiveToken: tokens.length > 1 ? tokens[tokens.length - 1] : null,
  };
}

function requestSample(url) {
  return { url, headers: { Accept: 'application/json', [KEY_HEADER]: '[redacted]' } };
}

function responseSample(payload, apiKey) {
  const json = redact(JSON.stringify(payload, null, 2), apiKey);
  return { json: json.slice(0, SAMPLE_LIMIT), truncated: json.length > SAMPLE_LIMIT };
}

export default async function handler(req, res) {
  const apiKey = process.env.CMC_API_KEY?.trim();
  if (!apiKey) {
    return send(res, 500, {
      error: 'Missing CMC_API_KEY environment variable. Add it to .env locally or Vercel Environment Variables.',
    });
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return send(res, 405, { error: 'Use GET to request RWA quotes.' });
  }

  const types = new URL(req.url, 'http://localhost').searchParams.getAll('type');
  const type = types[0] ?? 'commodity';
  if (types.length > 1 || !ASSET_TYPES.includes(type)) {
    return send(res, 400, { error: `Invalid type. Choose one of: ${ASSET_TYPES.join(', ')}.` });
  }

  try {
    const listUrl = `${CMC}/assets/list?asset_type=${type}&limit=12`;
    const list = await getCmc(listUrl, apiKey);
    const selected = firstSix(rwaAssets(list, 'asset list'));

    const quotesUrl = selected.size ? `${CMC}/quotes/latest?rwa_id=${[...selected.keys()].join(',')}` : null;
    const quotes = quotesUrl ? await getCmc(quotesUrl, apiKey) : null;
    const latestAssets = quotesUrl ? rwaAssets(quotes, 'latest quotes') : [];

    return send(res, 200, {
      items: latestAssets.map((quote) => normalize(quote, selected.get(String(quote.rwa_id)))),
      rawSampleRequest: { list: requestSample(listUrl), quotes: quotesUrl ? requestSample(quotesUrl) : null },
      rawSampleResponse: { list: responseSample(list, apiKey), quotes: quotesUrl ? responseSample(quotes, apiKey) : null },
    });
  } catch (error) {
    if (error instanceof UpstreamError) return send(res, error.status, { error: error.message });
    return send(res, 500, { error: 'Unable to process the CoinMarketCap response.' });
  }
}
