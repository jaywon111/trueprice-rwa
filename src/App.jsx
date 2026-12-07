import { useEffect, useState } from 'react';

const CATEGORIES = [
  { type: 'all', label: 'All Live Assets' },
  { type: 'commodity', label: 'Gold & Metals' },
  { type: 'stock', label: 'Company Stocks' },
];

const PRESETS = [50, 100, 500, 1000];

function isPositivePrice(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0;
}

function formatMoney(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '$0.00';
  if (n >= 100) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 2,
    }).format(n);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(n);
}

function formatUnits(val) {
  if (!Number.isFinite(val) || val <= 0) return '0';
  if (val >= 10) return val.toFixed(2);
  if (val >= 0.01) return val.toFixed(4);
  return val.toFixed(6);
}

function AssetCard({ item, amount }) {
  const {
    name,
    symbol,
    tokenizedPrice,
    tradfiPrice,
    cheapestToken,
    mostExpensiveToken,
  } = item;

  const validAmount = isPositivePrice(amount) ? Number(amount) : 100;
  const units = validAmount / tokenizedPrice;

  const hasTradfi = isPositivePrice(tradfiPrice);
  const hasIssuerComparison =
    isPositivePrice(cheapestToken?.price) &&
    isPositivePrice(mostExpensiveToken?.price) &&
    Number(mostExpensiveToken.price) > Number(cheapestToken.price);

  let dealBanner = null;

  if (hasTradfi) {
    const pctDiff = ((tokenizedPrice - tradfiPrice) / tradfiPrice) * 100;
    const dollarDiff = Math.abs(validAmount / tokenizedPrice - validAmount / tradfiPrice) * tradfiPrice;

    if (pctDiff > 1) {
      dealBanner = {
        tone: 'bg-red-100 text-red-950 border-red-400',
        text: `Overpriced by ${formatMoney(dollarDiff)} vs. market (${pctDiff.toFixed(1)}% higher) — Wait or compare`,
      };
    } else if (pctDiff < -1) {
      dealBanner = {
        tone: 'bg-sky-100 text-sky-950 border-sky-400',
        text: `Discounted by ${formatMoney(dollarDiff)} vs. market (${Math.abs(pctDiff).toFixed(1)}% lower) — Good deal`,
      };
    } else {
      dealBanner = {
        tone: 'bg-emerald-100 text-emerald-950 border-emerald-400',
        text: 'Fair Price — Matches market price',
      };
    }
  } else if (hasIssuerComparison) {
    const cheapPrice = Number(cheapestToken.price);
    const highPrice = Number(mostExpensiveToken.price);
    const savedDollars = Math.max(
      0,
      (validAmount / cheapPrice - validAmount / highPrice) * cheapPrice
    );
    const cheapLabel = cheapestToken.symbol || cheapestToken.name;
    const highLabel = mostExpensiveToken.symbol || mostExpensiveToken.name;

    dealBanner = {
      tone: 'bg-emerald-100 text-emerald-950 border-emerald-400',
      text: `Best Pick: Buy ${cheapLabel} at ${formatMoney(cheapPrice)} — Save ${formatMoney(savedDollars)} vs. ${highLabel} (${formatMoney(highPrice)})`,
    };
  } else {
    dealBanner = {
      tone: 'bg-emerald-100 text-emerald-950 border-emerald-400',
      text: `Live Price ${formatMoney(tokenizedPrice)} — Ready to buy`,
    };
  }

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-xl font-bold text-slate-900 sm:text-2xl">{name}</h3>
          {symbol && (
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-sm font-bold tracking-wide text-slate-700">
              {symbol}
            </span>
          )}
        </div>

        <p className="mt-3 text-lg font-semibold text-slate-800 sm:text-xl">
          Average Price: <span className="tabular-nums text-slate-950">{formatMoney(tokenizedPrice)}</span>
        </p>

        <p className="mt-2 text-lg leading-relaxed text-slate-700">
          Your <span className="font-semibold text-slate-900">{formatMoney(validAmount)}</span> buys{' '}
          <span className="font-bold tabular-nums text-slate-950">{formatUnits(units)}</span> units right now.
        </p>

        {hasTradfi && (
          <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-sm sm:text-base">
            <div>
              <div className="text-slate-600">Token Price</div>
              <div className="font-bold tabular-nums text-slate-900">{formatMoney(tokenizedPrice)}</div>
            </div>
            <div>
              <div className="text-slate-600">Market Price</div>
              <div className="font-bold tabular-nums text-slate-900">{formatMoney(tradfiPrice)}</div>
            </div>
          </div>
        )}
      </div>

      <div className={`mt-4 rounded-xl border px-4 py-3 text-base font-bold leading-snug sm:text-lg ${dealBanner.tone}`}>
        {dealBanner.text}
      </div>
    </article>
  );
}

export default function App() {
  const [selectedType, setSelectedType] = useState('all');
  const [spendInput, setSpendInput] = useState('100');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const parsedAmount = Number(spendInput);
  const amount =
    Number.isFinite(parsedAmount) && parsedAmount >= 0.01
      ? parsedAmount
      : 100;

  async function loadPrices(typeToLoad) {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/rwa?type=${encodeURIComponent(typeToLoad)}`);
      const data = await res.json();
      if (!res.ok || data?.error) {
        throw new Error(data?.error || 'Could not load live prices.');
      }
      setItems(Array.isArray(data?.items) ? data.items : []);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not load live prices.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPrices(selectedType);
  }, [selectedType]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <span className="text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">
            TruePrice
          </span>
          <button
            type="button"
            onClick={() => loadPrices(selectedType)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
          >
            Refresh prices
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            Find the best digital gold &amp; stock deals
          </h1>
          <p className="mt-1.5 text-lg text-slate-600">
            Enter how much you want to spend and see which option gives you the best value.
          </p>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <label
            htmlFor="spend-input"
            className="block text-xl font-bold text-slate-900"
          >
            How much money are you spending? ($)
          </label>

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-slate-500">
                $
              </span>
              <input
                id="spend-input"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="any"
                value={spendInput}
                onChange={(e) => setSpendInput(e.target.value)}
                className="h-14 w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-4 text-2xl font-bold tabular-nums text-slate-950 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-4 gap-2 sm:w-auto">
              {PRESETS.map((preset) => {
                const active = Number(spendInput) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSpendInput(String(preset))}
                    className={`h-14 rounded-xl px-3.5 text-lg font-bold tabular-nums transition ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    ${preset.toLocaleString()}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6">
            <div className="mb-2.5 text-base font-bold text-slate-700">
              Choose what to view:
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {CATEGORIES.map((cat) => {
                const isActive = selectedType === cat.type;
                return (
                  <button
                    key={cat.type}
                    type="button"
                    onClick={() => setSelectedType(cat.type)}
                    className={`min-h-14 rounded-xl px-4 py-3 text-lg font-bold transition ${
                      isActive
                        ? 'bg-emerald-700 text-white shadow-sm'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section>
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-lg font-semibold text-slate-600">
              Loading live prices…
            </div>
          ) : errorMsg ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-lg font-semibold text-red-900">
              {errorMsg}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-lg font-semibold text-slate-600">
              No live assets available right now.
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {items.map((item) => (
                <AssetCard key={item.rwaId} item={item} amount={amount} />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
