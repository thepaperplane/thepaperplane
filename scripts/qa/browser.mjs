/**
 * Browser checks for the quote workspace and both client styles, on synthetic
 * fixtures only (needs the app running with QUOTE_QA=1; nothing is sent or stored).
 *   QUOTE_QA=1 npx next dev -p 3100 &   then   node scripts/qa/browser.mjs
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.env.BASE ?? 'http://localhost:3100';
const OUT = process.env.OUT ?? 'docs/quote-workspace/screens';
const AXE = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
mkdirSync(OUT, { recursive: true });
const WIDTHS = [360, 390, 768, 1024, 1440];
const results = [];
const ok = (name, pass, detail = '') => {
  results.push({ name, pass: !!pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const browser = await chromium.launch();
const ctx = async (w, h = 900) => {
  const c = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: 1,
    hasTouch: w < 800,
  });
  const p = await c.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on(
    'console',
    (m) =>
      m.type() === 'error' &&
      !/favicon|Failed to load resource|va\.vercel-scripts|googletagmanager|_vercel\/insights/.test(
        m.text(),
      ) &&
      errors.push(m.text()),
  );
  return { c, p, errors };
};
/** Loads a page and gives React a moment to hydrate before anything is clicked. */
async function go(p, url) {
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
  await p.waitForTimeout(700);
}
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
async function axe(p, label, scope) {
  await p.addScriptTag({ content: AXE });
  const r = await p.evaluate(async (scope) => {
    const out = await window.axe.run(scope ? document.querySelector(scope) : document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'],
    });
    return out.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      n: v.nodes.length,
      help: v.help,
      sample: v.nodes[0]?.target?.join(' '),
    }));
  }, scope);
  const bad = r.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  ok(
    `axe · ${label}`,
    bad.length === 0,
    bad.length
      ? JSON.stringify(bad)
      : `${r.length} minor/moderate note(s)${r.length ? ': ' + r.map((v) => v.id).join(', ') : ''}`,
  );
  return r;
}

/* ---------------------------------------------------------- workspace --- */
for (const w of WIDTHS) {
  const { c, p, errors } = await ctx(w, w < 800 ? 800 : 900);
  await go(p, `${BASE}/qa/workspace/blank`);
  ok(`workspace blank loads · ${w}`, await p.getByTestId('workspace').isVisible());
  ok(
    `no horizontal scroll · step 1 · ${w}`,
    (await overflow(p)) <= 1,
    `overflow ${await overflow(p)}px`,
  );
  await p.screenshot({ path: `${OUT}/workspace-1-client-${w}.png`, fullPage: false });

  // step 2: choose a website service → launch section is added by default
  await p.getByRole('button', { name: /Continue/ }).click();
  await p
    .getByRole('checkbox', { name: /Landing page/i })
    .first()
    .click();
  const launchInList =
    (await p.locator('summary', { hasText: 'Launch, Search Visibility & Handover' }).count()) === 1;
  ok(`website service adds the Launch section by default · ${w}`, launchInList);
  ok(
    `no horizontal scroll · step 2 · ${w}`,
    (await overflow(p)) <= 1,
    `overflow ${await overflow(p)}px`,
  );
  await p.screenshot({ path: `${OUT}/workspace-2-scope-${w}.png`, fullPage: false });

  // step 3: price. Change the price; the total follows.
  await p.getByRole('button', { name: /Continue/ }).click();
  const price = p.getByLabel(/Price each/).first();
  await price.fill('52500');
  const totalText = await p.locator('dl').first().innerText();
  ok(
    `editing a price updates the total · ${w}`,
    /52,500/.test(totalText),
    totalText.replace(/\s+/g, ' ').slice(0, 90),
  );
  ok(
    `no horizontal scroll · step 3 · ${w}`,
    (await overflow(p)) <= 1,
    `overflow ${await overflow(p)}px`,
  );
  await p.screenshot({ path: `${OUT}/workspace-3-price-${w}.png`, fullPage: false });

  // payment must total 100
  await p.getByRole('button', { name: 'Add a stage' }).click();
  await p.getByLabel('Stage').first().fill('Advance');
  await p.getByLabel('%', { exact: true }).first().fill('60');
  await p.getByRole('button', { name: /Continue/ }).click();
  const alertText = await p.locator('#main').innerText();
  ok(
    `review flags payment that is not 100% · ${w}`,
    /100/.test(alertText) && /fix/i.test(alertText),
  );
  await p.screenshot({ path: `${OUT}/workspace-4-review-${w}.png`, fullPage: false });

  // preview
  if (w < 1024) {
    await p.getByRole('button', { name: /^Preview$/ }).click();
  }
  const prev = p.getByTestId('preview');
  ok(`live preview shows the total · ${w}`, /52,500/.test(await prev.innerText()));
  await p.getByRole('tab', { name: 'A4 document' }).click();
  const a4 = await prev.innerText();
  ok(
    `A4 preview has scope, payment, signature · ${w}`,
    /scope and charges/i.test(a4) && /payment terms/i.test(a4) && /acceptance/i.test(a4),
  );
  await p.screenshot({ path: `${OUT}/workspace-preview-a4-${w}.png`, fullPage: false });
  ok(
    `no console errors · workspace · ${w}`,
    errors.length === 0,
    errors.join(' | ').replace(/\s+/g, ' ').slice(0, 900),
  );
  if (w === 1440 || w === 390) await axe(p, `workspace review step · ${w}`);
  await c.close();
}

/* ----------------------------------------------- keyboard & validation --- */
{
  const { c, p } = await ctx(1280);
  await go(p, `${BASE}/qa/workspace/blank`);
  await p.keyboard.press('Alt+ArrowRight');
  ok(
    'Alt+→ moves to the next step',
    (await p.locator('[aria-current="step"]').innerText()).includes('Scope'),
  );
  await p.keyboard.press('Alt+ArrowLeft');
  ok('Alt+← moves back', (await p.locator('[aria-current="step"]').innerText()).includes('Client'));
  // Tab reaches the stepper, Enter activates
  await p.getByRole('button', { name: /Price/ }).focus();
  await p.keyboard.press('Enter');
  ok(
    'stepper works from the keyboard',
    (await p.locator('[aria-current="step"]').innerText()).includes('Price'),
  );
  // email validation
  await p
    .getByRole('button', { name: /Client/ })
    .first()
    .click();
  await p.getByLabel('Email').fill('not-an-email');
  ok(
    'email format error shown',
    await p
      .getByText(/does not look right/i)
      .first()
      .isVisible(),
  );
  // A name is enough: link needs nothing else. Save with nothing chosen is refused with a clear reason.
  await p.keyboard.press('Control+s');
  await p.waitForTimeout(400);
  ok(
    'saving with an invalid form is refused with a reason',
    await p.getByTestId('save-error').isVisible(),
  );
  await c.close();
}

/* ---------------------------------------------- new vs non-web vs legacy --- */
{
  const { c, p } = await ctx(1440);
  await go(p, `${BASE}/qa/workspace/newWebsiteFinal`);
  await p.getByRole('button', { name: /Continue/ }).click();
  ok(
    'new website quote: Launch section present',
    (await p.locator('summary', { hasText: 'Launch, Search Visibility & Handover' }).count()) === 1,
  );
  await go(p, `${BASE}/qa/workspace/nonWebsite`);
  await p.getByRole('button', { name: /Continue/ }).click();
  ok(
    'non-website quote: no Launch section',
    (await p.locator('summary', { hasText: 'Launch, Search Visibility & Handover' }).count()) === 0,
  );
  await go(p, `${BASE}/qa/workspace/legacy`);
  ok(
    'legacy quote: says it is untouched and has no Launch section',
    (await p.getByText(/made before the workspace/).isVisible()) &&
      (await p.locator('summary', { hasText: 'Launch, Search Visibility & Handover' }).count()) ===
        0,
  );
  await go(p, `${BASE}/qa/workspace/accepted`);
  ok(
    'accepted quote is locked (read-only form, save disabled)',
    (await p.getByText(/kept exactly as agreed/).isVisible()) &&
      (await p.getByRole('button', { name: 'Save', exact: true }).isDisabled()),
  );
  await p.screenshot({ path: `${OUT}/workspace-accepted-locked.png` });
  await c.close();
}

/* ----------------------------------------------------- client outputs --- */
for (const w of WIDTHS) {
  const { c, p, errors } = await ctx(w);
  for (const [fx, style] of [
    ['newWebsiteFinal', 'web'],
    ['newWebsiteFinal', 'a4'],
    ['newWebsiteAutomated', 'web'],
    ['legacy', 'web'],
    ['long', 'a4'],
  ]) {
    await go(p, `${BASE}/qa/client/${fx}?style=${style}`);
    const ov = await overflow(p);
    ok(
      `client ${fx}/${style}: no page-level horizontal scroll · ${w}`,
      ov <= 1,
      `overflow ${ov}px`,
    );
    if (['newWebsiteFinal', 'long', 'legacy'].includes(fx))
      await p.screenshot({ path: `${OUT}/client-${fx}-${style}-${w}.png`, fullPage: true });
  }
  ok(
    `no console errors · client · ${w}`,
    errors.length === 0,
    errors.join(' | ').replace(/\s+/g, ' ').slice(0, 900),
  );
  await c.close();
}
{
  const { c, p } = await ctx(1280);
  await go(p, `${BASE}/qa/client/newWebsiteFinal?style=web`);
  const text = await p.locator('body').innerText();
  ok(
    'web proposal shows story, launch table, payment terms, price',
    /Launch, Search Visibility/.test(text) && /Payment/i.test(text) && /43,516/.test(text),
  );
  await p
    .getByRole('link', { name: /A4 document/ })
    .first()
    .click();
  await p.waitForLoadState('networkidle');
  ok(
    'switching to the A4 style keeps the same quote (same total)',
    /43,516/.test(await p.locator('body').innerText()),
  );
  await p.waitForFunction(() => document.title.length > 0);
  await axe(p, 'client A4 view');
  await go(p, `${BASE}/qa/client/newWebsiteFinal?style=web`);
  await axe(p, 'client web view');
  await go(p, `${BASE}/qa/client/legacy`);
  ok(
    'legacy client page has no style switch and no Launch section',
    (await p.getByText('Launch, Search Visibility').count()) === 0 &&
      (await p.getByRole('link', { name: /A4 document/ }).count()) === 0,
  );
  await c.close();
}

/* ------------------------------------------------------------- print --- */
{
  const { c, p } = await ctx(1280);
  await go(p, `${BASE}/qa/client/long?style=a4`);
  await p.emulateMedia({ media: 'print' });
  const hidden = await p.evaluate(() =>
    ['.q-shell-header', '.no-print'].map((s) =>
      [...document.querySelectorAll(s)].every((e) => getComputedStyle(e).display === 'none'),
    ),
  );
  ok(
    'print: site header and preview notes are hidden',
    hidden.every(Boolean),
    JSON.stringify(hidden),
  );
  await p.pdf({ path: `${OUT}/print-long-a4.pdf`, format: 'A4', printBackground: true });
  await c.close();
}

await browser.close();
const failed = results.filter((r) => !r.pass);
writeFileSync(`${OUT}/browser-results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
