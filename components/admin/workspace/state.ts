/**
 * The workspace's state and the pure functions around it. Nothing here touches
 * the network: the same functions drive the live preview in the browser and
 * the checks on the server when the quotation is saved.
 */
import { buildItems, defaultVariant, type ItemInput } from '@/lib/quotes/items';
import { comboDiscount } from '@/lib/quotes/combo';
import {
  buildProposalModel,
  defaultProposal,
  emptyProposal,
  launchSection,
  readProposal,
  validateProposal,
  type Issue,
  type ProposalDoc,
} from '@/lib/quotes/proposal';
import type { Period, PricedService, QuoteItem, QuoteRow } from '@/lib/quotes/types';

export type WsLine = {
  uid: string;
  serviceId?: string;
  variantId?: string;
  qty: number;
  unitPrice: number;
  name: string;
  unit: string;
  period: Period;
  note: string;
  tag?: 'amc' | 'thirdparty';
};

export type WsClient = {
  name: string;
  company: string;
  email: string;
  phone: string;
  requirement: string;
  note: string;
  enquiry_id: string;
  client_id: string;
};

export type WsState = {
  id?: string;
  client: WsClient;
  kind: 'indicative' | 'final';
  validDays: number;
  /** Blank means "work it out from the combination rule", as in the classic builder. */
  discount: string;
  lines: WsLine[];
  doc: ProposalDoc;
};

export const uid = () => Math.random().toString(36).slice(2, 10);

export const STEPS = [
  { id: 'client', label: 'Client & requirements', short: 'Client' },
  { id: 'scope', label: 'Scope & deliverables', short: 'Scope' },
  { id: 'price', label: 'Price, AMC & milestones', short: 'Price' },
  { id: 'review', label: 'Review & output', short: 'Review' },
] as const;
export type StepId = (typeof STEPS)[number]['id'];

export function blankState(preselect: string[] = []): WsState {
  return {
    client: {
      name: '',
      company: '',
      email: '',
      phone: '',
      requirement: '',
      note: '',
      enquiry_id: '',
      client_id: '',
    },
    kind: 'indicative',
    validDays: 14,
    discount: '',
    lines: [],
    doc: emptyProposal(),
  };
  void preselect;
}

/** A catalogue service as a line at its list price. */
export function lineFor(svc: PricedService, variantId?: string): WsLine {
  const v = svc.variants.find((x) => x.id === variantId) ?? defaultVariant(svc);
  return {
    uid: uid(),
    serviceId: svc.id,
    variantId: v.id,
    qty: 1,
    unitPrice: v.price,
    name: svc.name,
    unit: svc.unit,
    period: v.period,
    note: '',
  };
}

export const customLine = (): WsLine => ({
  uid: uid(),
  qty: 1,
  unitPrice: 0,
  name: '',
  unit: '',
  period: 'once',
  note: '',
});

export function toInputs(lines: WsLine[]): ItemInput[] {
  return lines.map((l) =>
    l.serviceId
      ? {
          serviceId: l.serviceId,
          variantId: l.variantId,
          qty: l.qty,
          unitPrice: l.unitPrice,
          ...(l.tag ? { tag: l.tag } : {}),
        }
      : {
          name: l.name,
          unit: l.unit,
          qty: l.qty,
          unitPrice: l.unitPrice,
          period: l.period,
          note: l.note || undefined,
          ...(l.tag ? { tag: l.tag } : {}),
        },
  );
}

export type Combo = { comboMinServices: number; comboPercent: number };

export function computeItems(lines: WsLine[], catalog: PricedService[]): QuoteItem[] {
  return buildItems(catalog, toInputs(lines), { allowOverride: true });
}

export function discountFor(s: WsState, items: QuoteItem[], combo: Combo): number {
  if (s.discount.trim() !== '') return Math.max(0, Number(s.discount) || 0);
  return comboDiscount(items, combo);
}

/** The state as a quotation record, so the real renderers can draw the preview. */
export function previewQuote(
  s: WsState,
  catalog: PricedService[],
  combo: Combo,
  base?: Partial<QuoteRow>,
): QuoteRow {
  const items = computeItems(s.lines, catalog);
  const now = new Date();
  return {
    id: s.id ?? '00000000-0000-4000-8000-000000000000',
    token: 'preview',
    number: base?.number ?? 'PP-Q-PREVIEW',
    status: base?.status ?? 'draft',
    kind: s.kind,
    source: 'console',
    name: s.client.name || s.client.company || 'Valued client',
    email: s.client.email || null,
    phone: s.client.phone || null,
    wa_id: null,
    company: s.client.company || null,
    enquiry_id: null,
    client_id: null,
    requirement: s.client.requirement || null,
    answers: {},
    items,
    discount: discountFor(s, items, combo),
    note_to_client: s.client.note || null,
    score: 0,
    hold_reason: null,
    utm: {},
    valid_until: new Date(now.getTime() + s.validDays * 86_400_000).toISOString(),
    max_views: 15,
    view_count: 0,
    first_viewed_at: null,
    last_viewed_at: null,
    sent_at: null,
    sent_via: [],
    accepted_at: null,
    accepted_by: null,
    decline_reason: null,
    invoice_id: null,
    final_requested_at: null,
    approved_by: null,
    approved_at: s.kind === 'final' ? now.toISOString() : null,
    revision: base?.revision ?? 1,
    created_by: null,
    created_at: base?.created_at ?? now.toISOString(),
    updated_at: now.toISOString(),
    ...base,
  } as QuoteRow;
}

export function previewModel(
  s: WsState,
  catalog: PricedService[],
  combo: Combo,
  taxNote: string,
  base?: Partial<QuoteRow>,
) {
  const quote = previewQuote(s, catalog, combo, base);
  return {
    quote,
    model: buildProposalModel({
      quote,
      catalog,
      doc: s.doc,
      taxNote,
      company: { name: 'The Paper Plane' },
    }),
  };
}

export function issuesFor(s: WsState, catalog: PricedService[], combo: Combo): Issue[] {
  const items = computeItems(s.lines, catalog);
  return validateProposal({
    name: s.client.name,
    company: s.client.company,
    email: s.client.email,
    items,
    kind: s.kind,
    doc: s.doc,
    discount: discountFor(s, items, combo),
    validDays: s.validDays,
  });
}

/** The issues that belong to each step, so the stepper can mark where something needs attention. */
export const FIELD_STEP: Record<string, StepId> = {
  client: 'client',
  email: 'client',
  scope: 'scope',
  items: 'price',
  discount: 'price',
  validity: 'client',
  payment: 'price',
  milestones: 'price',
};

export function stateFromQuote(
  q: QuoteRow,
  catalog: PricedService[],
): { state: WsState; legacy: boolean } {
  const doc = readProposal(q.answers);
  const days = Math.max(
    1,
    Math.ceil((new Date(q.valid_until).getTime() - Date.now()) / 86_400_000),
  );
  void catalog;
  return {
    legacy: !doc,
    state: {
      id: q.id,
      client: {
        name: q.name,
        company: q.company ?? '',
        email: q.email ?? '',
        phone: q.phone ?? '',
        requirement: q.requirement ?? '',
        note: q.note_to_client ?? '',
        enquiry_id: q.enquiry_id ?? '',
        client_id: q.client_id ?? '',
      },
      kind: q.kind,
      validDays: days,
      discount: String(q.discount ?? ''),
      lines: q.items.map((i) => ({
        uid: uid(),
        serviceId: i.serviceId,
        variantId: i.variantId,
        qty: i.qty,
        unitPrice: i.unitPrice,
        name: i.name,
        unit: i.unit,
        period: i.period,
        note: i.kind === 'custom' ? (i.note ?? '') : '',
        tag: i.tag,
      })),
      // A quotation made before the workspace has no proposal: it opens empty, with no launch section added.
      doc: doc ?? emptyProposal(),
    },
  };
}

/** Add (or restore) the default launch section to a quotation's scope. */
export function withLaunch(doc: ProposalDoc): ProposalDoc {
  if (doc.scope.some((s) => s.source === 'default:launch')) return doc;
  const fresh = defaultProposal([{ serviceId: 'landing' }]);
  return {
    ...doc,
    defaultsVersion: fresh.defaultsVersion,
    scope: [...doc.scope, launchSection(fresh.defaultsVersion!)],
    dependencies: [
      ...doc.dependencies,
      ...fresh.dependencies.filter((d) => !doc.dependencies.includes(d)),
    ],
    exclusions: [...doc.exclusions, ...fresh.exclusions.filter((d) => !doc.exclusions.includes(d))],
  };
}
