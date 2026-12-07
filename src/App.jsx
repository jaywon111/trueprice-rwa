import React, { useEffect, useState } from 'react';

const CATEGORIES = [
  { type: 'commodity', label: 'Gold & Metals' },
  { type: 'stock', label: 'Company Stocks' },
  { type: 'government_security', label: 'US Gov Bonds' },
  { type: 'etf', label: 'Index Funds' },
];
const PRESETS = [50, 100, 500, 1000];

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const wholeDollars = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0,
});
const quantities = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });
const percentages = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

const WRAP = 'mx-auto w-full max-w-5xl px-4 sm:px-8';
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700';
const PRESS = 'motion-safe:transition motion-safe:duration-150 motion-safe:active:translate-y-px';
const BUTTON = `cursor-pointer rounded-lg border font-semibold ${FOCUS} ${PRESS}`;
const INACTIVE = 'border-slate-400 bg-white text-slate-950 hover:border-slate-600 hover:bg-slate-100';
const SELECTED = 'border-sky-800 bg-sky-800 text-white hover:bg-sky-900';
const PANEL = 'rounded-xl border border-slate-300 bg-white';
const HEADING = 'text-xl font-bold tracking-tight text-slate-950';
const PILL_TONES = {
  green: 'border-green-300 bg-green-100 text-green-950',
  red: 'border-red-300 bg-red-100 text-red-950',
  blue: 'border-blue-300 bg-blue-100 text-blue-950',
  emerald: 'border-emerald-300 bg-emerald-100 text-emerald-950',
};

function formatSpend(amount) {
  return (Number.isInteger(amount) ? wholeDollars : dollars).format(amount);
}

function formatPrice(price) {
  return price < 0.01 ? 'under $0.01' : dollars.format(price);
}

function isPositivePrice(value) {
  return Number.isFinite(value) && value > 0;
}

function PricePill({ tone, children }) {
  return (
    <p className={`break-words rounded-full border px-5 py-4 text-center text-xl font-bold leading-snug ${PILL_TONES[tone]}`}>
      {children}
    </p>
  );
}

function PricePair({ left, right }) {
  return (
    <dl className="grid grid-cols-2 divide-x divide-slate-300 border-y border-slate-300">
      {[left, right].map(({ label, price, issuer }, index) => (
        <div key={index} className={`min-w-0 break-words py-3 ${index === 0 ? 'pr-3' : 'pl-3 sm:pl-4'}`}>
          <dt className="text-lg font-semibold leading-snug text-slate-800">{label}</dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums">{formatPrice(price)}</dd>
          {issuer && <dd className="mt-1 text-lg leading-snug text-slate-700">{issuer}</dd>}
        </div>
      ))}
    </dl>
  );
}

function PriceComparison({ item, amount }) {
  const { tokenizedPrice, tradfiPrice, cheapestToken, mostExpensiveToken } = item;

  if (isPositivePrice(tradfiPrice)) {
    const percentDifference = ((tokenizedPrice - tradfiPrice) / tradfiPrice) * 100;
    const dollarsOnSpend = amount === null ? null : Math.abs(amount * (percentDifference / 100));
    const dollarText = Number.isFinite(dollarsOnSpend) ? dollars.format(dollarsOnSpend) : '';
    const gap = dollarText ? ` by ${dollarText}` : '';
    // A price exactly 1% away is still fair, despite floating-point rounding.
    const overpriced = percentDifference > 1 + 1e-9;
    const discounted = percentDifference < -1 - 1e-9;
    const label = overpriced ? `Overpriced${gap} — Wait`
      : discounted ? `Discounted${gap} — Good Deal`
        : 'Fair Price — Safe to Buy';
    const direction = percentDifference > 0 ? 'higher' : 'lower';
    const percentage = Math.abs(percentDifference) < 0.01
      ? 'Less than 0.01%'
      : `${percentages.format(Math.abs(percentDifference))}%`;

    return (
      <>
        <PricePair
          left={{ label: 'Crypto Token Price', price: tokenizedPrice }}
          right={{ label: 'Real-World Market Price', price: tradfiPrice }}
        />
        {Number.isFinite(percentDifference) && (
          <p className="text-lg text-slate-700">
            {percentDifference === 0 ? 'Both prices are the same.' : `${percentage} ${direction} than the real-world price.`}
            {!overpriced && !discounted && percentDifference !== 0 && dollarText && (
              <> That’s {dollarText} on {formatSpend(amount)}.</>
            )}
          </p>
        )}
        <PricePill tone={overpriced ? 'red' : discounted ? 'blue' : 'green'}>{label}</PricePill>
      </>
    );
  }

  if (isPositivePrice(cheapestToken?.price) && isPositivePrice(mostExpensiveToken?.price)) {
    const lowerName = cheapestToken.symbol || cheapestToken.name;
    const higherName = mostExpensiveToken.symbol || mostExpensiveToken.name;
    const savings = amount === null ? null
      : (amount / cheapestToken.price - amount / mostExpensiveToken.price) * cheapestToken.price;

    return (
      <>
        <PricePair
          left={{ label: lowerName || 'Lower price', price: cheapestToken.price, issuer: cheapestToken.issuerName }}
          right={{ label: higherName || 'Higher price', price: mostExpensiveToken.price, issuer: mostExpensiveToken.issuerName }}
        />
        <PricePill tone="green">
          Best Pick: Buy{lowerName && ` ${lowerName}`} at {formatPrice(cheapestToken.price)}
          {Number.isFinite(savings) && ` — Save ${dollars.format(savings)} vs. ${higherName || 'the other price'}`}
        </PricePill>
      </>
    );
  }

  return (
    <>
      <p className="border-y border-slate-300 py-3 text-lg font-semibold">
        Current Price: <strong className="break-words text-2xl tabular-nums">{formatPrice(tokenizedPrice)}</strong>
      </p>
      <PricePill tone="emerald">Live Market Price — Ready to Buy</PricePill>
    </>
  );
}

function AssetCard({ item, amount }) {
  const units = amount === null ? null : amount / item.tokenizedPrice;

  return (
    <article className={`${PANEL} flex min-w-0 flex-col gap-4 p-4 sm:p-6`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="min-w-0 break-words text-2xl font-bold leading-tight tracking-tight">{item.name || item.symbol}</h3>
        {item.name && item.symbol && item.name !== item.symbol && (
          <span className="min-w-0 break-words text-xl font-bold text-slate-700">{item.symbol}</span>
        )}
      </div>
      {Number.isFinite(units) && (
        <p className="break-words text-lg leading-relaxed text-slate-800">
          Your <strong className="tabular-nums">{formatSpend(amount)}</strong> buys{' '}
          <strong className="tabular-nums">{units < 0.000001 ? 'less than 0.000001' : quantities.format(units)}</strong>{' '}
          {units === 1 ? 'unit' : 'units'} right now.
        </p>
      )}
      <div className="mt-auto grid gap-3">
        <PriceComparison item={item} amount={amount} />
      </div>
    </article>
  );
}

function formatProof({ rawSampleRequest, rawSampleResponse }) {
  const steps = [['list', 'Asset list'], ['quotes', 'Latest quotes']];
  const requests = steps.flatMap(([key]) => {
    const request = rawSampleRequest?.[key];
    if (!request?.url) return [];
    const headers = Object.entries(request.headers ?? {}).map(([name, value]) => `${name}: ${value}`);
    return [['GET ' + request.url, ...headers].join('\n')];
  });
  const responses = steps.flatMap(([key, label]) => {
    const response = rawSampleResponse?.[key];
    if (!response?.json) return [];
    return [`${label} response:\n${response.json}${response.truncated ? '\n… (excerpt ends here)' : ''}`];
  });
  return [...requests, ...responses].join('\n\n');
}

function ApiProof({ data, error }) {
  const [open, setOpen] = useState(false);
  const proof = open && data ? formatProof(data) : '';

  return (
    <section className={PANEL}>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="api-proof"
          onClick={() => setOpen(!open)}
          className={`flex min-h-14 w-full cursor-pointer items-center justify-between gap-4 rounded-xl px-4 py-3 text-left text-lg font-bold hover:bg-slate-100 sm:px-6 ${FOCUS} ${PRESS}`}
        >
          {open ? 'Hide' : 'Show'} Live CoinMarketCap API Proof (For Judges)
          <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-5 w-5 shrink-0 ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </h2>
      <div id="api-proof" hidden={!open} className="min-w-0 border-t border-slate-300 p-4 sm:p-6">
        {open && (proof || error ? (
          <pre tabIndex={0} aria-label="CoinMarketCap request details" className={`max-h-96 overflow-auto rounded-lg border border-slate-300 bg-slate-50 p-4 text-sm leading-6 ${FOCUS}`}>
            <code>{proof || error}</code>
          </pre>
        ) : (
          <p className="text-lg text-slate-700">{data ? 'No request details came back.' : 'The request details will appear here once prices load.'}</p>
        ))}
      </div>
    </section>
  );
}

export default function App() {
  const [request, setRequest] = useState({ type: CATEGORIES[0].type });
  const [result, setResult] = useState(null);
  const [spendInput, setSpendInput] = useState('100');

  useEffect(() => {
    const controller = new AbortController();

    async function loadPrices() {
      try {
        const response = await fetch(`/api/rwa?type=${encodeURIComponent(request.type)}`, {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.error || `Price request failed (HTTP ${response.status}).`);
        }
        if (!Array.isArray(data?.items)) throw new Error('The price service returned an unexpected response.');
        if (!controller.signal.aborted) setResult({ request, data });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ request, error: error.message });
      }
    }

    loadPrices();
    return () => controller.abort();
  }, [request]);

  const current = result?.request === request ? result : null;
  const items = current?.data?.items.filter((item) => isPositivePrice(item?.tokenizedPrice) && (item.name || item.symbol)) ?? [];
  const parsedAmount = Number(spendInput);
  const amount = Number.isFinite(parsedAmount) && parsedAmount >= 0.01 && Number(parsedAmount.toFixed(2)) === parsedAmount
    ? parsedAmount
    : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950 selection:bg-sky-200 selection:text-slate-950">
      <a href="#comparison" className={`sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-10 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-lg ${FOCUS}`}>
        Skip to price comparison
      </a>
      <header className="border-b border-slate-300 bg-white">
        <div className={`${WRAP} py-4 text-xl font-bold tracking-tight`}>TruePrice</div>
      </header>

      <main id="comparison" tabIndex={-1} className={`${WRAP} space-y-8 pb-12 pt-8 sm:space-y-10 sm:pt-10`}>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Live price comparison</h1>
          <p className="mt-2 text-lg leading-relaxed text-slate-700">See how much you can buy and how the prices compare.</p>
        </div>

        <section aria-labelledby="category-heading">
          <h2 id="category-heading" className={HEADING}>1. What do you want to buy?</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORIES.map(({ type, label }) => (
              <button
                key={type}
                type="button"
                aria-pressed={request.type === type}
                onClick={() => { if (request.type !== type) setRequest({ type }); }}
                className={`${BUTTON} min-h-16 px-4 py-3 text-xl ${request.type === type ? SELECTED : INACTIVE}`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="spend-heading">
          <h2 id="spend-heading" className={HEADING}>
            <span aria-hidden="true">2. </span><label htmlFor="spend">How much money are you spending? ($)</label>
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2.5fr)]">
            <div className="relative min-w-0">
              <span aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-semibold text-slate-700">$</span>
              <input
                id="spend"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                value={spendInput}
                onChange={(event) => setSpendInput(event.target.value)}
                aria-invalid={amount === null}
                aria-describedby={amount === null ? 'spend-error' : undefined}
                className={`h-14 w-full min-w-0 rounded-lg border bg-white pl-10 pr-3 text-2xl font-semibold tabular-nums caret-sky-700 ${amount === null ? 'border-red-700' : 'border-slate-500'} ${FOCUS}`}
              />
            </div>
            <div role="group" aria-label="Quick spend amounts" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={amount === preset}
                  onClick={() => setSpendInput(String(preset))}
                  className={`${BUTTON} min-h-12 px-2 text-lg tabular-nums ${amount === preset ? SELECTED : INACTIVE}`}
                >
                  {formatSpend(preset)}
                </button>
              ))}
            </div>
          </div>
          {amount === null && <p id="spend-error" className="mt-2 text-lg text-red-800">Enter at least $0.01 in dollars and cents.</p>}
        </section>

        <section aria-labelledby="prices-heading">
          <h2 id="prices-heading" className={HEADING}>3. Live prices</h2>
          {!current ? (
            <p role="status" className={`${PANEL} mt-3 p-4 text-lg sm:p-6`}>Getting live prices…</p>
          ) : current.error ? (
            <div className={`${PANEL} mt-3 flex flex-wrap items-center gap-4 p-4 sm:p-6`}>
              <p role="alert" className="text-lg">Couldn’t load live prices. Try again or pick another category.</p>
              <button type="button" onClick={() => setRequest({ type: request.type })} className={`${BUTTON} ${INACTIVE} min-h-12 px-4 text-lg`}>
                Try again
              </button>
            </div>
          ) : items.length === 0 ? (
            <p role="status" className={`${PANEL} mt-3 p-4 text-lg sm:p-6`}>No live prices in this category. Try another category.</p>
          ) : (
            <>
              <p className="mt-2 text-lg text-slate-700">Prices are before fees. The labels compare prices, not how safe a purchase is.</p>
              <div className="mt-4 grid gap-4 lg:grid-cols-2 lg:gap-6">
                {items.map((item) => <AssetCard key={item.rwaId} item={item} amount={amount} />)}
              </div>
            </>
          )}
        </section>

        <ApiProof data={current?.data} error={current?.error} />
      </main>
    </div>
  );
}
