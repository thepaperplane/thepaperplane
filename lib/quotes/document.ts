/**
 * The A4 quotation as an ordered list of blocks. The on-screen document, the
 * printed copy and the downloadable PDF all render this one list, so the three
 * can differ in how they draw but never in what they say.
 *
 * Page one carries the compact scope-and-pricing table, the recurring items
 * and the payment terms. Everything after it is the complete scope, stages,
 * dependencies, exclusions and approved terms, and the last page is the
 * signature page.
 */
import { inr } from './pricing';
import type { Line, ProposalModel } from './proposal';

export type Col = { key: string; label: string; w: number; align?: 'left' | 'right' | 'center' };
export type TableRow = {
  cells: Record<string, string>;
  /** `total` rows are drawn heavier; `group` rows span the table as a caption. */
  kind?: 'row' | 'total' | 'sub' | 'group';
};

export type DocBlock =
  | { t: 'h1'; text: string }
  | { t: 'h2'; text: string }
  | { t: 'p'; text: string; muted?: boolean }
  | { t: 'ul'; items: string[] }
  | { t: 'table'; id: string; caption?: string; cols: Col[]; rows: TableRow[]; note?: string }
  | { t: 'kv'; rows: [string, string][] }
  | { t: 'pagebreak' }
  | {
      t: 'sign';
      client: { name: string; designation: string };
      company: { name: string; designation: string };
      acceptance: string | null;
    };

/** Item names that fit, then "+ n more", so a summary never stops mid-word. */
function summarise(names: string[], max: number): string {
  let out = '';
  let used = 0;
  for (const n of names) {
    const next = out ? `${out} · ${n}` : n;
    if (next.length > max && used > 0) break;
    out = next;
    used++;
  }
  const rest = names.length - used;
  return rest > 0 ? `${out} · + ${rest} more (full detail overleaf)` : out;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function documentBlocks(m: ProposalModel): DocBlock[] {
  const b: DocBlock[] = [];

  /* ---------- page one: scope and charges ---------- */
  b.push({ t: 'h1', text: m.title });
  b.push({
    t: 'p',
    muted: true,
    text: m.automated
      ? 'This is an automated quotation. Every amount is a starting price, not a fixed offer. The final quotation carries the actual amounts we agree with you.'
      : 'These are the actual amounts we have discussed and agreed with you.',
  });

  const rows: TableRow[] = [];
  m.oneTime.forEach((l, idx) => {
    rows.push({
      cells: {
        n: String(idx + 1),
        what: l.name,
        incl: l.summary,
        qty: l.qtyText,
        amount: l.amountText,
      },
    });
  });
  // Team-written sections that are part of the fee (for example the launch section)
  // appear as one compact line each; the full text follows on later pages.
  for (const s of m.scope) {
    rows.push({
      cells: {
        n: '',
        what: s.title,
        incl: summarise(
          s.rows.map((r) => r.item),
          150,
        ),
        qty: `${s.rows.length} items`,
        amount: 'Included',
      },
    });
  }
  const label = m.automated ? 'one-time starting total' : 'one-time total';
  rows.push({ kind: 'sub', cells: { what: 'Subtotal (one-time)', amount: inr(m.subtotal) } });
  if (m.discount > 0)
    rows.push({ kind: 'sub', cells: { what: 'Discount', amount: `− ${inr(m.discount)}` } });
  rows.push({
    kind: 'total',
    cells: {
      what: `Development ${label}`,
      amount: m.automated ? `from ${inr(m.total)}` : inr(m.total),
    },
  });
  b.push({
    t: 'table',
    id: 'charges',
    caption: 'Scope and charges',
    cols: [
      { key: 'n', label: '#', w: 0.05 },
      { key: 'what', label: 'What we will deliver', w: 0.3 },
      { key: 'incl', label: 'Inclusion', w: 0.31 },
      { key: 'qty', label: 'Qty', w: 0.1, align: 'center' },
      { key: 'amount', label: m.automated ? 'Starting charge' : 'Charge', w: 0.24, align: 'right' },
    ],
    rows,
    note: m.gov.lines.length
      ? `Government fees and third-party charges are not included. ${
          m.gov.atActual
            ? `${m.gov.atActual} are at actual cost and confirmed before we file. `
            : ''
        }See “Government fees” below.`
      : undefined,
  });

  const rec = [...m.amc, ...m.thirdParty, ...m.otherRecurring];
  if (rec.length) {
    const recRows: TableRow[] = [];
    const group = (title: string, ls: Line[]) => {
      if (!ls.length) return;
      recRows.push({ kind: 'group', cells: { what: title } });
      for (const l of ls)
        recRows.push({
          cells: {
            what: l.name,
            incl: clip(l.detail, 120),
            amount: l.amountText,
          },
        });
    };
    group('Annual maintenance (AMC) — separate from the one-time total', m.amc);
    group('Third-party costs — separate from the one-time total', m.thirdParty);
    group('Other recurring charges — separate from the one-time total', m.otherRecurring);
    b.push({
      t: 'table',
      id: 'recurring',
      caption: 'Recurring items',
      cols: [
        { key: 'what', label: 'Item', w: 0.34 },
        { key: 'incl', label: 'What it covers', w: 0.4 },
        {
          key: 'amount',
          label: m.automated ? 'Starting charge' : 'Charge',
          w: 0.26,
          align: 'right',
        },
      ],
      rows: recRows,
    });
  }

  b.push({
    t: 'table',
    id: 'payment',
    caption: 'Payment terms',
    cols: m.payment.agreed
      ? [
          { key: 'label', label: 'Stage', w: 0.34 },
          { key: 'when', label: 'When', w: 0.34 },
          { key: 'pct', label: '%', w: 0.08, align: 'right' },
          { key: 'amount', label: 'Amount', w: 0.24, align: 'right' },
        ]
      : [{ key: 'label', label: 'Terms', w: 1 }],
    rows: m.payment.agreed
      ? [
          ...m.payment.lines.map((p): TableRow => ({
            cells: { label: p.label, when: p.when, pct: `${p.percent}%`, amount: inr(p.amount) },
          })),
          { kind: 'total', cells: { label: 'Total', when: '', pct: '100%', amount: inr(m.total) } },
        ]
      : [
          {
            cells: {
              label: m.automated
                ? 'Payment terms are set out in the final quotation.'
                : 'Payment terms to be confirmed in writing before work begins.',
            },
          },
        ],
    note: m.payment.note || undefined,
  });

  /* ---------- later pages: the complete scope ---------- */
  b.push({ t: 'pagebreak' });
  b.push({ t: 'h1', text: 'Scope of work' });
  for (const d of m.deliverables) {
    b.push({ t: 'h2', text: d.service });
    b.push({ t: 'ul', items: d.points });
  }
  for (const s of m.scope) {
    b.push({ t: 'h2', text: s.title });
    if (s.intro) b.push({ t: 'p', text: s.intro });
    const hasNotes = s.rows.some((r) => r.note);
    b.push({
      t: 'table',
      id: `scope-${s.id}`,
      cols: hasNotes
        ? [
            { key: 'item', label: 'Item', w: 0.22 },
            { key: 'detail', label: 'What we do', w: 0.46 },
            { key: 'note', label: 'Dependency and limits', w: 0.32 },
          ]
        : [
            { key: 'item', label: 'Item', w: 0.28 },
            { key: 'detail', label: 'What we do', w: 0.72 },
          ],
      rows: s.rows.map((r) => ({ cells: { item: r.item, detail: r.detail, note: r.note ?? '' } })),
    });
  }

  if (m.stages.length || m.milestones.length) {
    b.push({ t: 'h1', text: 'Project stages and milestones' });
    if (m.milestones.length)
      b.push({
        t: 'table',
        id: 'milestones',
        cols: [
          { key: 'title', label: 'Milestone', w: 0.34 },
          { key: 'timing', label: 'Timing', w: 0.2 },
          { key: 'detail', label: 'Detail', w: 0.46 },
        ],
        rows: m.milestones.map((x) => ({
          cells: { title: x.title, timing: x.timing, detail: x.detail ?? '' },
        })),
      });
    for (const s of m.stages) {
      b.push({ t: 'h2', text: `How ${s.service} works` });
      b.push({ t: 'ul', items: s.steps.map((x) => `${x.t}. ${x.d}`) });
    }
  }
  if (m.timing) {
    b.push({ t: 'h2', text: 'Timing' });
    b.push({ t: 'p', text: m.timing });
  }

  if (m.dependencies.length) {
    b.push({ t: 'h1', text: 'What we need from you' });
    for (const d of m.dependencies) {
      if (d.service) b.push({ t: 'h2', text: d.service });
      b.push({ t: 'ul', items: d.points });
    }
  }

  b.push({ t: 'h1', text: 'Exclusions' });
  b.push({ t: 'ul', items: m.exclusions });

  if (m.gov.lines.length) {
    b.push({ t: 'h2', text: 'Government fees' });
    b.push({
      t: 'table',
      id: 'gov',
      cols: [
        { key: 'for', label: 'For', w: 0.34 },
        { key: 'label', label: 'Charge', w: 0.4 },
        { key: 'amount', label: 'Amount', w: 0.26, align: 'right' },
      ],
      rows: m.gov.lines.map((g) => ({
        cells: {
          for: g.for,
          label: g.label,
          amount:
            g.amount === null
              ? 'At actual'
              : `${inr(g.amount)}${g.per === 'year' ? ' per year' : g.per === 'month' ? ' per month' : ''}`,
        },
      })),
      note: 'Paid at actual cost to the authority or third party. Not part of our fee.',
    });
  }

  if (m.maintenance) {
    b.push({ t: 'h1', text: 'Maintenance' });
    b.push({ t: 'p', text: m.maintenance });
  }

  b.push({ t: 'h1', text: 'Payment, validity and terms' });
  b.push({
    t: 'kv',
    rows: [
      ['Quotation number', `${m.number}${m.revision > 1 ? ` · revision ${m.revision}` : ''}`],
      ['Issued', m.issuedOn],
      ['Valid until', m.validUntil],
    ],
  });
  b.push({ t: 'ul', items: m.terms });

  /* ---------- the last page ---------- */
  b.push({ t: 'pagebreak' });
  b.push({ t: 'h1', text: 'Acceptance' });
  b.push({
    t: 'p',
    text: m.automated
      ? 'This automated quotation cannot be accepted. A final quotation is issued once we have confirmed the scope and amounts with you.'
      : `To accept this quotation, sign below and return a copy, or accept it online from the private link we sent you. Quotation ${m.number}.`,
  });
  b.push({
    t: 'sign',
    client: m.signatories.client,
    company: m.signatories.company,
    acceptance: m.acceptance
      ? `Online acceptance recorded: ${m.acceptance.by}, ${m.acceptance.on}.`
      : null,
  });
  return b;
}
