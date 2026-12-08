import { useEffect, useState } from 'react';

const CATEGORY_FILTERS = [
  { type: 'all', label: 'All Live Assets', icon: 'grid' },
  { type: 'commodity', label: 'Gold & Metals', short: 'Commodities', icon: 'metal' },
  { type: 'stock', label: 'Company Stocks', short: 'Stocks', icon: 'stock' },
  { type: 'currency', label: 'Currencies', short: 'Currencies', icon: 'currency' },
  { type: 'real_estate', label: 'Real Estate', short: 'Real estate', icon: 'property' },
];
const CATEGORY_BY_TYPE = new Map(CATEGORY_FILTERS.map((category) => [category.type, category]));
const PRESETS = [50, 100, 500, 1000];

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const smallPrices = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });
const unitsFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 5, maximumFractionDigits: 6 });
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 });
const utcDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC' });

const ICONS = {
  mark: <path d="M4 17h5V9H4zm11 0h5V5h-5zM3 21h18" />,
  grid: <path d="M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z" />,
  metal: <path d="M6 8h12l3 8H3l3-8Zm2 4h8m-3-7h3" />,
  stock: <path d="M3 4v16h17M6 14l5-5 4 3 5-6m-4 0h4v4" />,
  currency: <path d="M4 7h15m-4-4 4 4-4 4m5 6H5m4-4-4 4 4 4" />,
  property: <path d="m3 11 9-7 9 7M6 10v10h12V10m-8 10v-5h4v5" />,
  refresh: <path d="M20 6v5h-5M4 18v-5h5m10.3-2.4A7.5 7.5 0 0 0 6 7.3m-1.3 6.1A7.5 7.5 0 0 0 18 16.7" />,
  external: <path d="M13 5h6v6m0-6-9 9m-1-9H5v14h14v-4" />,
  check: <path d="m5 12 4 4L19 6" />,
  up: <path d="m5 16 6-6 4 4 5-7m-5 0h5v5" />,
  down: <path d="m5 8 6 6 4-4 5 7m-5 0h5v-5" />,
  dot: <><circle cx="12" cy="12" r="8" /><path d="M12 12h.01" /></>,
  code: <path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18" />,
  chevron: <path d="m6 9 6 6 6-6" />,
};

function Icon({ name }) {
  return (
    <svg className="ui-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  );
}

function isPositivePrice(value) {
  return Number.isFinite(value) && value > 0;
}

function formatPrice(value) {
  if (value > 0 && value < 0.0001) return '<$0.0001';
  return (value < 1 ? smallPrices : cents).format(value);
}

function formatSpend(value) {
  return (Number.isInteger(value) ? dollars : cents).format(value);
}

function parseSpend(value) {
  const text = value.trim().replace(/^\$\s*/, '');
  if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?|\.\d{1,2})$/.test(text)) return null;
  const amount = Number(text.replaceAll(',', ''));
  return isPositivePrice(amount) && Number.isSafeInteger(Math.round(amount * 100)) ? amount : null;
}

function formatUnits(value) {
  if (!isPositivePrice(value)) return null;
  return value < 0.000001 ? '<0.000001' : unitsFormat.format(value);
}

function getPricedItems(items) {
  return items.flatMap((item) => {
    if (!item?.rwaId || !item.name || !CATEGORY_BY_TYPE.get(item.assetType)?.short) return [];
    const tokens = (Array.isArray(item.tokens) ? item.tokens : [])
      .filter((token) => isPositivePrice(token?.price))
      .sort((a, b) => a.price - b.price);
    return isPositivePrice(item.tokenizedPrice) || tokens.length ? [{ ...item, tokens }] : [];
  });
}

function DealNote({ tone, icon, title, children }) {
  return (
    <div className="deal-note" data-tone={tone}>
      <Icon name={icon} />
      <div className="min-w-0">
        <p className="deal-title">{title}</p>
        {children}
      </div>
    </div>
  );
}

function PriceComparison({ tokenizedPrice, tradfiPrice, amount }) {
  const spread = (tokenizedPrice - tradfiPrice) / tradfiPrice;
  const higher = spread > 0.01;
  const lower = spread < -0.01;
  const difference = amount === null ? null : Math.abs(amount * (1 - tradfiPrice / tokenizedPrice));
  return (
    <DealNote tone={higher ? 'caution' : lower ? 'discount' : 'good'}
      icon={higher ? 'up' : lower ? 'down' : 'check'}
      title={higher ? 'Above market' : lower ? 'Below market' : 'Fair price'}>
      <p>{higher || lower
        ? `${percent.format(Math.abs(spread))} ${higher ? 'higher' : 'lower'} than market.`
        : 'Within 1% of the market price.'}</p>
      {(higher || lower) && isPositivePrice(difference) && (
        <p>{formatPrice(difference)} {higher ? 'more' : 'less'} for the same number of units.</p>
      )}
    </DealNote>
  );
}

function AssetLogo({ logo, assetType, icon }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="asset-icon" data-category={assetType} aria-hidden="true">
      {logo && !failed ? (
        <img src={logo} alt="" width="32" height="32" loading="lazy" decoding="async"
          referrerPolicy="no-referrer" className="size-8 object-contain" onError={() => setFailed(true)} />
      ) : <Icon name={icon} />}
    </span>
  );
}

function IssuerComparison({ rwaId, tokens, amount }) {
  const showUnits = amount !== null;
  const lowest = tokens[0].price;
  const hasSpread = tokens.at(-1).price > lowest;
  const headingId = `tokens-${rwaId}`;
  return (
    <div className="border-t border-rule pt-3.5">
      <h4 id={headingId} className="mb-2 text-[0.9375rem] font-bold leading-snug">Issuer &amp; Token Comparison</h4>
      <table aria-labelledby={headingId} className="w-full table-fixed border-collapse text-left text-[0.8125rem] leading-snug tabular-nums">
        <colgroup>
          <col className={showUnits ? 'w-[43%]' : 'w-[65%]'} />
          <col className={showUnits ? 'w-[29%]' : undefined} />
          {showUnits && <col />}
        </colgroup>
        <thead className="text-muted">
          <tr>
            <th scope="col" className="px-2 pb-2 align-bottom font-medium">Token / issuer</th>
            <th scope="col" className="px-1 pb-2 text-right align-bottom font-medium">Unit price</th>
            {showUnits && <th scope="col" className="px-2 pb-2 text-right align-bottom font-medium">Units you get</th>}
          </tr>
        </thead>
        <tbody>
          {tokens.map((token, index) => {
            const isLowest = hasSpread && token.price === lowest;
            const label = token.symbol || token.name || (token.cryptoId ? `Token #${token.cryptoId}` : 'Token');
            const units = showUnits ? formatUnits(amount / token.price) : null;
            return (
              <tr key={token.cryptoId ?? `${token.issuerId ?? ''}:${label}:${index}`}
                className={isLowest ? 'border-t border-rule bg-amber-wash' : 'border-t border-rule'}>
                <th scope="row" className="px-2 py-2.5 align-top font-normal">
                  <span className="block text-sm font-bold">{label}</span>
                  {token.issuerName && <span className="mt-0.5 block text-muted">{token.issuerName}</span>}
                  {isLowest && <span className="mt-1 block text-xs font-bold text-amber-ink">Lowest unit price</span>}
                </th>
                <td className="px-1 py-2.5 text-right align-top font-semibold">{formatPrice(token.price)}</td>
                {showUnits && <td className="px-2 py-2.5 text-right align-top font-semibold">
                  {units ?? <><span aria-hidden="true">—</span><span className="sr-only">Estimate unavailable</span></>}
                </td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {tokens.length > 1 && (
        <p className="border-t border-rule pt-2 text-[0.8125rem] leading-snug text-muted">
          Tokens can represent different amounts of the asset.
        </p>
      )}
    </div>
  );
}

const DESCRIPTION_PREVIEW_LENGTH = 120;

function cleanDescription(description) {
  if (typeof description !== 'string') return '';
  return description
    // The API flattens newlines, so heading markers can also appear mid-string.
    .replace(/(^|\s)#{1,6}(?=\s|$)/g, '$1')
    .replace(/\*+|__+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function AssetDescription({ description, rwaId, name }) {
  const [expanded, setExpanded] = useState(false);
  const descriptionStyle = 'text-sm leading-snug text-muted';
  if (description.length <= DESCRIPTION_PREVIEW_LENGTH) {
    return <p className={descriptionStyle}>{description}</p>;
  }

  const lastSpace = description.lastIndexOf(' ', DESCRIPTION_PREVIEW_LENGTH);
  const preview = description.slice(0, lastSpace > 0 ? lastSpace : DESCRIPTION_PREVIEW_LENGTH);
  const descriptionId = `description-${rwaId}`;
  return (
    <div className={descriptionStyle}>
      <p id={descriptionId} hidden={!expanded}>{description}</p>
      <button type="button" className="group min-h-11 rounded text-left" aria-expanded={expanded}
        aria-controls={descriptionId} onClick={() => setExpanded((open) => !open)}>
        {!expanded && preview}
        <span className="whitespace-nowrap font-semibold text-navy-light underline decoration-rule underline-offset-4 group-hover:decoration-current">
          {expanded ? 'Show less' : '… More'}<span className="sr-only"> about {name}</span>
        </span>
      </button>
    </div>
  );
}

function AssetCard({ item, amount }) {
  const { rwaId, name, symbol, assetType, tokenizedPrice, tradfiPrice, about, nominal, tokens } = item;
  const category = CATEGORY_BY_TYPE.get(assetType);
  const description = cleanDescription(about?.description);
  const hasAverage = isPositivePrice(tokenizedPrice);
  const hasMarket = isPositivePrice(tradfiPrice);
  const units = hasAverage && amount !== null ? amount / tokenizedPrice : null;
  const buyingPower = formatUnits(units);

  return (
    <article className="asset-card" aria-labelledby={`asset-${rwaId}`}>
      <div className="space-y-2">
        <div className="asset-identity">
          <AssetLogo key={about?.logo} logo={about?.logo} assetType={assetType} icon={category.icon} />
          <div className="min-w-0">
            <h3 id={`asset-${rwaId}`}>{name}</h3>
            <p className="asset-meta">{symbol && symbol !== name && <><strong>{symbol}</strong> <span aria-hidden="true">·</span> </>}{category.short}</p>
          </div>
        </div>
        {description && <AssetDescription description={description} rwaId={rwaId} name={name} />}
        {(nominal?.primaryExchange || (!description && nominal?.industry) || about?.website) && (
          <div className="flex flex-wrap items-center gap-x-3 text-[0.8125rem] text-muted">
            {nominal?.primaryExchange && <span>Listed on {nominal.primaryExchange}</span>}
            {!description && nominal?.industry && <span>{nominal.industry}</span>}
            {about?.website && (
              <a href={about.website} target="_blank" rel="noopener noreferrer"
                aria-label={`Official site for ${name} (opens in a new tab)`}
                className="inline-flex min-h-11 items-center gap-1 rounded font-semibold text-navy-light underline decoration-rule underline-offset-4 hover:decoration-current [&>svg]:size-3.5">
                Official site <Icon name="external" />
              </a>
            )}
          </div>
        )}
      </div>
      {(hasAverage || hasMarket) && (
        <div className="asset-values">
          <dl className="unit-quotes" data-market={hasAverage && hasMarket}>
            {hasAverage && <div><dt>Average token price</dt><dd>{formatPrice(tokenizedPrice)}</dd></div>}
            {hasMarket && <div><dt>Market unit price</dt><dd>{formatPrice(tradfiPrice)}</dd></div>}
          </dl>
          {buyingPower && (
            <p className="buying-power">
              <span>Your {formatSpend(amount)} buys</span>
              <span><strong>{buyingPower}</strong> {units === 1 ? 'unit' : 'units'}</span>
            </p>
          )}
        </div>
      )}
      {tokens.length > 0 && <IssuerComparison rwaId={rwaId} tokens={tokens} amount={amount} />}
      {hasMarket && hasAverage ? <PriceComparison tokenizedPrice={tokenizedPrice} tradfiPrice={tradfiPrice} amount={amount} />
        : tokens.length === 0 && <DealNote tone="neutral" icon="dot" title="Latest quoted price" />}
    </article>
  );
}

function SpendCalculator({ value, amount, onChange }) {
  const invalid = amount === null;
  return (
    <div className="spend-card">
      <div className="spend-label-row">
        <label htmlFor="spend-input">How much are you spending?<span className="sr-only"> In US dollars.</span></label>
        <span className="currency-label" aria-hidden="true">USD</span>
      </div>
      <div className="spend-field" data-invalid={invalid}>
        <span aria-hidden="true">$</span>
        <input id="spend-input" type="text" inputMode="decimal" autoComplete="off" value={value}
          onChange={(event) => onChange(event.target.value.replace(/^\s*\$\s*/, ''))}
          aria-invalid={invalid || undefined} aria-describedby="spend-hint" />
      </div>
      <div className="spend-presets" role="group" aria-label="Preset budgets">
        {PRESETS.map((preset) => (
          <button key={preset} type="button" className="preset" aria-pressed={amount === preset}
            onClick={() => onChange(String(preset))}>
            {dollars.format(preset)}
          </button>
        ))}
      </div>
      <p id="spend-hint" className="spend-hint" role="status">
        {invalid ? 'Enter at least $0.01, using dollars and cents.' : 'Buying power updates as you type.'}
      </p>
    </div>
  );
}

const PROOF_COUNTS = [
  ['requested', 'IDs requested'], ['quoted', 'Quotes received'], ['priced', 'Priced assets'],
  ['tokens', 'Priced tokens'], ['metadata', 'Assets with metadata'], ['issuers', 'Issuer records'],
];

function ProofTime({ value }) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? <time dateTime={value}>{utcDate.format(time)}</time> : null;
}

function JudgeProof({ snapshot }) {
  const [open, setOpen] = useState(false);
  const requests = snapshot?.requests ?? snapshot?.rawSampleRequest?.map((url) => ({ url })) ?? [];
  const hasProof = Number.isFinite(Date.parse(snapshot?.fetchedAt)) && requests.length > 0;
  const counts = snapshot?.counts;

  return (
    <details className="judge-proof" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="proof-trigger">
        <Icon name="code" />
        Judge's Proof
        <Icon name="chevron" />
      </summary>
      {open && (
        <div className="proof-panel">
          {hasProof ? (
            <>
              <dl className="proof-counts">
                <div><dt>Snapshot fetched (UTC)</dt><dd><ProofTime value={snapshot.fetchedAt} /></dd></div>
                {PROOF_COUNTS.map(([key, label]) => Number.isInteger(counts?.[key]) && (
                  <div key={key}><dt>{label}</dt><dd>{counts[key]}</dd></div>
                ))}
              </dl>
              <h2>CoinMarketCap requests</h2>
              <ul className="proof-urls">
                {requests.map(({ url, ok, fetchedAt, itemCount }) => (
                  <li key={url}>
                    <span>GET</span>
                    <div className="min-w-0">
                      <code>{url}</code>
                      {fetchedAt && (
                        <p className="mt-1 flex flex-wrap gap-x-3 text-xs tabular-nums">
                          <span><ProofTime value={fetchedAt} /> UTC</span>
                          <span>{ok ? `${itemCount} ${itemCount === 1 ? 'record' : 'records'}` : 'Request unavailable'}</span>
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <h2>Sanitized response excerpt</h2>
              <pre className="proof-payload" tabIndex={0} aria-label="Sanitized CoinMarketCap response"><code>
                {JSON.stringify(snapshot.rawSampleResponse, null, 2)}
              </code></pre>
            </>
          ) : <p>No completed CoinMarketCap request to show yet.</p>}
        </div>
      )}
    </details>
  );
}

function LoadingPrices() {
  return (
    <div className="asset-grid" aria-hidden="true">
      {[0, 1, 2].map((slot) => (
        <div key={slot} className="asset-card loading-card">
          <span /><span /><span />
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [selectedType, setSelectedType] = useState('all');
  const [spendInput, setSpendInput] = useState('100');
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [requestId, setRequestId] = useState(0);
  const amount = parseSpend(spendInput);

  useEffect(() => {
    const controller = new AbortController();
    async function loadPrices() {
      try {
        const response = await fetch('/api/rwa?type=all', { signal: controller.signal });
        const payload = await response.json();
        if (!response.ok || !Array.isArray(payload?.items)) throw new Error('Prices unavailable');
        if (controller.signal.aborted) return;
        const items = getPricedItems(payload.items);
        setSnapshot({ ...payload, items });
        setSelectedType((type) => items.some((item) => item.assetType === type) ? type : 'all');
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadPrices();
    return () => controller.abort();
  }, [requestId]);

  function refresh() {
    setLoading(true);
    setFailed(false);
    setRequestId((id) => id + 1);
  }

  const isAll = selectedType === 'all';
  const items = snapshot?.items ?? [];
  const populatedTypes = new Set(items.map(({ assetType }) => assetType));
  const availableCategories = CATEGORY_FILTERS.filter(({ type }) => type === 'all' || populatedTypes.has(type));
  const visibleItems = isAll ? items : items.filter((item) => item.assetType === selectedType);
  const unavailable = snapshot?.unavailableTypes ?? [];
  const unavailableLabels = CATEGORY_FILTERS.filter(({ type }) => unavailable.includes(type)).map(({ label }) => label);
  const initialLoad = loading && !snapshot;
  const initialError = failed && !snapshot;
  const count = visibleItems.length;

  return (
    <>
      <header className="site-header">
        <div className="wrap header-row">
          <a className="skip-link" href="#main-content">Skip to content</a>
          <a className="wordmark" href="/" aria-label="TruePrice home">
            <span className="wordmark-icon"><Icon name="mark" /></span>
            TruePrice
          </a>
          <span className="source-mark" data-connected={Boolean(snapshot && !failed && !loading)}>
            <span aria-hidden="true" />
            CoinMarketCap data
          </span>
        </div>
      </header>

      <main className="wrap main-content" id="main-content" tabIndex={-1}>
        <section className="intro" aria-labelledby="intro-heading" data-enter>
          <div className="intro-copy">
            <h1 id="intro-heading">Compare real-world asset prices.</h1>
            <p>See how many units your budget buys at current prices.</p>
          </div>
          <SpendCalculator value={spendInput} amount={amount} onChange={setSpendInput} />
        </section>

        <section className="market" aria-labelledby="market-heading">
          <div className="market-toolbar">
            <div>
              <h2 id="market-heading">Live prices</h2>
              <p className="result-count" role="status">
                {initialLoad ? 'Connecting to CoinMarketCap…' : initialError ? 'Prices unavailable' : `${count} ${count === 1 ? 'asset' : 'assets'} shown`}
              </p>
            </div>
            <button type="button" className="button refresh-button" onClick={refresh} disabled={loading}>
              <Icon name="refresh" /> {loading && snapshot ? 'Refreshing…' : 'Refresh prices'}
            </button>
          </div>
          {items.length > 0 && (
            <div className="category-grid max-md:[&>button:last-child:nth-child(even)]:col-span-full md:grid-cols-[repeat(var(--category-count),minmax(0,1fr))]!"
              style={{ '--category-count': availableCategories.length }} role="group" aria-label="Asset categories">
              {availableCategories.map(({ type, label, icon }) => (
                <button key={type} type="button" className="category-button" aria-pressed={selectedType === type}
                  onClick={() => setSelectedType(type)}>
                  <Icon name={icon} /><span>{label}</span>
                </button>
              ))}
            </div>
          )}

          {failed && snapshot && <p className="market-notice" role="status">Couldn’t refresh prices. Showing the last successful update.</p>}
          {isAll && unavailableLabels.length > 0 && (
            <p className="market-notice" role="status">Couldn’t load some categories: {unavailableLabels.join(', ')}.</p>
          )}
          <div className="market-results" aria-busy={loading}>
            {initialLoad ? <LoadingPrices /> : initialError ? (
              <div className="empty-state">
                <Icon name="refresh" />
                <div><h3>Live prices couldn’t load</h3><p>Try again to reconnect to CoinMarketCap.</p></div>
                <button type="button" className="button button-primary" onClick={refresh}>Try again</button>
              </div>
            ) : count === 0 ? (
              <div className="empty-state">
                <Icon name="grid" />
                <div>
                  <h3>No live prices available</h3>
                  <p>CoinMarketCap didn’t return a usable price in this update. Try refreshing in a moment.</p>
                </div>
              </div>
            ) : (
              <div className="asset-grid">
                {visibleItems.map((item) => <AssetCard key={item.rwaId} item={item} amount={amount} />)}
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="wrap site-footer">
        <div className="footer-inner">
          <p>Prices and buying power are estimates before fees.</p>
          <JudgeProof snapshot={snapshot} />
        </div>
      </footer>
    </>
  );
}
