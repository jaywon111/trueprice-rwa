import { scene } from 'video-demo/scene';
import type { Locator, Page } from '@playwright/test';

interface TextBeatOptions {
  kicker: string;
  headline: string;
  subline?: string;
  holdMs?: number;
  fadeMs?: number;
}

interface CalloutBadgeOptions {
  label: string;
  detail?: string;
  durationMs?: number;
}

const OVERLAY_ID = 'tp-kinetic-overlay';
const CALLOUT_ID = 'tp-kinetic-callout';

async function showTextBeat(
  page: Page,
  {
    kicker,
    headline,
    subline,
    holdMs = 2400,
    fadeMs = 240,
  }: TextBeatOptions,
): Promise<void> {
  await page.evaluate(
    ({ kicker, headline, subline, fadeMs, overlayId }) => {
      document.getElementById(overlayId)?.remove();

      const overlay = document.createElement('div');
      overlay.id = overlayId;
      Object.assign(overlay.style, {
        position: 'fixed',
        inset: '0',
        zIndex: '999999',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '48px',
        background: 'rgba(10, 18, 34, 0.92)',
        backdropFilter: 'blur(12px)',
        color: '#F8FAFC',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        textAlign: 'center',
        opacity: '0',
        transform: 'translateY(10px) scale(0.985)',
        transition: `opacity ${fadeMs}ms cubic-bezier(0.16, 1, 0.3, 1), transform ${fadeMs}ms cubic-bezier(0.16, 1, 0.3, 1)`,
        pointerEvents: 'none',
      });

      const kickerEl = document.createElement('div');
      kickerEl.textContent = kicker;
      Object.assign(kickerEl.style, {
        fontSize: '12px',
        fontWeight: '700',
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        color: '#FBBF24',
        background: 'rgba(245, 158, 11, 0.14)',
        border: '1px solid rgba(245, 158, 11, 0.35)',
        padding: '6px 14px',
        borderRadius: '999px',
        marginBottom: '20px',
      });

      const headlineEl = document.createElement('h1');
      headlineEl.textContent = headline;
      Object.assign(headlineEl.style, {
        fontSize: '42px',
        fontWeight: '800',
        lineHeight: '1.15',
        letterSpacing: '-0.025em',
        maxWidth: '820px',
        margin: '0',
        color: '#FFFFFF',
      });

      overlay.appendChild(kickerEl);
      overlay.appendChild(headlineEl);

      if (subline) {
        const sublineEl = document.createElement('p');
        sublineEl.textContent = subline;
        Object.assign(sublineEl.style, {
          fontSize: '19px',
          fontWeight: '500',
          lineHeight: '1.5',
          maxWidth: '680px',
          margin: '16px 0 0',
          color: '#CBD5E1',
        });
        overlay.appendChild(sublineEl);
      }

      document.body.appendChild(overlay);
      requestAnimationFrame(() => {
        overlay.style.opacity = '1';
        overlay.style.transform = 'translateY(0) scale(1)';
      });
    },
    { kicker, headline, subline, fadeMs, overlayId: OVERLAY_ID },
  );

  await page.waitForTimeout(holdMs);

  await page.evaluate(
    ({ fadeMs, overlayId }) => {
      const overlay = document.getElementById(overlayId);
      if (!overlay) return;
      overlay.style.opacity = '0';
      overlay.style.transform = 'translateY(-8px) scale(0.99)';
      setTimeout(() => overlay.remove(), fadeMs);
    },
    { fadeMs, overlayId: OVERLAY_ID },
  );

  await page.waitForTimeout(fadeMs + 40);
}

async function playBeatSequence(
  page: Page,
  beats: TextBeatOptions[],
  gapMs = 120,
): Promise<void> {
  for (const beat of beats) {
    await showTextBeat(page, beat);
    if (gapMs > 0) {
      await page.waitForTimeout(gapMs);
    }
  }
}

async function showActionTag(
  page: Page,
  { label, detail, durationMs = 2200 }: CalloutBadgeOptions,
): Promise<void> {
  await page.evaluate(
    ({ label, detail, calloutId }) => {
      document.getElementById(calloutId)?.remove();

      const tag = document.createElement('div');
      tag.id = calloutId;
      Object.assign(tag.style, {
        position: 'fixed',
        left: '24px',
        bottom: '24px',
        zIndex: '999998',
        display: 'flex',
        flexDirection: 'column',
        gap: '3px',
        padding: '12px 16px',
        borderRadius: '12px',
        background: 'rgba(10, 18, 34, 0.92)',
        border: '1px solid rgba(245, 158, 11, 0.45)',
        boxShadow: '0 14px 34px rgba(0, 0, 0, 0.35)',
        backdropFilter: 'blur(10px)',
        color: '#F8FAFC',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        opacity: '0',
        transform: 'translateY(8px)',
        transition: 'opacity 180ms ease-out, transform 180ms ease-out',
        pointerEvents: 'none',
      });

      const title = document.createElement('div');
      title.textContent = label;
      Object.assign(title.style, {
        fontSize: '13px',
        fontWeight: '700',
        color: '#FBBF24',
        letterSpacing: '0.02em',
      });
      tag.appendChild(title);

      if (detail) {
        const sub = document.createElement('div');
        sub.textContent = detail;
        Object.assign(sub.style, {
          fontSize: '13px',
          fontWeight: '500',
          color: '#E2E8F0',
        });
        tag.appendChild(sub);
      }

      document.body.appendChild(tag);
      requestAnimationFrame(() => {
        tag.style.opacity = '1';
        tag.style.transform = 'translateY(0)';
      });
    },
    { label, detail, calloutId: CALLOUT_ID },
  );

  await page.waitForTimeout(durationMs);

  await page.evaluate(
    ({ calloutId }) => {
      const tag = document.getElementById(calloutId);
      if (!tag) return;
      tag.style.opacity = '0';
      tag.style.transform = 'translateY(6px)';
      setTimeout(() => tag.remove(), 180);
    },
    { calloutId: CALLOUT_ID },
  );
}

async function hoverIfVisible(
  actor: { hover: (target: Locator, hold?: number) => Promise<void> },
  locator: Locator,
  hold = 400,
): Promise<void> {
  if (await locator.isVisible().catch(() => false)) {
    await actor.hover(locator, hold);
  }
}

async function clickIfVisible(
  actor: { click: (target: Locator) => Promise<void> },
  locator: Locator,
): Promise<void> {
  if (await locator.isVisible().catch(() => false)) {
    await actor.click(locator);
  }
}

scene(
  'walkthrough',
  {
    title: 'TruePrice RWA Desktop Walkthrough',
    blurb: 'Budget calculator, multi-issuer RWA comparisons, live category filters, and Judge Proof verification.',
  },
  async ({ page, actor }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600);

    // 1. Intro & Problem
    await playBeatSequence(page, [
      {
        kicker: 'TRUEPRICE RWA · COINMARKETCAP API',
        headline: 'Tokenized RWAs split prices across issuers & wrappers.',
        subline: 'Raw tables never tell you what your budget actually buys.',
        holdMs: 2800,
      },
      {
        kicker: 'LIVE BUYING POWER',
        headline: 'Turn live CoinMarketCap quotes into clear unit math.',
        holdMs: 2200,
      },
    ]);

    await showActionTag(page, {
      label: 'LIVE RWA DASHBOARD',
      detail: 'Header, budget calculator & live asset comparison cards',
      durationMs: 2500,
    });

    // 2. Budget Calculator & Multi-Issuer Breakdowns
    await showTextBeat(page, {
      kicker: 'BUDGET CALCULATOR',
      headline: 'Tap a preset or type any amount.',
      subline: 'See exact unit counts across live tokenized assets.',
      holdMs: 2500,
    });

    const btn50 = page.getByRole('button', { name: '$50', exact: true });
    await clickIfVisible(actor, btn50);
    await page.waitForTimeout(1000);

    const btn500 = page.getByRole('button', { name: '$500', exact: true });
    await clickIfVisible(actor, btn500);
    await page.waitForTimeout(1000);

    const btn1000 = page.getByRole('button', { name: '$1,000', exact: true });
    await clickIfVisible(actor, btn1000);
    await page.waitForTimeout(1100);

    const spendInput = page.locator('input[type="number"], input[inputmode="numeric"]').first();
    if (await spendInput.isVisible().catch(() => false)) {
      await actor.click(spendInput);
      await spendInput.fill('2500');
      await page.waitForTimeout(1200);
    }

    await showTextBeat(page, {
      kicker: 'ISSUER & TOKEN COMPARISON',
      headline: 'Compare token wrappers & issuers side by side.',
      subline: 'Lowest unit price is highlighted automatically.',
      holdMs: 2500,
    });

    await page.evaluate(() => window.scrollBy({ top: 260, behavior: 'smooth' }));
    await page.waitForTimeout(1000);

    const goldCard = page.getByText(/gold/i).first();
    await hoverIfVisible(actor, goldCard, 500);
    await showActionTag(page, {
      label: 'GOLD & METALS',
      detail: 'Compare wrappers, issuers & lowest unit price',
      durationMs: 1800,
    });

    const appleCard = page.getByText(/apple/i).first();
    await hoverIfVisible(actor, appleCard, 500);
    await showActionTag(page, {
      label: 'COMPANY STOCKS',
      detail: 'Different wrappers can represent different underlying amounts',
      durationMs: 2000,
    });

    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await page.waitForTimeout(800);

    // 3. Live Filters & Resilient Data Handling
    await showTextBeat(page, {
      kicker: 'LIVE CATEGORY FILTERS',
      headline: 'Filter between live categories.',
      subline: 'Only categories with usable quotes are shown.',
      holdMs: 2400,
    });

    const goldFilter = page.getByRole('button', { name: /Gold|Metals/i }).first();
    await clickIfVisible(actor, goldFilter);
    await page.waitForTimeout(1800);

    const stocksFilter = page.getByRole('button', { name: /Stocks|Equities/i }).first();
    await clickIfVisible(actor, stocksFilter);
    await page.waitForTimeout(1800);

    const allFilter = page.getByRole('button', { name: /All/i }).first();
    await clickIfVisible(actor, allFilter);
    await page.waitForTimeout(1400);

    // 4. Judge's Proof Drawer — Live CMC API Verification
    await showTextBeat(page, {
      kicker: "JUDGE'S PROOF DRAWER",
      headline: 'Inspect live CoinMarketCap RWA API calls.',
      subline: 'UTC fetch time, counts, URLs & sanitized JSON—API key stays on server.',
      holdMs: 2800,
    });

    await page.evaluate(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }),
    );
    await page.waitForTimeout(1000);

    const judgesProofToggle = page.getByRole('button', { name: /Judge's Proof|Proof/i }).first();
    await clickIfVisible(actor, judgesProofToggle);
    await page.waitForTimeout(800);

    await page.evaluate(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }),
    );
    await showActionTag(page, {
      label: 'VERIFIED CMC ENDPOINTS',
      detail: 'Server-side API key stays protected',
      durationMs: 3600,
    });

    await showTextBeat(page, {
      kicker: 'TRUEPRICE RWA',
      headline: 'Clear RWA buying power. Verified live data.',
      subline: 'Powered by CoinMarketCap RWA API',
      holdMs: 2500,
    });
  },
);
