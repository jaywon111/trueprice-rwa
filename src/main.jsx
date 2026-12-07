import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const assetTypes = [
  ['commodity', 'Commodities'],
  ['stock', 'Stocks'],
  ['government_security', 'Government securities'],
  ['etf', 'ETFs'],
];

const numberFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 10 });
const timeFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

function Price({ value, currency }) {
  if (!Number.isFinite(value)) return <span className="text-sm text-muted">Not reported</span>;

  const label = currency === 'USD' ? `$${numberFormat.format(value)}` : numberFormat.format(value);
  return (
    <span className="font-medium tabular-nums wrap-anywhere">
      {label}
      {currency && currency !== 'USD' && <span className="ml-1 text-xs text-muted">{currency}</span>}
    </span>
  );
}

function Updated({ value }) {
  return value && Number.isFinite(Date.parse(value))
    ? <time dateTime={value}>{timeFormat.format(new Date(value))}</time>
    : <span>Not reported</span>;
}

function QuotesTable({ items }) {
  return (
    <table className="w-full table-fixed border-collapse text-sm sm:text-base">
      <caption className="sr-only">CoinMarketCap prices by real-world asset</caption>
      <thead className="border-y border-rule bg-wash text-xs text-muted sm:text-sm">
        <tr>
          <th scope="col" className="w-[34%] px-3 py-3 text-left font-medium sm:px-6 md:w-[31%]">Asset</th>
          <th scope="col" className="px-3 py-3 text-right font-medium sm:px-6 md:w-[23%]">Tokenized price</th>
          <th scope="col" className="px-3 py-3 text-right font-medium sm:px-6 md:w-[22%]">TradFi price</th>
          <th scope="col" className="hidden w-[24%] px-6 py-3 text-right font-medium md:table-cell">Updated (UTC)</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-rule">
        {items.map((asset) => (
          <tr key={asset.rwaId} className="hover:bg-paper">
            <th scope="row" className="px-3 py-3.5 text-left font-medium wrap-anywhere sm:px-6 sm:py-4">
              {asset.name || asset.symbol || `RWA ${asset.rwaId}`}
              {asset.symbol && asset.name && <span className="mt-0.5 block text-xs font-normal text-muted">{asset.symbol}</span>}
            </th>
            <td className="px-3 py-3.5 text-right sm:px-6 sm:py-4">
              <Price value={asset.tokenizedPrice} currency="USD" />
            </td>
            <td className="px-3 py-3.5 text-right sm:px-6 sm:py-4">
              <Price value={asset.tradfiPrice} currency={asset.tradfiCurrency} />
            </td>
            <td className="hidden px-6 py-3.5 text-right text-sm text-muted tabular-nums md:table-cell">
              <Updated value={asset.lastUpdated} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TraceStep({ title, request, response }) {
  return (
    <div className="min-w-0 space-y-3">
      <h3 className="font-semibold">{title}</h3>
      {request && response ? (
        <>
          <p className="text-sm font-medium text-muted">Request · GET</p>
          <pre className="rounded-md bg-wash p-3 text-xs leading-6 whitespace-pre-wrap wrap-anywhere">{JSON.stringify(request, null, 2)}</pre>
          <p className="text-sm font-medium text-muted">
            {response.truncated ? `Response · First ${numberFormat.format(response.json.length)} characters` : 'Response · JSON'}
          </p>
          <pre
            tabIndex={0}
            aria-label={`${title} response JSON`}
            className="max-h-80 overflow-auto rounded-md bg-wash p-3 text-xs leading-6 whitespace-pre-wrap wrap-anywhere"
          >{response.json}</pre>
        </>
      ) : <p className="text-sm text-muted">No quote request was sent because the asset list was empty.</p>}
    </div>
  );
}

function ApiTrace({ data }) {
  if (!data) {
    return (
      <section className="sheet px-5 py-4 sm:px-6" aria-labelledby="trace-title">
        <h2 id="trace-title" className="font-semibold">API trace</h2>
        <p className="mt-1 text-sm text-muted">Request URLs and response excerpts appear after a successful lookup.</p>
      </section>
    );
  }

  return (
    <details className="sheet">
      <summary className="min-h-11 rounded-lg px-5 py-4 text-base font-semibold text-pine hover:bg-wash sm:px-6">API trace</summary>
      <div className="grid gap-6 border-t border-rule px-5 py-5 sm:px-6 lg:grid-cols-2">
        <TraceStep title="1. Asset list" request={data.rawSampleRequest.list} response={data.rawSampleResponse.list} />
        <TraceStep title="2. Latest quotes" request={data.rawSampleRequest.quotes} response={data.rawSampleResponse.quotes} />
      </div>
    </details>
  );
}

function App() {
  const [request, setRequest] = useState({ type: 'commodity', id: 0 });
  const [settled, setSettled] = useState(null);
  const current = settled?.id === request.id ? settled : null;
  const data = current?.data;
  const pending = current === null;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/rwa?type=${encodeURIComponent(request.type)}`, {
          signal: controller.signal,
        });
        const body = await response.json().catch(() => null);
        if (controller.signal.aborted) return;

        if (!response.ok || !Array.isArray(body?.items) || !body?.rawSampleRequest || !body?.rawSampleResponse) {
          setSettled({
            id: request.id,
            status: response.ok ? null : response.status,
            error: typeof body?.error === 'string' ? body.error : 'The RWA endpoint did not return quote data.',
          });
        } else {
          setSettled({ id: request.id, data: body });
        }
      } catch {
        if (!controller.signal.aborted) {
          setSettled({ id: request.id, error: 'Could not reach the RWA endpoint. Check your connection and refresh the quotes.' });
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [request]);

  return (
    <>
      <a href="#top" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-sheet focus:p-3">Skip to quotes</a>
      <header className="border-b border-rule bg-sheet">
        <div className="wrap flex min-h-16 items-center justify-between gap-3">
          <span className="text-xl font-semibold tracking-[-0.035em]">TruePrice<span className="text-pine"> RWA</span></span>
          <a
            className="inline-flex min-h-11 items-center text-sm font-medium text-pine underline-offset-4 hover:underline"
            href="https://coinmarketcap.com/api/documentation/pro-api-reference/real-world-assets"
          >CoinMarketCap API</a>
        </div>
      </header>

      <main id="top" className="wrap pt-10 pb-12 sm:pt-14 sm:pb-16" tabIndex={-1}>
        <h1 className="text-4xl leading-none font-semibold tracking-[-0.04em] sm:text-5xl">Real-world asset prices</h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
          Compare tokenized prices with their underlying market prices when CoinMarketCap reports both.
        </p>

        <section className="mt-8 sm:mt-10" aria-labelledby="quotes-title">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <fieldset className="min-w-0 max-sm:w-full">
              <legend className="mb-2 text-sm font-medium text-muted">Asset type</legend>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                {assetTypes.map(([value, label]) => (
                  <button
                    type="button"
                    className="filter"
                    aria-pressed={request.type === value}
                    key={value}
                    onClick={() => setRequest((previous) => previous.type === value ? previous : { type: value, id: previous.id + 1 })}
                  >{label}</button>
                ))}
              </div>
            </fieldset>
            <button
              type="button"
              className="button"
              disabled={pending}
              onClick={() => setRequest((previous) => ({ ...previous, id: previous.id + 1 }))}
            >Refresh quotes</button>
          </div>

          <div className="sheet mt-4 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-4 sm:px-6">
              <h2 id="quotes-title" className="text-lg font-semibold tracking-tight">Latest quotes</h2>
              <p role="status" className="text-sm text-muted">
                {pending ? 'Contacting CoinMarketCap…' : data ? `${data.items.length} ${data.items.length === 1 ? 'asset' : 'assets'}` : ''}
              </p>
            </div>

            <div aria-busy={pending}>
              {data?.items.length > 0 && <QuotesTable items={data.items} />}
              {data?.items.length === 0 && (
                <p className="border-t border-rule px-5 py-6 text-muted sm:px-6">CoinMarketCap returned no assets for this type.</p>
              )}
              {current?.error && (
                <div role="alert" className="border-t border-rule bg-error-wash px-5 py-6 text-error-ink sm:px-6">
                  <p className="text-base font-semibold">
                    Quotes unavailable{current.status ? ` · HTTP ${current.status}` : ''}
                  </p>
                  <p className="mt-1 text-sm wrap-anywhere">{current.error}</p>
                </div>
              )}
              {pending && (
                <div className="space-y-4 border-t border-rule px-5 py-6 sm:px-6" aria-hidden="true">
                  <div className="h-3 w-1/3 rounded-sm bg-wash motion-safe:animate-pulse" />
                  <div className="h-3 w-1/4 rounded-sm bg-wash motion-safe:animate-pulse" />
                </div>
              )}
            </div>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted">Up to six assets, in CoinMarketCap’s list order. TradFi prices appear only when provided.</p>
        </section>

        <div className="mt-7">
          <ApiTrace data={data} />
        </div>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
