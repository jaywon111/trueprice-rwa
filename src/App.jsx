import { useEffect, useRef, useState } from 'react';

const CATEGORY_FILTERS = [
  { type: 'all', label: 'All Live Assets', icon: 'grid' },
  { type: 'commodity', label: 'Gold & Metals', short: 'Commodities', icon: 'metal' },
  { type: 'stock', label: 'Company Stocks', short: 'Stocks', icon: 'stock' },
];
// Keep live quotes from other supported types in All Live Assets without adding dedicated tabs.
const CATEGORY_BY_TYPE = new Map([
  ...CATEGORY_FILTERS.map((category) => [category.type, category]),
  ['government_security', { short: 'Government securities', icon: 'bank' }],
  ['etf', { short: 'Funds', icon: 'fund' }],
]);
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
  bank: <path d="M3 9h18L12 4 3 9Zm3 3v5m6-5v5m6-5v5M3 20h18" />,
  fund: <path d="m12 4 8 4-8 4-8-4 8-4Zm-8 8 8 4 8-4M4 16l8 4 8-4" />,
  refresh: <path d="M20 6v5h-5M4 18v-5h5m10.3-2.4A7.5 7.5 0 0 0 6 7.3m-1.3 6.1A7.5 7.5 0 0 0 18 16.7" />,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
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

function tokenLabel(token) {
  return token.symbol || token.name || token.issuerName;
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

function PriceComparison({ item, amount }) {
  const { tokenizedPrice, tradfiPrice, cheapestToken, mostExpensiveToken } = item;
  if (isPositivePrice(tradfiPrice)) {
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

  if (isPositivePrice(cheapestToken?.price) && isPositivePrice(mostExpensiveToken?.price)) {
    const tied = cheapestToken.price === mostExpensiveToken.price;
    const low = tokenLabel(cheapestToken);
    const high = tokenLabel(mostExpensiveToken);
    return (
      <DealNote tone="best" icon="check" title={tied ? 'Listed prices match' : 'Lowest unit price'}>
        <p>
          {low && <><strong>{low}</strong>{' '}</>}{formatPrice(cheapestToken.price)}
          {' vs. '}{high && <>{high}{' '}</>}{formatPrice(mostExpensiveToken.price)}
        </p>
        <p>Units may represent different amounts of the asset.</p>
      </DealNote>
    );
  }

  return <DealNote tone="neutral" icon="dot" title="Latest quoted price" />;
}

function AssetCard({ item, amount }) {
  const { name, symbol, assetType, tokenizedPrice, tradfiPrice } = item;
  const category = CATEGORY_BY_TYPE.get(assetType);
  const units = amount === null ? null : amount / tokenizedPrice;
  const hasMarket = isPositivePrice(tradfiPrice);

  return (
    <article className="asset-card" aria-labelledby={`asset-${item.rwaId}`}>
      <div className="asset-identity">
        <span className="asset-icon" data-category={assetType}><Icon name={category.icon} /></span>
        <div className="min-w-0">
          <h3 id={`asset-${item.rwaId}`}>{name}</h3>
          <p className="asset-meta">{symbol && symbol !== name && <><strong>{symbol}</strong> <span aria-hidden="true">·</span> </>}{category.short}</p>
        </div>
      </div>
      <div className="asset-values">
        <dl className="unit-quotes" data-market={hasMarket}>
          <div><dt>{hasMarket ? 'Digital unit price' : 'Average unit price'}</dt><dd>{formatPrice(tokenizedPrice)}</dd></div>
          {hasMarket && <div><dt>Market unit price</dt><dd>{formatPrice(tradfiPrice)}</dd></div>}
        </dl>
        {isPositivePrice(units) && (
          <p className="buying-power">
            <span>Your {formatSpend(amount)} buys</span>
            <span><strong>{units < 0.000001 ? '<0.000001' : unitsFormat.format(units)}</strong> {units === 1 ? 'unit' : 'units'}</span>
          </p>
        )}
      </div>
      <PriceComparison item={item} amount={amount} />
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

function JudgeProof({ snapshot }) {
  const [open, setOpen] = useState(false);
  const fetchedTime = Date.parse(snapshot?.fetchedAt);
  const hasProof = Number.isFinite(fetchedTime) && Array.isArray(snapshot?.rawSampleRequest);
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
                <div><dt>Last fetched (UTC)</dt><dd><time dateTime={snapshot.fetchedAt}>{utcDate.format(fetchedTime)}</time></dd></div>
                {counts && <>
                  <div><dt>IDs requested</dt><dd>{counts.requested}</dd></div>
                  <div><dt>Quotes received</dt><dd>{counts.quoted}</dd></div>
                  <div><dt>Priced assets</dt><dd>{counts.priced}</dd></div>
                </>}
              </dl>
              <h2>CoinMarketCap requests</h2>
              <ul className="proof-urls">
                {snapshot.rawSampleRequest.map((url) => (
                  <li key={url}><span>GET</span><code>{url}</code></li>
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
  const allFilter = useRef(null);
  const amount = parseSpend(spendInput);

  useEffect(() => {
    const controller = new AbortController();
    async function loadPrices() {
      try {
        const response = await fetch('/api/rwa?type=all', { signal: controller.signal });
        const payload = await response.json();
        if (!response.ok || !Array.isArray(payload?.items)) throw new Error('Prices unavailable');
        if (controller.signal.aborted) return;
        setSnapshot({
          ...payload,
          items: payload.items.filter((item) => item?.rwaId && item.name && item.assetType !== 'all'
            && CATEGORY_BY_TYPE.has(item.assetType) && isPositivePrice(item.tokenizedPrice)),
        });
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

  function showAll() {
    setSelectedType('all');
    allFilter.current?.focus();
  }

  const isAll = selectedType === 'all';
  const category = CATEGORY_BY_TYPE.get(selectedType);
  const items = snapshot?.items ?? [];
  const visibleItems = isAll ? items : items.filter((item) => item.assetType === selectedType);
  const unavailable = snapshot?.unavailableTypes ?? [];
  const unavailableLabels = CATEGORY_FILTERS.filter(({ type }) => unavailable.includes(type)).map(({ label }) => label);
  const categoryUnavailable = !isAll && unavailable.includes(selectedType);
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
          <div className="category-grid md:grid-cols-3!" role="group" aria-label="Asset categories">
            {CATEGORY_FILTERS.map(({ type, label, icon }) => (
              <button key={type} type="button" className="category-button" aria-pressed={selectedType === type}
                ref={type === 'all' ? allFilter : undefined} onClick={() => setSelectedType(type)}>
                <Icon name={icon} /><span>{label}</span>
              </button>
            ))}
          </div>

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
                <Icon name={category.icon} />
                <div>
                  <h3>{isAll ? 'No live prices available' : categoryUnavailable
                    ? `Couldn’t load ${category.label}` : `No live prices for ${category.label}`}</h3>
                  <p>{isAll ? 'Try refreshing in a moment.' : categoryUnavailable
                    ? 'You can still compare prices from the other categories.'
                    : 'CoinMarketCap did not return a usable quote for this category in the latest update.'}</p>
                </div>
                {!isAll && (
                  <button type="button" className="button button-primary" onClick={showAll}>
                    View All Live Assets <Icon name="arrow" />
                  </button>
                )}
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
