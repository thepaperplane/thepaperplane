/**
 * The proposal: one canonical, versioned description of a quotation that every
 * output reads — the console's live preview, the interactive web proposal, the
 * A4 document, the printed copy and the downloadable PDF.
 *
 * Money is never stored here. Every amount comes from the quote row itself
 * (`items`, `discount`) through the existing `computeTotals`, so there is one
 * place a price lives and no output can drift from another. What this module
 * adds is the words around the numbers (story, scope, milestones, payment
 * terms, dependencies) and the rules that turn both into one document.
 *
 * No server-only imports: the console builder, the pages and the PDF route all
 * import this file.
 */
import { computeTotals, dateIN, govTotals, inr, isFinal, resolveTokens } from './pricing';
import type { CatalogService, Period, QuoteAddonRow, QuoteItem, QuoteRow } from './types';

export const PROPOSAL_SCHEMA = 1;

/**
 * The version of the wording we add by default to a new website quotation. A
 * quotation keeps its own copy of the text it was created with, so changing
 * the defaults below (and bumping this) never alters a quotation already made.
 */
export const LAUNCH_DEFAULTS_VERSION = '2026.12';

export type OutputStyle = 'web' | 'a4';

export type ScopeRow = { id: string; item: string; detail: string; note?: string };
export type ScopeSection = {
  id: string;
  title: string;
  intro?: string;
  rows: ScopeRow[];
  /** Where the section came from: a versioned default, or written by the team. */
  source: 'default:launch' | 'team';
  version?: string;
};
export type Milestone = { id: string; title: string; timing: string; detail?: string };
export type PaymentRow = { id: string; label: string; percent: number; when: string };
export type Party = { name: string; designation: string };
export type HistoryEntry = { rev: number; at: string; by: string; what: string };

export type ProposalDoc = {
  schema: typeof PROPOSAL_SCHEMA;
  /** Which output the client opens first. Both are always available. */
  output: OutputStyle;
  /** The version of the default wording this quotation was created with; null if none was added. */
  defaultsVersion: string | null;
  title: string;
  story: string;
  goals: string[];
  scope: ScopeSection[];
  milestones: Milestone[];
  payment: PaymentRow[];
  paymentNote: string;
  dependencies: string[];
  exclusions: string[];
  timing: string;
  maintenance: string;
  signatories: { client: Party; company: Party };
  history: HistoryEntry[];
};

/* ------------------------------------------------------- the launch section */

type LaunchTemplate = { title: string; intro: string; rows: Omit<ScopeRow, 'id'>[] };

/**
 * Launch, Search Visibility & Handover — added to every new website
 * development quotation, and fully editable on it. Each version is frozen: a
 * wording change is a new version, never an edit to an old one.
 */
export const LAUNCH_DEFAULTS: Record<string, LaunchTemplate> = {
  '2026.12': {
    title: 'Launch, Search Visibility & Handover',
    intro:
      'What we do to take the website live, make it easy for search engines to understand, and hand it over to you in good order. Items marked as needing your authorisation are set up in accounts you own.',
    rows: [
      {
        item: 'Live domain and HTTPS',
        detail:
          'The website goes live on your domain over a secure (HTTPS) connection, and we confirm the certificate and the redirects from the www and non-www addresses.',
        note: 'Needs: access to your domain registrar or DNS, or your approval for us to arrange them.',
      },
      {
        item: 'Desktop, mobile and tablet checks',
        detail:
          'Every page is checked on desktop, mobile and tablet screen sizes for layout, readability and navigation before and after going live.',
      },
      {
        item: 'Links and forms',
        detail:
          'Every link and button is followed, and each enquiry or contact form is tested end to end so that messages reach the inbox you name.',
        note: 'Needs: the email address or inbox that should receive enquiries.',
      },
      {
        item: 'Technical SEO set-up',
        detail:
          'A page title, meta description and canonical address for each page, an XML sitemap, a robots file and structured data suited to your pages and business.',
        note: 'This prepares the site for search engines. It is not a promise of rankings.',
      },
      {
        item: 'Google Search Console',
        detail:
          'Your domain is verified in a Search Console account that you own, the sitemap is submitted, indexing is requested for the key pages, and we monitor the early results.',
        note: 'Needs: a Google account that you own and authorise. Google decides what is indexed and when; inclusion and rankings are not guaranteed.',
      },
      {
        item: 'Google Business Profile website link',
        detail:
          'Where your business is eligible and you authorise it, your website address is added to your existing Google Business Profile, and we check the profile’s factual details (name, address, phone, hours, category) against what you give us.',
        note: 'Needs: manager access to your profile, or your own update. Google’s eligibility and verification rules apply.',
      },
      {
        item: 'Google Analytics 4 and enquiry tracking',
        detail:
          'GA4 is set up in an account you own, with call, WhatsApp and enquiry events where they apply to your site. Tracking starts only with a consent notice where one is required, and each event is tested before we call it done.',
        note: 'Needs: your authorisation of the GA4 property. Visitor data stays in your account.',
      },
      {
        item: 'Secure admin access and backup',
        detail:
          'Administrator accounts use strong, individual credentials with access given only to named people, and a backup and recovery arrangement is set up for the website.',
      },
      {
        item: 'Handover documentation and training',
        detail:
          'You receive a short written handover (where the site, domain and accounts live, and how to make common updates) and a training session on updating it.',
      },
      {
        item: '7-day and 30-day post-launch review',
        detail:
          'We review the website 7 days and 30 days after launch: forms, tracking, indexing status and any defect in what we delivered, and we fix what is not working as agreed.',
        note: 'Within the engagement as agreed. Ongoing maintenance and third-party costs are separate.',
      },
    ],
  },
};

/** Clauses that go with the launch section: what we need from the client, and what is separate. */
export const LAUNCH_DEPENDENCIES: Record<string, string[]> = {
  '2026.12': [
    'Timely access to your domain, Google accounts and business listings, and your authorisation to act in them. Delays in access move the launch date.',
    'Page copy and images are supplied or approved by you. For regulated professions, the wording of your pages must follow your professional body’s advertising rules and is your responsibility to approve.',
    'Visitor and enquiry data stays in accounts you own. We do not publish client names, case details or personal information without your written permission.',
  ],
};
export const LAUNCH_EXCLUSIONS: Record<string, string[]> = {
  '2026.12': [
    'Search ranking, traffic, indexing or business-listing outcomes. These depend on Google and on factors outside our control.',
    'Ongoing maintenance and third-party costs (domain and hosting renewals, paid tools, advertising). These are quoted separately.',
  ],
};

/* -------------------------------------------------------------- defaults ---- */

/** Services whose quotation is for building a website. Care plans and domains alone are not. */
export const WEBSITE_DEVELOPMENT = new Set(['landing', 'booking', 'store', 'custom']);

export const isWebsiteDevelopment = (items: Pick<QuoteItem, 'serviceId'>[]) =>
  items.some((i) => i.serviceId && WEBSITE_DEVELOPMENT.has(i.serviceId));

const rid = (() => {
  let n = 0;
  return (p: string) => `${p}${(++n).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
})();

export function launchSection(version = LAUNCH_DEFAULTS_VERSION): ScopeSection {
  const t = LAUNCH_DEFAULTS[version]!;
  return {
    id: rid('s'),
    title: t.title,
    intro: t.intro,
    rows: t.rows.map((r) => ({ id: rid('r'), ...r })),
    source: 'default:launch',
    version,
  };
}

export function emptyProposal(): ProposalDoc {
  return {
    schema: PROPOSAL_SCHEMA,
    output: 'web',
    defaultsVersion: null,
    title: '',
    story: '',
    goals: [],
    scope: [],
    milestones: [],
    payment: [],
    paymentNote: '',
    dependencies: [],
    exclusions: [],
    timing: '',
    maintenance: '',
    signatories: {
      client: { name: '', designation: '' },
      company: { name: '', designation: '' },
    },
    history: [],
  };
}

/**
 * The proposal a NEW quotation starts with. A website development quotation
 * gets the launch section, its dependencies and exclusions; any other
 * quotation starts empty — its scope is drawn from the catalogue, as before.
 */
export function defaultProposal(items: Pick<QuoteItem, 'serviceId'>[]): ProposalDoc {
  const doc = emptyProposal();
  if (isWebsiteDevelopment(items)) {
    const v = LAUNCH_DEFAULTS_VERSION;
    doc.defaultsVersion = v;
    doc.scope = [launchSection(v)];
    doc.dependencies = [...(LAUNCH_DEPENDENCIES[v] ?? [])];
    doc.exclusions = [...(LAUNCH_EXCLUSIONS[v] ?? [])];
  }
  return doc;
}

/* ---------------------------------------------------------- persistence ---- */

/** The proposal lives inside the quote's `answers` object, under one reserved key. */
export const PROPOSAL_KEY = '_proposal';

export function readProposal(
  answers: Record<string, unknown> | null | undefined,
): ProposalDoc | null {
  const raw = answers?.[PROPOSAL_KEY];
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<ProposalDoc>;
  if (d.schema !== PROPOSAL_SCHEMA) return null;
  return { ...emptyProposal(), ...d, schema: PROPOSAL_SCHEMA } as ProposalDoc;
}

export function withProposal(
  answers: Record<string, unknown> | null | undefined,
  doc: ProposalDoc,
): Record<string, unknown> {
  return { ...(answers ?? {}), [PROPOSAL_KEY]: doc };
}

/** Answers as the team should see them: without the reserved proposal key. */
export function visibleAnswers(answers: Record<string, unknown> | null | undefined) {
  const { [PROPOSAL_KEY]: _p, ...rest } = answers ?? {};
  void _p;
  return rest;
}

/* ------------------------------------------------------------- the model ---- */

export type Line = {
  key: string;
  name: string;
  detail: string;
  /** One line on what the line is, for the compact first-page table. */
  summary: string;
  qtyText: string;
  rateText: string;
  amountText: string;
  amount: number;
  period: Period;
  group: 'onetime' | 'amc' | 'thirdparty' | 'recurring';
};

export type PaymentLine = { label: string; when: string; percent: number; amount: number };

export type ProposalModel = {
  final: boolean;
  automated: boolean;
  docLabel: string;
  number: string;
  revision: number;
  issuedOn: string;
  validUntil: string;
  status: QuoteRow['status'];
  preparedFor: { name: string; company: string | null };
  title: string;
  story: string;
  goals: string[];
  /** Every one-time line, in order. */
  oneTime: Line[];
  /** Annual or monthly maintenance (AMC). */
  amc: Line[];
  /** Third-party recurring costs we pass on. */
  thirdParty: Line[];
  /** Any other recurring line. */
  otherRecurring: Line[];
  subtotal: number;
  discount: number;
  total: number;
  recurringTotals: { month: number; year: number };
  gov: ReturnType<typeof govTotals>;
  /** What we will deliver, from the catalogue and from the team's own sections. */
  deliverables: { service: string; points: string[] }[];
  scope: ScopeSection[];
  stages: { service: string; steps: { t: string; d: string }[] }[];
  milestones: Milestone[];
  payment: { lines: PaymentLine[]; note: string; agreed: boolean; reconciles: boolean };
  dependencies: { service: string | null; points: string[] }[];
  exclusions: string[];
  timing: string;
  maintenance: string;
  /** Terms already in use on every Paper Plane quotation, shown as written. */
  terms: string[];
  signatories: ProposalDoc['signatories'];
  acceptance: { by: string; on: string } | null;
  approvedOn: string | null;
  defaultsVersion: string | null;
  hasLaunchSection: boolean;
};

const AMC_SERVICES = new Set(['careplan', 'storecare']);
const THIRD_PARTY_SERVICES = new Set(['domain']);

export function groupOf(i: QuoteItem): Line['group'] {
  if (i.period === 'once') return 'onetime';
  if (i.tag === 'amc') return 'amc';
  if (i.tag === 'thirdparty') return 'thirdparty';
  if (i.serviceId && AMC_SERVICES.has(i.serviceId)) return 'amc';
  if (i.serviceId && THIRD_PARTY_SERVICES.has(i.serviceId)) return 'thirdparty';
  return 'recurring';
}

const perWord = (p: Period) => (p === 'month' ? 'per month' : p === 'year' ? 'per year' : '');

function toLine(i: QuoteItem, final: boolean, catalog: CatalogService[], all: QuoteItem[]): Line {
  const from = final ? '' : 'from ';
  const per = perWord(i.period);
  const ranged = i.range && !final && i.range.max > i.range.min;
  const rate = ranged
    ? `${inr(i.range!.min)} – ${inr(i.range!.max)}`
    : `${from}${inr(i.unitPrice)}`;
  const amount = ranged ? `${inr(i.range!.min)} – ${inr(i.range!.max)}` : `${from}${inr(i.amount)}`;
  const note = resolveTokens(i.note, catalog, all);
  const svc = i.serviceId ? catalog.find((s) => s.id === i.serviceId) : undefined;
  return {
    key: i.key,
    summary: svc?.line ?? (i.kind === 'custom' ? (i.note ?? '') : ''),
    name: i.label ? `${i.name} — ${i.label}` : i.name,
    detail: [i.value ?? '', note].filter(Boolean).join(' '),
    qtyText: i.qty > 1 ? `${i.qty}${i.unit ? ` ${i.unit.replace(/^per\s+/i, '')}` : ''}` : '1',
    rateText: per ? `${rate} ${per}` : rate,
    amountText: per ? `${amount} ${per}` : amount,
    amount: i.amount,
    period: i.period,
    group: groupOf(i),
  };
}

/** Payment rows → rupee amounts that always add up to the total exactly. */
export function paymentLines(rows: PaymentRow[], total: number): PaymentLine[] {
  let used = 0;
  return rows.map((r, idx) => {
    const last = idx === rows.length - 1;
    const amount = last
      ? Math.round(total) - used
      : Math.round((Math.round(total) * Math.max(0, r.percent)) / 100);
    used += amount;
    return { label: r.label, when: r.when, percent: r.percent, amount };
  });
}

export const TERMS_VALIDITY = (until: string) => `This quotation is valid until ${dateIN(until)}.`;

export type ModelInput = {
  quote: QuoteRow;
  catalog: CatalogService[];
  doc: ProposalDoc | null;
  addons?: QuoteAddonRow[];
  taxNote: string;
  company: { name: string };
};

export function buildProposalModel(input: ModelInput): ProposalModel {
  const { quote: q, catalog, taxNote } = input;
  const doc = input.doc ?? emptyProposal();
  const final = isFinal(q);
  const lines = q.items.map((i) => toLine(i, final, catalog, q.items));
  const t = computeTotals(q.items, Number(q.discount));
  const byId = new Map(catalog.map((s) => [s.id, s]));

  const deliverables: ProposalModel['deliverables'] = [];
  const stages: ProposalModel['stages'] = [];
  const dependencies: ProposalModel['dependencies'] = [];
  for (const i of q.items) {
    const svc = i.serviceId ? byId.get(i.serviceId) : undefined;
    if (!svc) {
      if (i.name)
        deliverables.push({ service: i.name, points: [i.note ?? i.name].filter(Boolean) });
      continue;
    }
    if (svc.what.length) deliverables.push({ service: svc.name, points: svc.what });
    if (svc.steps.length) stages.push({ service: svc.name, steps: svc.steps });
    if (svc.docs.length) dependencies.push({ service: svc.name, points: svc.docs });
  }
  if (doc.dependencies.length) dependencies.push({ service: null, points: doc.dependencies });

  const agreed = doc.payment.length > 0;
  const paymentOut = paymentLines(doc.payment, t.dueNow);
  const reconciles =
    !agreed ||
    (paymentOut.reduce((n, p) => n + p.amount, 0) === Math.round(t.dueNow) &&
      doc.payment.reduce((n, p) => n + p.percent, 0) === 100);

  const terms = [taxNote, TERMS_VALIDITY(q.valid_until)];
  const gov = govTotals(q.items);
  if (gov.lines.length)
    terms.push(
      'Government fees and other third-party charges listed against a service are paid at actual cost and are not part of our fee.',
    );

  const groupLines = (g: Line['group']) => lines.filter((l) => l.group === g);
  return {
    final,
    automated: !final,
    docLabel: final ? 'Quotation' : q.source === 'console' ? 'Estimate' : 'Automated estimate',
    number: q.number,
    revision: q.revision,
    issuedOn: dateIN(
      final ? (q.approved_at ?? q.sent_at ?? q.created_at) : (q.sent_at ?? q.created_at),
    ),
    validUntil: dateIN(q.valid_until),
    status: q.status,
    preparedFor: { name: q.name, company: q.company },
    title: doc.title || defaultTitle(q.items),
    story: doc.story,
    goals: doc.goals,
    oneTime: groupLines('onetime'),
    amc: groupLines('amc'),
    thirdParty: groupLines('thirdparty'),
    otherRecurring: groupLines('recurring'),
    subtotal: t.once,
    discount: t.discount,
    total: t.dueNow,
    recurringTotals: { month: t.month, year: t.year },
    gov,
    deliverables,
    scope: doc.scope,
    stages,
    milestones: doc.milestones,
    payment: { lines: paymentOut, note: doc.paymentNote, agreed, reconciles },
    dependencies,
    exclusions: [
      ...doc.exclusions,
      'Anything not listed in this quotation. Extra work is quoted and agreed before it begins.',
    ],
    timing: doc.timing,
    maintenance: doc.maintenance,
    terms,
    signatories: {
      client: {
        name: doc.signatories.client.name || q.name,
        designation: doc.signatories.client.designation,
      },
      company: doc.signatories.company,
    },
    acceptance:
      q.status === 'accepted' && q.accepted_at
        ? { by: q.accepted_by ?? q.name, on: dateIN(q.accepted_at) }
        : null,
    approvedOn: q.approved_at ? dateIN(q.approved_at) : null,
    defaultsVersion: doc.defaultsVersion,
    hasLaunchSection: doc.scope.some((s) => s.source === 'default:launch'),
  };
}

export function defaultTitle(items: Pick<QuoteItem, 'name'>[]): string {
  const names = items.map((i) => i.name);
  if (!names.length) return 'Quotation';
  if (names.length <= 2) return names.join(' and ');
  return `${names[0]} and ${names.length - 1} more services`;
}

/* -------------------------------------------------------- reconciliation ---- */

/**
 * The checks every output must pass: the lines add up to the subtotal, the
 * subtotal less the discount is the total, and the payment schedule adds up to
 * the total. Returned as a list of problems; empty means the document is sound.
 */
export function reconcile(m: ProposalModel): string[] {
  const out: string[] = [];
  const sum = (ls: Line[]) => ls.reduce((n, l) => n + l.amount, 0);
  if (sum(m.oneTime) !== m.subtotal) out.push('One-time lines do not add up to the subtotal.');
  if (m.subtotal - m.discount !== m.total && Math.max(0, m.subtotal - m.discount) !== m.total)
    out.push('Subtotal less discount is not the total.');
  const recurring = [...m.amc, ...m.thirdParty, ...m.otherRecurring];
  const per = (p: Period) =>
    recurring.filter((l) => l.period === p).reduce((n, l) => n + l.amount, 0);
  if (per('year') !== m.recurringTotals.year) out.push('Yearly lines do not add up.');
  if (per('month') !== m.recurringTotals.month) out.push('Monthly lines do not add up.');
  if (!m.payment.reconciles) out.push('Payment schedule does not add up to the total.');
  return out;
}

/* ------------------------------------------------------------ validation ---- */

export type Issue = { level: 'blocker' | 'warning'; field: string; message: string };

export function validateProposal(input: {
  name: string;
  company: string;
  email: string;
  items: QuoteItem[];
  kind: 'indicative' | 'final';
  doc: ProposalDoc;
  discount: number;
  validDays: number;
}): Issue[] {
  const out: Issue[] = [];
  const add = (level: Issue['level'], field: string, message: string) =>
    out.push({ level, field, message });
  if (!input.name.trim() && !input.company.trim())
    add('warning', 'client', 'No client name yet. The quotation will read “Valued client”.');
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))
    add('blocker', 'email', 'That email address does not look right.');
  if (!input.items.length) add('blocker', 'items', 'Add at least one line.');
  for (const i of input.items) {
    if (!i.name.trim()) add('blocker', 'items', 'A line has no name.');
    if (i.unitPrice < 0) add('blocker', 'items', `${i.name}: a price cannot be negative.`);
    if (input.kind === 'final' && i.unitPrice === 0)
      add('warning', 'items', `${i.name || 'A line'} is priced at ₹0 on a final quotation.`);
  }
  const once = input.items.filter((i) => i.period === 'once').reduce((n, i) => n + i.amount, 0);
  if (input.discount > once)
    add('blocker', 'discount', 'The discount is more than the one-time total.');
  if (input.validDays < 1 || input.validDays > 180)
    add('blocker', 'validity', 'Validity must be between 1 and 180 days.');
  const pay = input.doc.payment;
  if (pay.length) {
    const pct = pay.reduce((n, p) => n + p.percent, 0);
    if (pct !== 100) add('blocker', 'payment', `Payment stages add up to ${pct}%, not 100%.`);
    if (pay.some((p) => !p.label.trim())) add('blocker', 'payment', 'A payment stage has no name.');
  } else if (input.kind === 'final') {
    add('warning', 'payment', 'No payment terms. The document will say they are to be confirmed.');
  }
  for (const s of input.doc.scope) {
    if (!s.title.trim()) add('blocker', 'scope', 'A scope section has no title.');
    if (s.rows.some((r) => !r.item.trim()))
      add('blocker', 'scope', `“${s.title || 'A section'}” has a row with no item.`);
  }
  if (input.doc.milestones.some((m) => !m.title.trim() || !m.timing.trim()))
    add('blocker', 'milestones', 'Every milestone needs a name and a timing.');
  if (
    isWebsiteDevelopment(input.items) &&
    !input.doc.scope.some((s) => s.source === 'default:launch')
  )
    add(
      'warning',
      'scope',
      'The “Launch, Search Visibility & Handover” section has been removed from this website quotation.',
    );
  return out;
}

export const hasBlockers = (issues: Issue[]) => issues.some((i) => i.level === 'blocker');
