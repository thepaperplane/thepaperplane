/**
 * Synthetic quotations for tests, the QA page and the sample PDFs. None of this
 * is a real client: names, numbers and tokens are invented, and nothing here
 * touches the database or sends a message.
 */
import { DEFAULT_CATALOG } from './catalog-data';
import { buildItems, type ItemInput } from './engine';
import {
  defaultProposal,
  emptyProposal,
  PROPOSAL_KEY,
  withProposal,
  type ProposalDoc,
} from './proposal';
import type { PricedService, QuoteAddonRow, QuoteRow } from './types';

export const FX_CATALOG: PricedService[] = DEFAULT_CATALOG.map((s) => ({
  ...s,
  active: true,
  noteTemplate: s.note,
}));

export const FX_TAX_NOTE =
  'Professional fees, exclusive of GST where applicable. Government fees, stamp duty and third-party charges are extra, at actual cost.';

const NOW = '2026-12-01T05:30:00.000Z';
const UNTIL = '2026-12-15T05:30:00.000Z';

function base(over: Partial<QuoteRow> & Pick<QuoteRow, 'items'>): QuoteRow {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    token: 'FXtoken_synthetic_0001',
    number: 'PP-Q-2612-001',
    status: 'sent',
    kind: 'final',
    source: 'console',
    name: 'Asha Raman',
    email: 'asha@example.invalid',
    phone: null,
    wa_id: null,
    company: 'Raman Dental Care',
    enquiry_id: null,
    client_id: null,
    requirement: null,
    answers: {},
    discount: 0,
    note_to_client: null,
    score: 0,
    hold_reason: null,
    utm: {},
    valid_until: UNTIL,
    max_views: 15,
    view_count: 0,
    first_viewed_at: null,
    last_viewed_at: null,
    sent_at: NOW,
    sent_via: [],
    accepted_at: null,
    accepted_by: null,
    decline_reason: null,
    invoice_id: null,
    final_requested_at: null,
    approved_by: 'team@example.invalid',
    approved_at: NOW,
    revision: 1,
    created_by: 'team@example.invalid',
    created_at: NOW,
    updated_at: NOW,
    ...over,
  };
}

const items = (inputs: ItemInput[]) => buildItems(FX_CATALOG, inputs, { allowOverride: true });

function websiteDoc(): ProposalDoc {
  const doc = defaultProposal([{ serviceId: 'landing' }]);
  doc.title = 'Website for Raman Dental Care';
  doc.story =
    'A clinic that has grown by word of mouth now needs a website that shows its work, makes booking an appointment easy, and can be found by people nearby.';
  doc.goals = [
    'Show the clinic’s services clearly',
    'Make a phone or WhatsApp enquiry one tap away',
  ];
  doc.milestones = [
    {
      id: 'm1',
      title: 'Design preview',
      timing: 'Week 1–2',
      detail: 'Home and one inner page for your approval.',
    },
    { id: 'm2', title: 'Build and review', timing: 'Week 3–4' },
    { id: 'm3', title: 'Launch and handover', timing: 'Week 5' },
  ];
  doc.payment = [
    { id: 'p1', label: 'Advance', percent: 40, when: 'On acceptance' },
    { id: 'p2', label: 'Design approved', percent: 40, when: 'On approval of the design preview' },
    { id: 'p3', label: 'Launch', percent: 20, when: 'On going live' },
  ];
  doc.timing = 'About five weeks from receipt of your content and the advance.';
  doc.maintenance =
    'The Website Care Plan covers hosting, backups, security updates and small content edits, billed yearly and quoted separately from the build.';
  doc.signatories = {
    client: { name: 'Asha Raman', designation: 'Proprietor' },
    company: { name: '', designation: '' },
  };
  return doc;
}

export const FX = {
  /** A new website quotation: has the launch section, agreed payment terms, AMC and a domain. */
  newWebsiteFinal: (): { quote: QuoteRow; doc: ProposalDoc } => {
    const doc = websiteDoc();
    return {
      doc,
      quote: base({
        answers: withProposal({}, doc),
        items: items([
          { serviceId: 'landing', unitPrice: 45000 },
          { serviceId: 'domain' },
          { serviceId: 'careplan', unitPrice: 12000 },
          { serviceId: 'gbp' },
        ]),
        discount: 2500,
      }),
    };
  },
  /** The same website as an automated estimate (starting prices). */
  newWebsiteAutomated: () => {
    const { quote, doc } = FX.newWebsiteFinal();
    return {
      doc,
      quote: {
        ...quote,
        kind: 'indicative' as const,
        source: 'website' as const,
        status: 'sent' as const,
        approved_at: null,
        approved_by: null,
        items: items([{ serviceId: 'landing' }, { serviceId: 'careplan' }]),
        discount: 0,
      },
    };
  },
  /** Not a website: tax and accounts. Starts with no proposal text; scope comes from the catalogue. */
  nonWebsite: () => {
    const doc = emptyProposal();
    return {
      doc,
      quote: base({
        number: 'PP-Q-2612-002',
        name: 'Karthik Suresh',
        company: 'KS Traders',
        answers: withProposal({}, doc),
        items: items([
          { serviceId: 'gstreg', variantId: 'prop' },
          { serviceId: 'itr' },
          { serviceId: 'books', variantId: 'month' },
        ]),
      }),
    };
  },
  /** A quotation made before the workspace existed: no proposal on record. */
  legacy: () => ({
    doc: null as ProposalDoc | null,
    quote: base({
      number: 'PP-Q-2610-014',
      created_at: '2026-10-12T05:30:00.000Z',
      sent_at: '2026-10-12T05:30:00.000Z',
      approved_at: '2026-10-12T05:30:00.000Z',
      valid_until: '2026-10-26T05:30:00.000Z',
      answers: {},
      items: items([
        { serviceId: 'landing', unitPrice: 30000 },
        { serviceId: 'careplan', unitPrice: 5000 },
      ]),
    }),
  }),
  /** An old automated estimate (starting prices), also with no proposal on record. */
  legacyIndicative: () => {
    const { quote, doc } = FX.legacy();
    return {
      doc,
      quote: {
        ...quote,
        number: 'PP-Q-2609-007',
        kind: 'indicative' as const,
        source: 'website' as const,
        approved_at: null,
        approved_by: null,
        items: items([{ serviceId: 'landing' }, { serviceId: 'gbp' }]),
      },
    };
  },
  /** An old, accepted quotation: it must stay exactly as it was agreed. */
  legacyAccepted: () => {
    const { quote, doc } = FX.legacy();
    return {
      doc,
      quote: {
        ...quote,
        number: 'PP-Q-2608-003',
        status: 'accepted' as const,
        accepted_at: '2026-10-14T05:30:00.000Z',
        accepted_by: 'Asha Raman',
        discount: 1500,
      },
    };
  },
  /** A long quotation: many lines, long scope, many milestones — to exercise pagination. */
  long: () => {
    const doc = websiteDoc();
    doc.title = 'Multi-location platform and website programme';
    doc.scope.push({
      id: 'sx',
      title: 'Custom integrations',
      intro: 'Work beyond the standard website, listed one by one so that each can be reviewed.',
      source: 'team',
      rows: Array.from({ length: 22 }, (_, i) => ({
        id: `r${i}`,
        item: `Integration ${i + 1}: appointments, reminders and reporting`,
        detail:
          'Connects the booking calendar to the clinic’s records so that appointments, reminders and daily reports stay in step, with a test plan agreed before it is switched on. Includes a walkthrough with the front-desk team and a written note of how it behaves when the connection is lost.',
        note:
          i % 3 === 0
            ? 'Needs: access to the booking system and a named person to test with.'
            : undefined,
      })),
    });
    doc.milestones = Array.from({ length: 10 }, (_, i) => ({
      id: `m${i}`,
      title: `Phase ${i + 1} review`,
      timing: `Week ${i * 2 + 1}–${i * 2 + 2}`,
      detail: 'Demonstration, feedback round and written sign-off before the next phase begins.',
    }));
    return {
      doc,
      quote: base({
        number: 'PP-Q-2612-003',
        answers: withProposal({}, doc),
        items: [
          ...items([
            { serviceId: 'custom', unitPrice: 240000 },
            { serviceId: 'store', unitPrice: 85000 },
            { serviceId: 'storecare', unitPrice: 14000 },
            { serviceId: 'domain', qty: 3 },
          ]),
          ...Array.from({ length: 14 }, (_, i) => ({
            key: `custom-${i + 10}`,
            kind: 'custom' as const,
            name: `Additional page template ${i + 1} with content migration and redirects`,
            label: '',
            unit: 'per page',
            qty: 2 + (i % 3),
            unitPrice: 3500 + i * 250,
            amount: (2 + (i % 3)) * (3500 + i * 250),
            period: 'once' as const,
            from: false,
            note: 'Includes layout, copy placement, search metadata and a redirect from the old address.',
          })),
          {
            key: 'custom-90',
            kind: 'custom' as const,
            name: 'Managed hosting and monitoring',
            label: '',
            unit: '',
            qty: 1,
            unitPrice: 2400,
            amount: 2400,
            period: 'month' as const,
            from: false,
            tag: 'thirdparty' as const,
          },
        ],
        discount: 10000,
      }),
    };
  },
  accepted: () => {
    const { quote, doc } = FX.newWebsiteFinal();
    return {
      doc,
      quote: {
        ...quote,
        status: 'accepted' as const,
        accepted_at: '2026-12-03T05:30:00.000Z',
        accepted_by: 'Asha Raman',
      },
    };
  },
};

export const FX_ADDONS: QuoteAddonRow[] = [];
export { PROPOSAL_KEY };
