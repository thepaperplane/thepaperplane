/**
 * Old quotations must look and read exactly as they did before the workspace.
 * Renders the same synthetic old quotation on `main` (port 3101) and on this branch (port 3100),
 * compares the server-rendered page text and structure, and screenshots both.
 */
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = 'docs/quote-workspace/screens';
mkdirSync(OUT, { recursive: true });
const norm = (h) =>
  h
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<link[^>]*>/g, '')
    .replace(
      /\s(id|for|aria-labelledby|aria-describedby|aria-controls|data-sentry[^=]*)="[^"]*"/g,
      '',
    )
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/\s+/g, ' ')
    .replace(/_next\/static\/[^"')]+/g, '_next/static/X')
    .trim();
const b = await chromium.launch();
let failed = 0;
for (const fx of ['legacy', 'legacyIndicative', 'legacyAccepted']) {
  const out = {};
  for (const [side, url] of [
    ['main', `http://localhost:3101/qa/legacy?fx=${fx}`],
    ['branch', `http://localhost:3100/qa/client/${fx}`],
  ]) {
    const p = await (await b.newContext({ viewport: { width: 390, height: 900 } })).newPage();
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForTimeout(900);
    out[side] = {
      html: norm(await p.locator('.q-shell').evaluate((e) => e.outerHTML)),
      text: await p.locator('.q-shell').innerText(),
    };
    await p.screenshot({ path: `${OUT}/legacy-${fx}-${side}.png`, fullPage: true });
  }
  const same = out.main.html === out.branch.html;
  const sameText = out.main.text === out.branch.text;
  if (!same) failed++;
  console.log(
    `${same ? 'PASS' : 'FAIL'}  old quotation "${fx}": markup identical on main and branch (${out.main.html.length} chars)`,
  );
  console.log(`${sameText ? 'PASS' : 'FAIL'}  old quotation "${fx}": visible text identical`);
  if (!same) {
    let i = 0;
    while (out.main.html[i] === out.branch.html[i]) i++;
    console.log(
      '  first difference at',
      i,
      '\n  main  :',
      out.main.html.slice(i - 80, i + 200),
      '\n  branch:',
      out.branch.html.slice(i - 80, i + 200),
    );
  }
  writeFileSync(
    `${OUT}/legacy-${fx}-diff.json`,
    JSON.stringify({ identicalMarkup: same, identicalText: sameText }),
  );
}
await b.close();
process.exit(failed ? 1 : 0);
