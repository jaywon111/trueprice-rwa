import { scene } from 'video-demo/scene';
import type { Locator, Page } from '@playwright/test';

interface BannerOptions {
  kicker: string;
  headline: string;
  subline?: string;
  holdMs?: number;
  fullScreen?: boolean;
}

interface CalloutBadgeOptions {
  label: string;
  detail?: string;
  durationMs?: number;
}

interface ActorLike {
  click: (target: Locator | string) => Promise<void>;
  hover: (target: Locator | string, hold?: number) => Promise<void>;
  type: (text: string, perChar?: number) => Promise<void>;
  focus: (target: Locator | string, options?: Record<string, unknown>) => Promise<void>;
  unfocus: (options?: { ms?: number }) => Promise<void>;
  beat: (ms: number) => Promise<void>;
}

const BANNER_ID = 'tp-scene-banner';
const CALLOUT_ID = 'tp-scene-callout';

async function showBanner(
  page: Page,
  {
    kicker,
    headline,
    subline,
    holdMs = 2000,
    fullScreen = false,
  }: BannerOptions,
): Promise<void> {
  await page.evaluate(
    ({ kicker, headline, subline, fullScreen, bannerId }) => {
      document.getElementById(bannerId)?.remove();

      const el = document.createElement('div');
      el.id = bannerId;

      if (fullScreen) {
        Object.assign(el.style, {
          position: 'fixed',
          inset: '0',
          zIndex: '999999',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '48px',
          background: 'rgba(10, 18, 34, 0.90)',
          backdropFilter: 'blur(10px)',
          color: '#F8FAFC',
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
          textAlign: 'center',
          opacity: '0',
          transform: 'translateY(8px)',
          transition: 'opacity 220ms ease-out, transform 220ms ease-out',
          pointerEvents: 'none',
        });
      } else {
        Object.assign(el.style, {
          position: 'fixed',
          top: '20px',
          right: '24px',
          zIndex: '999999',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          maxWidth: '430px',
          padding: '14px 18px',
          borderRadius: '14px',
          background: 'rgba(10, 18, 34, 0.90)',
          border: '1px solid rgba(251, 191, 36, 0.42)',
          boxShadow: '0 16px 38px rgba(0, 0, 0, 0.36)',
          backdropFilter: 'blur(10px)',
          color: '#F8FAFC',
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
          textAlign: 'left',
          opacity: '0',
          transform: 'translateY(-6px)',
          transition: 'opacity 200ms ease-out, transform 200ms ease-out',
          pointerEvents: 'none',
        });
      }

      const kickerEl = document.createElement('div');
      kickerEl.textContent = kicker;
      Object.assign(kickerEl.style, {
        fontSize: '11px',
        fontWeight: '700',
        letterSpacing: '0.13em',
        textTransform: 'uppercase',
        color: '#FBBF24',
        marginBottom: '6px',
      });

      const headlineEl = document.createElement(fullScreen ? 'h1' : 'div');
      headlineEl.textContent = headline;
      Object.assign(headlineEl.style, {
        fontSize: fullScreen ? '40px' : '18px',
        fontWeight: '800',
        lineHeight: fullScreen ? '1.15' : '1.25',
        letterSpacing: '-0.02em',
        maxWidth: fullScreen ? '800px' : 'none',
        margin: '0',
        color: '#FFFFFF',
      });

      el.appendChild(kickerEl);
      el.appendChild(headlineEl);

      if (subline) {
        const sublineEl = document.createElement('p');
        sublineEl.textContent = subline;
        Object.assign(sublineEl.style, {
          fontSize: fullScreen ? '18px' : '13px',
          fontWeight: '500',
          lineHeight: '1.45',
          maxWidth: fullScreen ? '660px' : 'none',
          margin: fullScreen ? '14px 0 0' : '6px 0 0',
          color: '#CBD5E1',
        });
        el.appendChild(sublineEl);
      }

      document.body.appendChild(el);
      requestAnimationFrame(() => {
        el.style.opacity = '1';
        el.style.transform = 'translateY(0)';
      });
    },
    { kicker, headline, subline, fullScreen, bannerId: BANNER_ID },
  );

  await page.waitForTimeout(holdMs);

  await page.evaluate(
    ({ bannerId }) => {
      const el = document.getElementById(bannerId);
      if (!el) return;
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 220);
    },
    { bannerId: BANNER_ID },
  );

  await page.waitForTimeout(240);
}

async function showActionTag(
  page: Page,
  { label, detail, durationMs = 2000 }: CalloutBadgeOptions,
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
        fontSize: '12px',
        fontWeight: '700',
        color: '#FBBF24',
        letterSpacing: '0.04em',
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
      setTimeout(() => tag.remove(), 180);
    },
    { calloutId: CALLOUT_ID },
  );
}

async function focusSafe(actor: ActorLike, locator: Locator): Promise<boolean> {
  if (!(await locator.isVisible().catch(() => false))) {
    return false;
  }
  await locator.scrollIntoViewIfNeeded().catch(() => {});
  await actor.focus(locator).catch(() => {});
  return true;
}

async function unfocusSafe(actor: ActorLike): Promise<void> {
  await actor.unfocus().catch(() => {});
}

async function hoverIfVisible(
  actor: ActorLike,
  locator: Locator,
  hold = 450,
): Promise<void> {
  if (await locator.isVisible().catch(() => false)) {
    await locator.scrollIntoViewIfNeeded().catch(() => {});
    await actor.hover(locator, hold);
  }
}

async function clickIfVisible(
  actor: ActorLike,
  locator: Locator,
): Promise<boolean> {
  if (!(await locator.isVisible().catch(() => false))) {
    return false;
  }
  await locator.scrollIntoViewIfNeeded().catch(() => {});
  await actor.click(locator);
  return true;
}

scene(
  'walkthrough',
  {
    title: 'TruePrice RWA Desktop Walkthrough',
    blurb: 'Budget calculator, multi-issuer RWA comparisons, live category filters, and Judge Proof verification.',
  },
  async ({ page, actor }) => {
    const a = actor as unknown as ActorLike;

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForLoadState('networkidle');
    await a.beat(700);

    // 1. Short Intro + Full Dashboard Overview
    await showBanner(page, {
      kicker: 'TRUEPRICE RWA · COINMARKETCAP API',
      headline: 'Clear RWA buying power across issuers & wrappers.',
      subline: 'Live CoinMarketCap quotes turned into instant unit math.',
      holdMs: 2500,
      fullScreen: true,
    });

    await showActionTag(page, {
      label: 'LIVE RWA DASHBOARD',
      detail: 'Budget presets, custom spend input, asset cards & filters',
      durationMs: 2400,
    });

    // 2. Budget Calculator & Custom $2,500 Input (with Zoom)
    const spendInput = page.locator('input[type="number"], input[inputmode="numeric"]').first();
    const focusedCalc = await focusSafe(a, spendInput);

    await showBanner(page, {
      kicker: 'BUDGET CALCULATOR',
      headline: 'Tap presets or enter a custom budget',
      subline: 'Watch unit counts recalculate across tokenized RWAs',
      holdMs: 1800,
      fullScreen: false,
    });

    await clickIfVisible(a, page.getByRole('button', { name: '$50', exact: true }));
    await a.beat(1100);

    await clickIfVisible(a, page.getByRole('button', { name: '$500', exact: true }));
    await a.beat(1100);

    await clickIfVisible(a, page.getByRole('button', { name: '$1,000', exact: true }));
    await a.beat(1100);

    if (await spendInput.isVisible().catch(() => false)) {
      await a.click(spendInput);
      await page.keyboard.press('Control+A').catch(() => {});
      await page.keyboard.press('Meta+A').catch(() => {});
      await page.keyboard.press('Backspace').catch(() => {});
      await a.type('2500', 85);
      await showActionTag(page, {
        label: 'CUSTOM BUDGET: $2,500',
        detail: 'Live unit math updates from your typed amount',
        durationMs: 2200,
      });
      await a.beat(1000);
    }

    if (focusedCalc) {
      await unfocusSafe(a);
      await a.beat(500);
    }

    // 3. Multi-Issuer & Token Wrapper Comparisons (with Zoom)
    await showBanner(page, {
      kicker: 'ISSUER & WRAPPER COMPARISON',
      headline: 'Compare wrappers & spot the lowest unit price',
      subline: 'Different issuers & wrappers can represent different underlying amounts',
      holdMs: 2100,
      fullScreen: false,
    });

    await page.evaluate(() => window.scrollBy({ top: 240, behavior: 'smooth' }));
    await a.beat(900);

    const goldTarget = page.getByText(/gold/i).first();
    const zoomedGold = await focusSafe(a, goldTarget);
    await hoverIfVisible(a, goldTarget, 500);
    await showActionTag(page, {
      label: 'GOLD & METALS',
      detail: 'Side-by-side issuer & wrapper unit pricing',
      durationMs: 2100,
    });
    if (zoomedGold) {
      await unfocusSafe(a);
      await a.beat(450);
    }

    const stockTarget = page.getByText(/apple|stock|equit/i).first();
    const zoomedStock = await focusSafe(a, stockTarget);
    await hoverIfVisible(a, stockTarget, 500);
    await showActionTag(page, {
      label: 'TOKENIZED EQUITIES',
      detail: 'Compare wrapper unit costs & implied asset exposure',
      durationMs: 2100,
    });
    if (zoomedStock) {
      await unfocusSafe(a);
      await a.beat(450);
    }

    // 4. Live Category Filters
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await a.beat(800);

    await showBanner(page, {
      kicker: 'LIVE CATEGORY FILTERS',
      headline: 'Filter by active categories with usable quotes',
      holdMs: 1800,
      fullScreen: false,
    });

    await clickIfVisible(a, page.getByRole('button', { name: /Gold|Metals/i }).first());
    await showActionTag(page, {
      label: 'FILTER: GOLD & METALS',
      detail: 'Showing active metals quotes',
      durationMs: 1500,
    });
    await a.beat(900);

    await clickIfVisible(a, page.getByRole('button', { name: /Stocks|Equities/i }).first());
    await showActionTag(page, {
      label: 'FILTER: COMPANY STOCKS',
      detail: 'Showing active stock quotes',
      durationMs: 1500,
    });
    await a.beat(900);

    await clickIfVisible(a, page.getByRole('button', { name: /All/i }).first());
    await showActionTag(page, {
      label: 'FILTER: ALL LIVE ASSETS',
      detail: 'Restoring full live RWA catalog',
      durationMs: 1500,
    });
    await a.beat(900);

    // 5. Judge's Proof Drawer — Expand & Scroll Into View
    await showBanner(page, {
      kicker: "JUDGE'S PROOF",
      headline: 'Inspect live CoinMarketCap RWA API verification',
      subline: 'UTC fetch timestamps, counts, endpoints & sanitized JSON',
      holdMs: 2100,
      fullScreen: false,
    });

    const proofToggle = page.getByRole('button', { name: /Judge's Proof|Proof/i }).first();
    if (await proofToggle.isVisible().catch(() => false)) {
      await proofToggle.scrollIntoViewIfNeeded().catch(() => {});
      await a.click(proofToggle);
      await a.beat(700);
      await page.evaluate(() => window.scrollBy({ top: 280, behavior: 'smooth' }));
      await a.beat(900);
      await focusSafe(a, proofToggle);
      await showActionTag(page, {
        label: "JUDGE'S PROOF EXPANDED",
        detail: 'Server-side CoinMarketCap API key stays protected',
        durationMs: 3200,
      });
      await unfocusSafe(a);
    } else {
      await page.evaluate(() =>
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }),
      );
      await a.beat(1200);
    }

    // 6. Closing Beat
    await showBanner(page, {
      kicker: 'TRUEPRICE RWA',
      headline: 'Verified RWA math. Built on live CoinMarketCap data.',
      subline: 'Clear buying power at a glance',
      holdMs: 2500,
      fullScreen: true,
    });
  },
);
