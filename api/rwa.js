const CMC_BASE_URL = 'https://pro-api.coinmarketcap.com';
const LIVE_TYPES = ['commodity', 'stock'];

function toPositiveNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function extractTokens(rawAsset) {
  const list = Array.isArray(rawAsset?.tokens)
    ? rawAsset.tokens
    : Array.isArray(rawAsset?.rwa_tokens)
      ? rawAsset.rwa_tokens
      : [];

  return list
    .map((t) => {
      const price = toPositiveNumber(
        t?.price ??
          t?.usd_price ??
          t?.quote?.USD?.price ??
          t?.quotes?.USD?.price
      );
      if (!price) return null;
      return {
        symbol: t?.symbol || t?.ticker || '',
        name: t?.name || t?.symbol || 'Token',
        issuerName: t?.issuer_name || t?.issuerName || t?.issuer || '',
        price,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.price - b.price);
}

function normalizeAsset(rawAsset, fallbackType) {
  if (!rawAsset || typeof rawAsset !== 'object') return null;

  const rwaId = rawAsset.rwa_id ?? rawAsset.id ?? rawAsset.rwaId;
  if (rwaId === undefined || rwaId === null) return null;

  const tokens = extractTokens(rawAsset);
  const directPrice = toPositiveNumber(
    rawAsset.tokenized_price ??
      rawAsset.tokenizedPrice ??
      rawAsset.price ??
      rawAsset.quote?.USD?.price ??
      rawAsset.quotes?.USD?.price
  );
  const tokenizedPrice = directPrice ?? tokens[0]?.price ?? null;
  if (!tokenizedPrice) return null;

  const tradfiPrice = toPositiveNumber(
    rawAsset.tradfi_price ??
      rawAsset.tradfiPrice ??
      rawAsset.underlying_price ??
      rawAsset.reference_price
  );

  const cheapestToken = tokens[0] ?? null;
  const mostExpensiveToken =
    tokens.length > 1 ? tokens[tokens.length - 1] : null;

  return {
    rwaId: String(rwaId),
    name: rawAsset.name || rawAsset.symbol || `Asset ${rwaId}`,
    symbol: rawAsset.symbol || '',
    assetType: rawAsset.asset_type || rawAsset.assetType || fallbackType,
    tokenizedPrice,
    tradfiPrice,
    tokens,
    cheapestToken,
    mostExpensiveToken,
    lastUpdated:
      rawAsset.last_updated ||
      rawAsset.lastUpdated ||
      rawAsset.quote?.USD?.last_updated ||
      null,
  };
}

async function fetchJson(url, apiKey) {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'X-CMC_PRO_API_KEY': apiKey,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const msg = data?.status?.error_message || `CMC request failed (${response.status})`;
    throw new Error(msg);
  }
  return data;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=30');

  const apiKey = process.env.CMC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'Missing CMC_API_KEY environment variable.',
    });
  }

  const requestedType = String(req.query?.type || 'all').toLowerCase();
  const typesToFetch = LIVE_TYPES.includes(requestedType)
    ? [requestedType]
    : LIVE_TYPES;

  try {
    const collected = [];
    const seenIds = new Set();

    for (const type of typesToFetch) {
      const listUrl = `${CMC_BASE_URL}/v5/real-world-assets/assets/list?asset_type=${encodeURIComponent(type)}&limit=12`;
      const listData = await fetchJson(listUrl, apiKey);
      const rawList = Array.isArray(listData?.data?.rwa_assets)
        ? listData.data.rwa_assets
        : Array.isArray(listData?.data)
          ? listData.data
          : [];

      for (const entry of rawList) {
        const id = entry?.rwa_id ?? entry?.id;
        if (id !== undefined && id !== null && !seenIds.has(String(id))) {
          seenIds.add(String(id));
          collected.push({ id: String(id), type });
        }
        if (collected.length >= 12) break;
      }
      if (collected.length >= 12) break;
    }

    if (collected.length === 0) {
      return res.status(200).json({ items: [] });
    }

    const idsParam = collected.map((c) => c.id).join(',');
    const quotesUrl = `${CMC_BASE_URL}/v5/real-world-assets/quotes/latest?rwa_id=${encodeURIComponent(idsParam)}`;
    const quotesData = await fetchJson(quotesUrl, apiKey);

    const rawQuotesArray = Array.isArray(quotesData?.data?.rwa_assets)
      ? quotesData.data.rwa_assets
      : [];

    const quotesMap = new Map();
    for (const q of rawQuotesArray) {
      const qId = q?.rwa_id ?? q?.id;
      if (qId !== undefined && qId !== null) {
        quotesMap.set(String(qId), q);
      }
    }
    if (quotesData?.data && typeof quotesData.data === 'object' && !Array.isArray(quotesData.data) && !Array.isArray(quotesData.data.rwa_assets)) {
      for (const [k, v] of Object.entries(quotesData.data)) {
        if (v && typeof v === 'object') quotesMap.set(String(k), v);
      }
    }

    const items = [];
    for (const meta of collected) {
      const quoteObj = quotesMap.get(meta.id);
      const normalized = normalizeAsset(quoteObj, meta.type);
      if (normalized) {
        items.push(normalized);
      }
    }

    return res.status(200).json({ items });
  } catch (err) {
    return res.status(502).json({
      error: err?.message || 'Failed to fetch live CoinMarketCap RWA data.',
    });
  }
}
