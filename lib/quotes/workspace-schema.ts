/**
 * The shape the quote workspace saves. Pure, so the server action and the
 * tests validate with exactly the same rules.
 */
import { z } from 'zod';
import { PROPOSAL_SCHEMA, emptyProposal, type ProposalDoc } from './proposal';

const str = (n: number) => z.string().max(n).default('');
const Row = z.object({
  id: z.string().max(40),
  item: str(200),
  detail: str(1500),
  note: str(800).optional(),
});
const Section = z.object({
  id: z.string().max(40),
  title: str(200),
  intro: str(1200).optional(),
  rows: z.array(Row).max(60),
  source: z.enum(['default:launch', 'team']),
  version: z.string().max(20).optional(),
});
const Doc = z.object({
  schema: z.literal(PROPOSAL_SCHEMA),
  output: z.enum(['web', 'a4']),
  defaultsVersion: z.string().max(20).nullable(),
  title: str(200),
  story: str(2500),
  goals: z.array(str(300)).max(12),
  scope: z.array(Section).max(12),
  milestones: z
    .array(
      z.object({
        id: z.string().max(40),
        title: str(200),
        timing: str(80),
        detail: str(600).optional(),
      }),
    )
    .max(20),
  payment: z
    .array(
      z.object({
        id: z.string().max(40),
        label: str(120),
        percent: z.number().min(0).max(100),
        when: str(200),
      }),
    )
    .max(10),
  paymentNote: str(800),
  dependencies: z.array(str(500)).max(40),
  exclusions: z.array(str(500)).max(40),
  timing: str(800),
  maintenance: str(1500),
  signatories: z.object({
    client: z.object({ name: str(120), designation: str(120) }),
    company: z.object({ name: str(120), designation: str(120) }),
  }),
  history: z.array(z.any()).max(50).default([]),
});

const Line = z.object({
  serviceId: z.string().max(40).optional(),
  variantId: z.string().max(40).optional(),
  qty: z.coerce.number().int().min(1).max(99),
  unitPrice: z.coerce.number().min(0).max(1e8),
  name: z.string().max(160).optional(),
  unit: z.string().max(60).optional(),
  period: z.enum(['once', 'month', 'year']).optional(),
  note: z.string().max(300).optional(),
  tag: z.enum(['amc', 'thirdparty']).optional(),
});

export const WorkspacePayload = z.object({
  id: z.string().uuid().optional(),
  client: z.object({
    name: z.string().trim().max(160),
    company: z.string().trim().max(160),
    email: z.string().trim().toLowerCase().max(320).email().or(z.literal('')),
    phone: z.string().trim().max(40),
    requirement: z.string().trim().max(4000),
    note: z.string().trim().max(1500),
    enquiry_id: z.string().uuid().or(z.literal('')),
    client_id: z.string().uuid().or(z.literal('')),
  }),
  kind: z.enum(['indicative', 'final']),
  validDays: z.coerce.number().int().min(1).max(180),
  discount: z.string().trim().max(14),
  lines: z.array(Line).min(1).max(40),
  doc: Doc,
});

/** A proposal with nothing in it is not stored, so an old quotation opened and saved looks exactly as before. */
export function isBlankProposal(d: ProposalDoc): boolean {
  const e = emptyProposal();
  return JSON.stringify({ ...d, history: [] }) === JSON.stringify({ ...e, history: [] });
}
