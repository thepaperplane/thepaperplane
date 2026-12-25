/**
 * Pure tests for the proposal model, the A4 blocks and the PDFs. No database,
 * no network, no messages: only synthetic fixtures.
 *   node --conditions=react-server --import tsx --test scripts/qa/unit.test.mts
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  blankState,
  computeItems,
  issuesFor,
  lineFor,
  previewModel,
  stateFromQuote,
  withLaunch,
} from '@/components/admin/workspace/state';
import { documentBlocks } from '@/lib/quotes/document';
import { FX, FX_CATALOG, FX_TAX_NOTE } from '@/lib/quotes/fixtures';
import { buildItems } from '@/lib/quotes/items';
import { quotePdf } from '@/lib/quotes/pdf';
import { computeTotals, inr, resolveTokens, statement } from '@/lib/quotes/pricing';
import {
  LAUNCH_DEFAULTS,
  LAUNCH_DEFAULTS_VERSION,
  buildProposalModel,
  defaultProposal,
  emptyProposal,
  hasBlockers,
  isWebsiteDevelopment,
  paymentLines,
  readProposal,
  reconcile,
  validateProposal,
  withProposal,
} from '@/lib/quotes/proposal';

const COMBO = { comboMinServices: 3, comboPercent: 0 };
const all = () =>
  [
    ['new website final', FX.newWebsiteFinal()],
    ['new website automated', FX.newWebsiteAutomated()],
    ['non-website', FX.nonWebsite()],
    ['legacy', FX.legacy()],
    ['legacy automated', FX.legacyIndicative()],
    ['legacy accepted', FX.legacyAccepted()],
    ['long', FX.long()],
    ['accepted', FX.accepted()],
  ] as const;
const model = (f: {
  quote: ReturnType<typeof FX.legacy>['quote'];
  doc: ReturnType<typeof FX.legacy>['doc'];
}) =>
  buildProposalModel({
    quote: f.quote,
    catalog: FX_CATALOG,
    doc: f.doc,
    taxNote: FX_TAX_NOTE,
    company: { name: 'x' },
  });

/* ------------------------------------------------------------ launch --- */

test('the launch section is added to website development quotations only', () => {
  assert.equal(isWebsiteDevelopment([{ serviceId: 'landing' }]), true);
  for (const id of ['booking', 'store', 'custom'])
    assert.equal(isWebsiteDevelopment([{ serviceId: id }]), true, id);
  // A care plan, a domain or a Business Profile alone is not a website build.
  for (const id of ['careplan', 'domain', 'storecare', 'gbp', 'gstreg', 'itr', 'brand'])
    assert.equal(isWebsiteDevelopment([{ serviceId: id }]), false, id);
  assert.equal(defaultProposal([{ serviceId: 'landing' }]).scope[0]?.source, 'default:launch');
  assert.equal(defaultProposal([{ serviceId: 'gstreg' }]).scope.length, 0);
  assert.equal(defaultProposal([{ serviceId: 'gstreg' }]).defaultsVersion, null);
});

test('the launch section says everything it must, and promises nothing it must not', () => {
  const t = JSON.stringify(LAUNCH_DEFAULTS[LAUNCH_DEFAULTS_VERSION]).toLowerCase();
  for (const must of [
    'domain',
    'https',
    'desktop',
    'mobile',
    'tablet',
    'links',
    'forms',
    'title',
    'meta',
    'canonical',
    'sitemap',
    'robots',
    'structured data',
    'search console',
    'domain',
    'indexing',
    'monitor',
    'google business profile',
    'ga4',
    'whatsapp',
    'consent',
    'verified',
    'backup',
    'recovery',
    'handover',
    'training',
    '7 days',
    '30 days',
    'maintenance',
    'third-party',
    'authoris',
  ])
    assert.ok(t.includes(must), `missing: ${must}`);
  assert.ok(
    /not guaranteed|not a promise|no guarantee/.test(t),
    'must disclaim ranking and inclusion',
  );
  assert.ok(!/guarantee(s|d)? (top|first|#1|ranking)/.test(t), 'must not guarantee rankings');
  assert.ok(!/will rank|page one|first page of google/.test(t));
});

test('a quotation keeps its own copy of the wording: changing the defaults later does not touch it', () => {
  const doc = defaultProposal([{ serviceId: 'landing' }]);
  const stored = JSON.parse(JSON.stringify(withProposal({}, doc)));
  const before = JSON.stringify(readProposal(stored));
  const tpl = LAUNCH_DEFAULTS[LAUNCH_DEFAULTS_VERSION]!;
  const saved = tpl.rows[0]!.detail;
  tpl.rows[0]!.detail = 'CHANGED LATER';
  try {
    assert.equal(JSON.stringify(readProposal(stored)), before);
    assert.ok(!before.includes('CHANGED LATER'));
  } finally {
    tpl.rows[0]!.detail = saved;
  }
  assert.equal(doc.defaultsVersion, LAUNCH_DEFAULTS_VERSION);
});

test('a legacy quotation has no proposal and gains nothing', () => {
  const f = FX.legacy();
  assert.equal(readProposal(f.quote.answers), null);
  const m = model(f);
  assert.equal(m.hasLaunchSection, false);
  assert.equal(m.scope.length, 0);
  const s = stateFromQuote(f.quote, FX_CATALOG);
  assert.equal(s.legacy, true);
  assert.equal(
    s.state.doc.scope.length,
    0,
    'opening an old quote in the workspace must not add the launch section',
  );
});

/* ----------------------------------------------------- money reconciles --- */

test('every fixture reconciles, and the model total is the existing computeTotals', () => {
  for (const [name, f] of all()) {
    const m = model(f);
    assert.deepEqual(reconcile(m), [], name);
    const t = computeTotals(f.quote.items, Number(f.quote.discount));
    assert.equal(m.total, t.dueNow, `${name}: total`);
    assert.equal(m.subtotal, t.once, `${name}: subtotal`);
    assert.equal(m.recurringTotals.year, t.year, `${name}: yearly`);
    assert.equal(m.recurringTotals.month, t.month, `${name}: monthly`);
    assert.equal(m.total, statement(f.quote, []).grand, `${name}: statement`);
  }
});

test('payment stages always add up to the total exactly, whatever the rounding', () => {
  for (const total of [1, 99, 100, 100001, 43516, 528798, 7]) {
    for (const pct of [
      [33, 33, 34],
      [50, 50],
      [100],
      [25, 25, 25, 25],
      [10, 30, 60],
      [34, 33, 33],
    ]) {
      const rows = pct.map((p, i) => ({ id: String(i), label: `s${i}`, percent: p, when: '' }));
      const out = paymentLines(rows, total);
      assert.equal(
        out.reduce((n, p) => n + p.amount, 0),
        total,
        `${total} ${pct}`,
      );
    }
  }
});

test('automated quotes say "from" everywhere and cannot read as final', () => {
  const m = model(FX.newWebsiteAutomated());
  assert.equal(m.automated, true);
  assert.ok(
    m.oneTime.every((l) => l.amountText.startsWith('from ')),
    'one-time lines',
  );
  assert.ok(
    [...m.amc, ...m.otherRecurring].every((l) => l.amountText.startsWith('from ')),
    'recurring',
  );
  const blocks = documentBlocks(m);
  const text = JSON.stringify(blocks);
  assert.ok(text.includes('automated quotation'));
  assert.ok(text.includes(`from ${inr(m.total)}`));
  assert.ok(text.includes('cannot be accepted'));
  const fin = model(FX.newWebsiteFinal());
  assert.ok(fin.oneTime.every((l) => !l.amountText.startsWith('from ')));
});

test('AMC and third-party recurring items are kept apart from the one-time total', () => {
  const m = model(FX.long());
  assert.equal(m.amc.length, 1);
  assert.equal(m.amc[0]!.name, 'Online Store Care Plan');
  assert.equal(m.thirdParty.length, 1);
  assert.equal(m.thirdParty[0]!.name, 'Managed hosting and monitoring');
  assert.ok(m.oneTime.every((l) => l.period === 'once'));
  assert.equal(m.total, computeTotals(FX.long().quote.items, 10000).dueNow);
});

test('the care plan price in a note follows the live price', () => {
  const cat = FX_CATALOG.map((s) =>
    s.id === 'careplan' ? { ...s, variants: s.variants.map((v) => ({ ...v, price: 15000 })) } : s,
  );
  assert.match(resolveTokens('Care plan {price:careplan} per year', cat), /₹15,000/);
});

/* -------------------------------------------------- the preview is real --- */

test('the console preview builds lines with the same function the server saves with', () => {
  const s = blankState();
  s.lines = [
    lineFor(FX_CATALOG.find((x) => x.id === 'landing')!),
    lineFor(FX_CATALOG.find((x) => x.id === 'careplan')!),
  ];
  s.lines[0]!.unitPrice = 52500;
  const a = computeItems(s.lines, FX_CATALOG);
  const b = buildItems(
    FX_CATALOG,
    [{ serviceId: 'landing', unitPrice: 52500 }, { serviceId: 'careplan' }],
    { allowOverride: true },
  );
  assert.deepEqual(a, b);
  const { model: m } = previewModel(s, FX_CATALOG, COMBO, FX_TAX_NOTE);
  assert.equal(m.total, 52500);
  assert.equal(m.amc[0]!.amount, 5000);
});

test('validation: blockers and warnings', () => {
  const s = blankState();
  assert.ok(
    issuesFor(s, FX_CATALOG, COMBO).some((i) => i.field === 'items' && i.level === 'blocker'),
  );
  s.lines = [lineFor(FX_CATALOG.find((x) => x.id === 'landing')!)];
  s.client.name = 'A';
  s.doc = withLaunch(s.doc);
  s.doc.payment = [{ id: '1', label: 'Advance', percent: 60, when: 'now' }];
  const bad = issuesFor(s, FX_CATALOG, COMBO);
  assert.ok(hasBlockers(bad) && bad.some((i) => i.field === 'payment'), 'payment must total 100');
  s.doc.payment = [
    { id: '1', label: 'Advance', percent: 60, when: 'now' },
    { id: '2', label: 'Launch', percent: 40, when: 'live' },
  ];
  assert.equal(hasBlockers(issuesFor(s, FX_CATALOG, COMBO)), false);
  s.client.email = 'not-an-email';
  assert.ok(issuesFor(s, FX_CATALOG, COMBO).some((i) => i.field === 'email'));
  // A website quotation whose launch section was removed is a warning, not a block.
  s.client.email = '';
  s.doc.scope = [];
  const w = issuesFor(s, FX_CATALOG, COMBO);
  assert.ok(w.some((i) => i.level === 'warning' && i.field === 'scope'));
  assert.equal(hasBlockers(w), false);
  // Names are optional: a link needs nothing else.
  s.client.name = '';
  assert.equal(hasBlockers(issuesFor(s, FX_CATALOG, COMBO)), false);
});

test('validateProposal catches a discount larger than the one-time total', () => {
  const items = buildItems(FX_CATALOG, [{ serviceId: 'landing' }], { allowOverride: true });
  const out = validateProposal({
    name: 'x',
    company: '',
    email: '',
    items,
    kind: 'final',
    doc: emptyProposal(),
    discount: 1e9,
    validDays: 14,
  });
  assert.ok(out.some((i) => i.field === 'discount' && i.level === 'blocker'));
});

/* ---------------------------------------------------- the A4 structure --- */

test('A4 blocks: charges, recurring and payment come first; signatures last', () => {
  for (const [name, f] of all()) {
    const blocks = documentBlocks(model(f));
    const firstBreak = blocks.findIndex((b) => b.t === 'pagebreak');
    const head = blocks.slice(0, firstBreak);
    const ids = head.filter((b) => b.t === 'table').map((b) => (b as { id: string }).id);
    assert.ok(ids.includes('charges'), `${name}: charges on page one`);
    assert.ok(ids.includes('payment'), `${name}: payment on page one`);
    assert.equal(blocks.at(-1)!.t, 'sign', `${name}: signatures last`);
    assert.equal(blocks.filter((b) => b.t === 'sign').length, 1);
  }
  const web = documentBlocks(model(FX.newWebsiteFinal()));
  assert.ok(
    web.some((b) => b.t === 'table' && b.id.startsWith('scope-')),
    'launch table present',
  );
  const legacy = documentBlocks(model(FX.legacy()));
  assert.ok(
    !legacy.some((b) => b.t === 'table' && b.id.startsWith('scope-')),
    'legacy has no launch table',
  );
});

test('signature blocks carry no pre-filled signature and no date', () => {
  const sign = documentBlocks(model(FX.accepted())).find((b) => b.t === 'sign') as Extract<
    ReturnType<typeof documentBlocks>[number],
    { t: 'sign' }
  >;
  assert.deepEqual(Object.keys(sign).sort(), ['acceptance', 'client', 'company', 't']);
  assert.ok(
    sign.acceptance,
    'an online acceptance is stated as recorded, never drawn as a signature',
  );
});

/* ----------------------------------------------------------- real PDFs --- */

const dir = mkdtempSync(path.join(tmpdir(), 'pp-pdf-'));
const pdfText = (file: string, layout = true) =>
  execFileSync('pdftotext', layout ? ['-layout', file, '-'] : [file, '-'], { encoding: 'utf8' });
const pdfInfo = (file: string) => execFileSync('pdfinfo', [file], { encoding: 'utf8' });

test('real PDFs: valid A4, selectable text, correct ₹ totals, page numbers, repeated headers', async () => {
  for (const [name, f] of all()) {
    const { pdf, model: m } = await quotePdf({
      quote: f.quote,
      catalog: FX_CATALOG,
      doc: f.doc,
      taxNote: FX_TAX_NOTE,
      company: { name: 'x' },
    });
    const file = path.join(dir, `${name.replace(/\s+/g, '-')}.pdf`);
    writeFileSync(file, pdf);
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    const info = pdfInfo(file);
    assert.match(info, /Page size:\s+595\.28 x 841\.89 pts \(A4\)/, name);
    const pages = Number(/Pages:\s+(\d+)/.exec(info)![1]);
    const text = pdfText(file);
    const plain = pdfText(file, false);
    // The text is real, not an image.
    assert.ok(plain.includes(f.quote.number), `${name}: number selectable`);
    // The totals are exactly the model's.
    assert.ok(text.includes(inr(m.subtotal)), `${name}: subtotal ${inr(m.subtotal)}`);
    assert.ok(text.includes(inr(m.total)), `${name}: total ${inr(m.total)}`);
    // Page numbers on every page.
    for (let p = 1; p <= pages; p++)
      assert.ok(text.includes(`Page ${p} of ${pages}`), `${name}: page ${p}`);
    // No page is blank.
    for (let p = 1; p <= pages; p++) {
      const pt = execFileSync('pdftotext', ['-f', String(p), '-l', String(p), file, '-'], {
        encoding: 'utf8',
      });
      assert.ok(pt.trim().length > 80, `${name}: page ${p} is not blank`);
    }
    // The last page holds both signature boxes.
    const last = execFileSync(
      'pdftotext',
      ['-f', String(pages), '-l', String(pages), '-layout', file, '-'],
      { encoding: 'utf8' },
    );
    const squeezed = last.replace(/\s+/g, '').toUpperCase(); // letter-spaced captions extract with gaps
    assert.ok(
      ['SIGNATURE', 'NAME', 'DESIGNATION', 'DATE'].every((w) => squeezed.includes(w)),
      `${name}: signature block on last page`,
    );
    assert.ok(squeezed.includes('FORTHEPAPERPLANE'), `${name}: company box`);
    // Payment stages, if any, add up in the file as well.
    if (m.payment.agreed) {
      const sum = m.payment.lines.reduce((n, p) => n + p.amount, 0);
      assert.equal(sum, m.total);
      for (const p of m.payment.lines)
        assert.ok(text.includes(inr(p.amount)), `${name}: ${p.label} ${inr(p.amount)}`);
    }
    if (m.hasLaunchSection) {
      assert.ok(plain.includes('Launch, Search Visibility & Handover'));
      assert.ok(plain.includes('Google Search Console'));
    }
    if (m.automated)
      assert.ok(/Automated|automated/.test(plain) && plain.includes(`from ${inr(m.total)}`));
  }
});

test('real PDFs: a long quotation repeats table headers on every continued page', async () => {
  const f = FX.long();
  const { pdf } = await quotePdf({
    quote: f.quote,
    catalog: FX_CATALOG,
    doc: f.doc,
    taxNote: FX_TAX_NOTE,
    company: { name: 'x' },
  });
  const file = path.join(dir, 'long.pdf');
  writeFileSync(file, pdf);
  const pages = Number(/Pages:\s+(\d+)/.exec(pdfInfo(file))![1]);
  assert.ok(pages >= 8, `long quote is long (${pages} pages)`);
  let continued = 0;
  for (let p = 2; p <= pages; p++) {
    const t = execFileSync('pdftotext', ['-f', String(p), '-l', String(p), '-layout', file, '-'], {
      encoding: 'utf8',
    });
    if (/#\s+WHAT WE WILL DELIVER/.test(t) || /ITEM\s+WHAT WE DO/.test(t)) continued++;
  }
  assert.ok(continued >= 3, `headers repeated on ${continued} continued pages`);
  // Nothing is clipped: every line item's amount appears in the text.
  const m = buildProposalModel({
    quote: f.quote,
    catalog: FX_CATALOG,
    doc: f.doc,
    taxNote: FX_TAX_NOTE,
    company: { name: 'x' },
  });
  const text = pdfText(file);
  for (const l of m.oneTime) assert.ok(text.includes(l.amountText), `line amount ${l.amountText}`);
});

test('a short quotation is not padded: legacy and non-website stay compact', async () => {
  for (const [name, f] of [
    ['legacy', FX.legacy()],
    ['non-website', FX.nonWebsite()],
  ] as const) {
    const { pdf } = await quotePdf({
      quote: f.quote,
      catalog: FX_CATALOG,
      doc: f.doc,
      taxNote: FX_TAX_NOTE,
      company: { name: 'x' },
    });
    const file = path.join(dir, `${name}.pdf`);
    writeFileSync(file, pdf);
    assert.ok(Number(/Pages:\s+(\d+)/.exec(pdfInfo(file))![1]) <= 4, name);
  }
});
