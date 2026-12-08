import { scene } from 'video-demo/scene';

scene(
  'walkthrough',
  {
    title: 'TruePrice RWA Walkthrough',
    blurb:
      'Compare live tokenized RWA prices, issuer unit differences, budget buying power, category filters, and live refreshes.',
  },
  async ({ actor, page, shot }) => {
    await actor.settle();

    // Opening framing & hook (wide view, no zoom)
    await actor.say(
      'Want to compare live tokenized real-world asset prices, issuer unit differences, and dollar buying power in plain English?'
    );

    await actor.say(
      'Introducing TruePrice. Tokenized gold, silver, and stocks sit across different issuers, and raw tables do not show what your budget actually buys.'
    );

    await actor.say(
      'TruePrice uses CoinMarketCap real-world asset quotes to turn live prices into clear buying-power math.'
    );
    await shot('overview');

    // Preset budget buttons: $50 -> $100 -> $500 -> $1,000
    const budgetBar = page
      .locator('button', { hasText: '$50' })
      .first()
      .locator('xpath=ancestor::*[self::div or self::section][1]');

    await actor.click(page.getByRole('button', { name: '$50', exact: true }));
    await actor.settle();
    await actor.click(page.getByRole('button', { name: '$100', exact: true }));
    await actor.settle();
    await actor.click(page.getByRole('button', { name: '$500', exact: true }));
    await actor.settle();
    await actor.click(page.getByRole('button', { name: '$1,000', exact: true }));
    await actor.settle();

    await actor.spotlight(
      budgetBar,
      'Pick a preset amount or type any custom budget, and TruePrice calculates fractional units across tokenized commodities and stocks.',
      { scale: 1.45, stay: true }
    );
    await shot('preset-budgets');

    // Custom budget entry: 250
    const customInput = page
      .getByPlaceholder(/Enter at least \$0\.01/i)
      .or(page.getByLabel(/Enter at least \$0\.01/i))
      .or(page.locator('input[type="number"], input[inputmode="decimal"]').first());

    await actor.click(customInput);
    await customInput.fill('');
    await actor.type('250');
    await actor.settle();

    await actor.spotlight(
      customInput,
      'Typing a custom amount like two hundred fifty dollars updates every unit calculation right away.',
      { scale: 1.85, stay: false }
    );
    await shot('custom-250');

    // Scroll to show Gold, Silver, Apple Inc., and Alphabet Inc. issuer & unit differences
    await actor.scroll(page.locator('body'), 520, 700);
    await actor.settle();

    const issuerSection = page
      .getByText(/Gold/i)
      .first()
      .locator('xpath=ancestor::*[self::section or self::main or self::div][2]');

    await actor.spotlight(
      issuerSection,
      'When multiple tokenized versions exist for the same asset, TruePrice highlights the lowest unit price and flags where issuer unit representations differ.',
      { scale: 1.35, stay: true }
    );
    await shot('issuers-and-units');

    await actor.unfocus();
    await actor.scroll(page.locator('body'), -520, 600);
    await actor.settle();

    // Category filters: Gold & Metals -> Company Stocks -> All Live Assets
    const goldMetalsBtn = page.getByRole('button', { name: /Gold & Metals/i }).first();
    await actor.click(goldMetalsBtn);
    await actor.settle();
    await actor.spotlight(
      goldMetalsBtn,
      'Filter between Gold and Metals and Company Stocks in one click.',
      { scale: 1.8, stay: true }
    );

    const stocksBtn = page.getByRole('button', { name: /Company Stocks/i }).first();
    await actor.click(stocksBtn);
    await actor.settle();
    await actor.spotlight(
      stocksBtn,
      'Switch over to tokenized company stocks to inspect fractional share buying power.',
      { scale: 1.8, stay: true }
    );
    await shot('company-stocks');

    const allAssetsBtn = page.getByRole('button', { name: /All Live Assets/i }).first();
    await actor.click(allAssetsBtn);
    await actor.settle();

    // Refresh live quotes on demand
    const refreshBtn = page.getByRole('button', { name: /Refresh prices/i }).first();
    await actor.click(refreshBtn);
    await actor.beat(600);
    await actor.settle();

    await actor.spotlight(
      refreshBtn,
      'Return to All Live Assets and refresh live quotes on demand.',
      { scale: 1.9, stay: false }
    );
    await actor.unfocus();
    await shot('refreshed');
  }
);
