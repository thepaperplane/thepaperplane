import Link from 'next/link';
import {
  BadgeCheck,
  CalendarClock,
  Check,
  Clock,
  FileText,
  Info,
  MessageCircle,
  PlayCircle,
  ShieldCheck,
} from 'lucide-react';
import {
  AcceptPanel,
  AddButton,
  AddonDecision,
  MessageBox,
  PrintButton,
  PrintPrep,
  RequestFinalPanel,
} from '@/components/quote/quote-actions';
import { PaymentPanel } from '@/components/quote/payment-panel';
import { Checklist } from '@/components/quote/checklist';
import { ProcessFlow } from '@/components/quote/process-flow';
import { ProposalPaper } from '@/components/quote/proposal-paper';
import { ProposalSections, ProposalStory, ViewSwitch } from '@/components/quote/proposal-web';
import { checklistFor } from '@/lib/quotes/checklists';
import { documentBlocks } from '@/lib/quotes/document';
import type { ProposalModel } from '@/lib/quotes/proposal';
import {
  AUTOMATED_NOTICE,
  dateIN,
  govTotals,
  inr,
  isFinal,
  isUnpriced,
  priceText,
  quoteLabel,
  resolveTokens,
  startingText,
  statement,
} from '@/lib/quotes/pricing';
import type { PricedService, QuoteAddonRow, QuoteRow } from '@/lib/quotes/types';
import { SITE, whatsappLink } from '@/lib/site';
import { cn } from '@/lib/utils';
import './quote.css';

export type QuoteWork = {
  name: string;
  displayUrl: string;
  url: string;
  sector: string;
  summary: string;
};
export type QuoteStory = {
  id: string;
  author_name: string;
  company: string | null;
  quote: string;
  video_url: string;
};

const perDay = (amount: number, period: string) =>
  period === 'month' ? amount / 30 : period === 'year' ? amount / 365 : 0;

function Leader({
  left,
  right,
  strong,
}: {
  left: React.ReactNode;
  right: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline gap-3">
      <span
        className={cn('text-ink', strong ? 'text-[1.0625rem] font-semibold' : 'text-[0.9375rem]')}
      >
        {left}
      </span>
      <span
        aria-hidden="true"
        className="min-w-4 flex-1 translate-y-[-3px] border-b border-dotted border-[var(--hairline-strong)]"
      />
      <span
        className={cn(
          'text-ink text-right tabular-nums',
          strong ? 'text-[1.0625rem] font-semibold' : 'text-[0.9375rem] font-medium',
        )}
      >
        {right}
      </span>
    </div>
  );
}

function Card({
  title,
  children,
  className,
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'qv-card bg-surface rounded-[1.1rem] border border-[var(--hairline)]',
        className,
      )}
    >
      {title ? (
        <h2 className="qv-card-title text-ink border-b border-[var(--hairline)] px-6 py-4 font-[family-name:var(--font-sans)] text-[0.9375rem] font-semibold tracking-normal">
          {title}
        </h2>
      ) : null}
      {children}
    </section>
  );
}

const esc = (s: string) => s.replace(/[<>&"']/g, '');

/**
 * The quotation, laid out like a menu card: each service a line with a dotted
 * leader to its price, what is included and what we will need folded beneath,
 * the government's charges kept apart from ours, and — once accepted — a
 * running statement that carries every add-on asked for afterwards.
 *
 * Rendered for the client at /q/<token> and, with `admin`, as a preview in
 * the console (no actions, no view counted).
 */
export function QuoteView({
  quote: q,
  addons,
  catalog,
  taxNote,
  payment,
  work,
  stories,
  admin = false,
  proposal = null,
  view = 'web',
  links,
}: {
  quote: QuoteRow;
  addons: QuoteAddonRow[];
  catalog: PricedService[];
  taxNote: string;
  /** UPI details; shown only on an accepted final quotation. */
  payment?: { upiId: string; upiName: string };
  work: QuoteWork[];
  stories: QuoteStory[];
  admin?: boolean;
  /**
   * The proposal built from this same record. When present the quotation gains
   * the story, the scope sections, milestones and payment terms; with
   * `view="a4"` the A4 document is shown in place of the web proposal. A
   * quotation made before proposals existed passes nothing and looks as before.
   */
  proposal?: ProposalModel | null;
  view?: 'web' | 'a4';
  links?: { web: string; a4: string; pdf: string };
}) {
  const a4 = Boolean(proposal) && view === 'a4';
  const st = statement(q, addons);
  const gov = govTotals(q.items);
  const t = st.base;
  const accepted = q.status === 'accepted';
  const final = isFinal(q);
  const requested = q.status === 'final_requested';
  // The client can still act: read, add suggestions, ask for the final, accept the final.
  const open = (q.status === 'sent' || q.status === 'viewed' || requested) && !admin;
  const label = quoteLabel(q);
  const fileName = `${SITE.name.replace(/\s+/g, '-')}-Quotation-${q.number}${final ? '-Final' : '-Estimate'}`;
  const addedLines = q.items.filter((i) => i.addedByClient);
  const byId = new Map(catalog.map((s) => [s.id, s]));
  const hasWeb = q.items.some((i) => i.serviceId && byId.get(i.serviceId)?.cat === 'web');
  const have = new Set<string | undefined>(q.items.map((i) => i.serviceId));
  q.items.forEach((i) =>
    (i.serviceId ? byId.get(i.serviceId)?.includes : [])?.forEach((x) => have.add(x)),
  );
  const canSuggest = (open || accepted) && !admin;
  const suggestions = [
    ...new Set(q.items.flatMap((i) => (i.serviceId ? (byId.get(i.serviceId)?.related ?? []) : []))),
  ]
    .filter((id) => !have.has(id))
    .map((id) => byId.get(id))
    .filter((s): s is PricedService => Boolean(s?.active))
    .slice(0, 4);
  const first = q.name.split(' ')[0];
  const mark = encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='240'><text x='20' y='150' transform='rotate(-22 210 120)' font-family='sans-serif' font-size='15' fill='#7a7f8a'>${esc(`Prepared for ${q.name} · ${q.number}${final ? '' : ' · automated estimate'}`)}</text></svg>`,
  );
  const recurringLines = q.items.filter((i) => i.period !== 'once');

  return (
    <div className="relative">
      {/* A quiet watermark: if a quotation is shared, whose it is shows. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 opacity-[0.07]"
        style={{ backgroundImage: `url("data:image/svg+xml,${mark}")` }}
      />
      <div className="relative z-10 grid gap-6">
        <PrintPrep />
        {proposal && links ? (
          <ViewSwitch current={view} webHref={links.web} a4Href={links.a4} pdfHref={links.pdf} />
        ) : null}
        {a4 && proposal ? (
          <ProposalPaper model={proposal} blocks={documentBlocks(proposal)} previewNote={admin} />
        ) : null}
        {!a4 ? (
          <>
            {/* Letterhead: only on the printed / PDF copy. */}
            <div className="print-only qv-letterhead">
              <div>
                <p className="qv-brand">{SITE.name}</p>
                <p>{SITE.address.oneLine}</p>
                <p>
                  {SITE.email} · {SITE.phone}
                </p>
              </div>
              <div className="qv-meta">
                <p className="qv-doc">
                  {final ? 'QUOTATION' : q.source === 'console' ? 'ESTIMATE' : 'AUTOMATED ESTIMATE'}
                </p>
                <p>
                  <strong>{q.number}</strong>
                  {final && q.revision > 1 ? ` · revision ${q.revision}` : ''}
                </p>
                <p>
                  Issued{' '}
                  {dateIN(
                    final
                      ? (q.approved_at ?? q.sent_at ?? q.created_at)
                      : (q.sent_at ?? q.created_at),
                  )}
                </p>
                <p>
                  {accepted
                    ? `Accepted ${dateIN(q.accepted_at ?? q.updated_at)}`
                    : `Valid until ${dateIN(q.valid_until)}`}
                </p>
              </div>
            </div>

            {/* Heading */}
            <header>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-accent text-[0.75rem] font-semibold tracking-[0.1em] uppercase">
                  {label}
                </p>
                <div className="no-print">
                  <PrintButton fileName={fileName} />
                </div>
              </div>
              <h1 className="mt-2 text-[length:var(--text-title-1)] leading-[1.08]">
                {first}, {final ? 'here is your final quotation' : 'here is what we propose'}
              </h1>
              <p className="text-ink-2 mt-3 text-[0.9375rem] leading-relaxed">
                Prepared for <strong className="text-ink">{q.name}</strong>
                {q.company ? ` · ${q.company}` : ''} · {q.number} ·{' '}
                {accepted
                  ? `accepted ${dateIN(q.accepted_at ?? q.updated_at)}`
                  : requested
                    ? 'final quotation requested'
                    : `open until ${dateIN(q.valid_until)}`}
              </p>
              {!final ? (
                <p
                  role="note"
                  className="qv-notice bg-caution/10 text-ink mt-5 flex gap-3 rounded-[var(--radius-md)] px-5 py-4 text-[0.9375rem] leading-relaxed"
                >
                  <Info className="text-caution mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>Automated quotation — starting prices.</strong>{' '}
                    {AUTOMATED_NOTICE.replace('This is an automated quotation. ', '')}
                  </span>
                </p>
              ) : (
                <p className="qv-notice bg-positive/10 text-ink mt-5 flex gap-3 rounded-[var(--radius-md)] px-5 py-4 text-[0.9375rem] leading-relaxed">
                  <BadgeCheck className="text-positive mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>Final quotation.</strong> These are the actual amounts we discussed and
                    agreed, approved by {SITE.name}
                    {q.approved_at ? ` on ${dateIN(q.approved_at)}` : ''}.
                  </span>
                </p>
              )}
              {q.note_to_client ? (
                <p className="bg-accent-wash text-ink mt-5 rounded-[var(--radius-md)] px-5 py-4 text-[0.9375rem] leading-relaxed">
                  {q.note_to_client}
                </p>
              ) : null}
            </header>

            {proposal ? <ProposalStory m={proposal} /> : null}

            {/* The menu card */}
            <Card title={final ? 'Your services' : 'Your services · starting prices'}>
              <ul className="divide-y divide-[var(--hairline)]">
                {q.items.map((i, idx) => {
                  const svc = i.serviceId ? byId.get(i.serviceId) : undefined;
                  const day = perDay(i.amount, i.period);
                  const note = resolveTokens(i.note, catalog, q.items);
                  return (
                    <li key={i.key} className="qv-item px-6 py-5">
                      <Leader
                        strong
                        left={
                          <>
                            {i.name}
                            {i.label ? (
                              <span className="text-ink-2 font-normal"> — {i.label}</span>
                            ) : null}
                            {i.addedByClient ? (
                              <span className="bg-accent-wash text-accent ml-2 rounded-full px-2 py-0.5 align-middle text-[0.6875rem] font-semibold">
                                {final ? 'added by you' : 'added by you · awaiting approval'}
                              </span>
                            ) : null}
                          </>
                        }
                        right={priceText(i, final)}
                      />
                      {day > 0 ? (
                        <p className="text-ink-3 mt-1 text-right text-[0.8125rem]">
                          {final ? 'about' : 'from about'} {inr(day)} a day
                        </p>
                      ) : null}
                      {i.value ? (
                        <p className="text-ink-2 mt-2 text-[0.9375rem] leading-relaxed italic">
                          {i.value}
                        </p>
                      ) : null}
                      {i.addedByClient && !final ? (
                        <p className="text-ink-3 mt-2 text-[0.8125rem] leading-relaxed">
                          You added this. Its price is a starting price; the actual amount comes
                          with your final quotation, once we have approved it.
                        </p>
                      ) : null}
                      {note ? (
                        <p className="text-ink-3 mt-2 text-[0.8125rem] leading-relaxed">
                          {note}
                          {!final && /₹/.test(note) ? ' (starting price)' : ''}
                        </p>
                      ) : null}

                      {i.includes?.length ? (
                        <p className="text-ink-2 mt-3 flex flex-wrap items-center gap-2 text-[0.8125rem]">
                          <span className="text-positive font-semibold">
                            Also included in this fee:
                          </span>
                          {i.includes.map((x) => (
                            <span
                              key={x}
                              className="bg-positive/10 text-positive rounded-full px-2.5 py-0.5 font-semibold"
                            >
                              {x}
                            </span>
                          ))}
                        </p>
                      ) : null}

                      {svc ? (
                        <div className="mt-3 grid gap-2">
                          <details className="group">
                            <summary className="text-accent cursor-pointer text-[0.875rem] font-semibold">
                              What you get
                            </summary>
                            <ul className="text-ink-2 mt-2 grid gap-1.5 text-[0.875rem]">
                              {svc.what.map((w) => (
                                <li key={w} className="flex gap-2">
                                  <Check
                                    className="text-positive mt-0.5 h-4 w-4 shrink-0"
                                    aria-hidden="true"
                                  />
                                  {w}
                                </li>
                              ))}
                            </ul>
                          </details>
                          {(() => {
                            const cl = i.serviceId ? checklistFor(i.serviceId, i.variantId) : null;
                            return (
                              <details open={idx === 0}>
                                <summary className="text-accent cursor-pointer text-[0.875rem] font-semibold">
                                  What we need from you, and how it works
                                  <span className="text-ink-3 ml-2 font-normal">
                                    {cl ? `${cl.count} items · ` : ''}
                                    {svc.steps.length} steps
                                  </span>
                                </summary>
                                <div className="mt-4 grid gap-6">
                                  {svc.steps.length ? (
                                    <div>
                                      <h4 className="text-ink mb-3 font-[family-name:var(--font-sans)] text-[1rem] font-semibold tracking-normal">
                                        How it works
                                      </h4>
                                      <ProcessFlow
                                        steps={svc.steps}
                                        label={`How ${svc.name} works`}
                                      />
                                    </div>
                                  ) : null}
                                  {cl ? (
                                    <>
                                      <p className="bg-accent-wash text-ink flex gap-2.5 rounded-[var(--radius-md)] px-4 py-3 text-[0.875rem] leading-relaxed">
                                        <Clock
                                          className="text-accent mt-0.5 h-4 w-4 shrink-0"
                                          aria-hidden="true"
                                        />
                                        <span>
                                          <strong>Processing time.</strong> {cl.timeline}
                                        </span>
                                      </p>
                                      <Checklist
                                        groups={cl.groups}
                                        title={`${svc.name}${i.label ? ` – ${i.label}` : ''}: please share`}
                                      />
                                    </>
                                  ) : svc.docs.length ? (
                                    <ul className="text-ink-2 ml-5 list-disc text-[0.875rem]">
                                      {svc.docs.map((d) => (
                                        <li key={d}>{d}</li>
                                      ))}
                                    </ul>
                                  ) : null}
                                </div>
                              </details>
                            );
                          })()}
                        </div>
                      ) : null}

                      {i.gov && i.gov.length ? (
                        <div className="qv-gov bg-sunken mt-4 rounded-[var(--radius-md)] px-4 py-3">
                          <p className="text-ink-3 text-[0.75rem] font-semibold tracking-[0.05em] uppercase">
                            Government charges — separate from our fee, at actual cost
                          </p>
                          <ul className="mt-1.5 grid gap-1 text-[0.8125rem]">
                            {i.gov.map((g) => (
                              <li key={g.label} className="text-ink-2">
                                <strong className="text-ink">{g.label}:</strong>{' '}
                                {g.amount === null
                                  ? 'confirmed before we file'
                                  : g.amount === 0
                                    ? 'none'
                                    : `about ${inr(g.amount)}${g.per === 'year' ? ' a year' : ''}`}
                                {g.note ? <span className="text-ink-3"> — {g.note}</span> : null}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              {/* Totals */}
              <div className="bg-sunken grid gap-2.5 rounded-b-[1.1rem] border-t border-[var(--hairline)] px-6 py-5">
                {t.once > 0 ? (
                  <Leader
                    left={final ? 'Our fees, one-time' : 'Our fees, one-time (starting)'}
                    right={`${final ? '' : 'from '}${inr(t.once)}`}
                  />
                ) : null}
                {t.discount > 0 ? (
                  <Leader
                    left={final ? 'Combination saving' : 'Combination saving (estimated)'}
                    right={`− ${inr(t.discount)}`}
                  />
                ) : null}
                {t.once > 0 ? (
                  <Leader
                    strong
                    left={final ? 'To begin' : 'Starting total to begin'}
                    right={`${final ? '' : 'from '}${inr(t.dueNow)}`}
                  />
                ) : null}
                {t.month > 0 ? (
                  <Leader
                    strong
                    left="Every month"
                    right={`${final ? '' : 'from '}${inr(t.month)}`}
                  />
                ) : null}
                {t.year > 0 ? (
                  <Leader
                    strong
                    left="Every year"
                    right={`${final ? '' : 'from '}${inr(t.year)}`}
                  />
                ) : null}
                {!final ? (
                  <p className="text-ink-2 text-[0.8125rem] leading-relaxed font-medium">
                    Every figure above is a starting price from our automated quotation, not a fixed
                    offer. Your final quotation carries the actual amounts.
                  </p>
                ) : null}
                {gov.lines.length ? (
                  <p className="text-ink-3 mt-1 text-[0.8125rem] leading-relaxed">
                    Government charges are paid at actual cost and are not in the figures above
                    {gov.once > 0 || gov.year > 0
                      ? `; the known ones come to about ${[gov.once > 0 ? inr(gov.once) : '', gov.year > 0 ? `${inr(gov.year)} a year` : ''].filter(Boolean).join(' plus ')}`
                      : ''}
                    {gov.atActual
                      ? `, and ${gov.atActual === 1 ? 'one more depends' : `${gov.atActual} more depend`} on your state or case and will be confirmed before we file`
                      : ''}
                    .
                  </p>
                ) : null}
                <p className="text-ink-3 text-[0.8125rem] leading-relaxed">{taxNote}</p>
                {recurringLines.length ? (
                  <p className="text-ink-3 text-[0.8125rem] leading-relaxed">
                    Monthly and yearly services continue until you ask us to stop.
                  </p>
                ) : null}
              </div>
            </Card>

            {proposal ? <ProposalSections m={proposal} /> : null}

            {/* Why an estimate / what the final means */}
            {!final ? (
              <Card title="Why this is an automated quotation with starting prices">
                <div className="text-ink-2 grid gap-3 px-6 py-5 text-[0.9375rem] leading-relaxed">
                  <p>
                    Two businesses asking for the same service are rarely the same: different
                    papers, different choices, different plans. A flat rate would overcharge one of
                    you or cut a corner for the other. So this quotation was prepared automatically
                    from what you told us, and every price on it is a starting price.
                  </p>
                  <ol className="ml-5 grid list-decimal gap-1.5">
                    <li>Ask for your final quotation (or talk to us first — it is free).</li>
                    <li>
                      We understand your business, confirm the scope and the actual amounts with
                      you, and our team approves them.
                    </li>
                    <li>
                      We send your final quotation with fixed amounts. Only that one can be
                      accepted.
                    </li>
                  </ol>
                  <p className="flex gap-2.5">
                    <ShieldCheck className="text-accent mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>
                      If you ask for something beyond the agreed scope while we work, we tell you
                      the price first and begin only with your approval. Every add-on is recorded
                      and appears on your final invoice beside this quotation.
                    </span>
                  </p>
                </div>
              </Card>
            ) : (
              <Card title="Terms of this quotation">
                <div className="text-ink-2 grid gap-3 px-6 py-5 text-[0.9375rem] leading-relaxed">
                  <p>
                    The amounts above are fixed for the scope described, valid until{' '}
                    <strong className="text-ink">{dateIN(q.valid_until)}</strong>. Government
                    charges are paid at actual cost, shown beside our fee and never mixed into it.
                  </p>
                  <p className="flex gap-2.5">
                    <ShieldCheck className="text-accent mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>
                      If you ask for something beyond this scope while we work, we tell you the
                      price first and begin only with your approval. Every add-on is recorded with
                      its date and appears on your final invoice beside this quotation.
                    </span>
                  </p>
                </div>
              </Card>
            )}

            {/* Suggestions: starting price ranges only; the real figure comes after approval */}
            {suggestions.length && (canSuggest || admin) ? (
              <Card title="People who ask for this often add" className="no-print">
                <p className="text-ink-3 px-6 pt-4 text-[0.8125rem] leading-relaxed">
                  {final || accepted
                    ? 'Prices shown are starting prices. Ask for one and we will tell you the actual price before anything begins; it is added to your statement only after you approve it.'
                    : 'Prices shown are starting prices only. What you add here is confirmed — with the actual amount — in your final quotation, after our team approves it.'}
                </p>
                <ul className="divide-y divide-[var(--hairline)]">
                  {suggestions.map((s) => (
                    <li
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                    >
                      <div className="max-w-xl min-w-0">
                        <p className="text-ink text-[0.9375rem] font-semibold">{s.name}</p>
                        <p className="text-ink-2 mt-0.5 text-[0.875rem]">{s.value || s.line}</p>
                        <p className="text-ink-3 mt-1 text-[0.8125rem]">
                          Starting price {startingText(s)}
                          <span className="text-ink-3"> · confirmed after approval</span>
                        </p>
                      </div>
                      {canSuggest ? (
                        <AddButton
                          token={q.token}
                          serviceId={s.id}
                          label={final || accepted ? 'Ask us to add this' : 'Add to my request'}
                        />
                      ) : null}
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}

            {/* Web: proof */}
            {hasWeb && (work.length || stories.length) ? (
              <Card title="Websites we have built" className="no-print">
                <div className="grid gap-4 px-6 py-5">
                  {work.map((w) => (
                    <div key={w.url} className="flex flex-wrap items-start justify-between gap-3">
                      <div className="max-w-xl min-w-0">
                        <p className="text-ink text-[0.9375rem] font-semibold">{w.name}</p>
                        <p className="text-ink-3 text-[0.8125rem]">{w.sector}</p>
                        <p className="text-ink-2 mt-1 text-[0.875rem] leading-relaxed">
                          {w.summary}
                        </p>
                      </div>
                      <a
                        href={w.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent text-[0.875rem] font-semibold"
                      >
                        Visit {w.displayUrl}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </div>
                  ))}
                  {stories.map((s) => (
                    <div key={s.id} className="border-t border-[var(--hairline)] pt-4">
                      <p className="text-ink-2 text-[0.9375rem] leading-relaxed">“{s.quote}”</p>
                      <p className="text-ink mt-2 text-[0.875rem] font-semibold">
                        {s.author_name}
                        {s.company ? (
                          <span className="text-ink-3 font-normal"> · {s.company}</span>
                        ) : null}
                      </p>
                      <a
                        href={s.video_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent mt-1 inline-flex h-10 items-center gap-2 text-[0.875rem] font-semibold"
                      >
                        <PlayCircle className="h-5 w-5" aria-hidden="true" /> Watch the video
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </div>
                  ))}
                  <Link href="/work" className="text-accent text-[0.875rem] font-semibold">
                    See all our work
                  </Link>
                </div>
              </Card>
            ) : null}
          </>
        ) : null}

        {/* Add-ons and the running statement */}
        {accepted || addons.length ? (
          <Card title="Statement of charges" className="qv-keep">
            <div className="grid gap-2.5 px-6 py-5">
              <p className="text-ink-3 text-[0.8125rem] leading-relaxed">
                This is the running record of what has been agreed. Anything asked for beyond the
                quotation is added here with its price, only after you approve it, and carries onto
                your final invoice.
              </p>
              <Leader left={`Quotation ${q.number}`} right={inr(t.dueNow)} />
              {st.approved.map((a) => (
                <Leader
                  key={a.id}
                  left={
                    <>
                      Add-on · {a.title}
                      <span className="text-ink-3 ml-2 text-[0.75rem]">
                        {dateIN(a.decided_at ?? a.created_at)}
                      </span>
                    </>
                  }
                  right={inr(Number(a.amount))}
                />
              ))}
              <Leader strong left="Agreed so far (one-time)" right={inr(st.grand)} />
              {t.month > 0 || t.year > 0 ? (
                <p className="text-ink-3 text-[0.8125rem]">
                  Plus {t.month > 0 ? `${inr(t.month)} a month` : ''}
                  {t.month > 0 && t.year > 0 ? ' and ' : ''}
                  {t.year > 0 ? `${inr(t.year)} a year` : ''} for ongoing services.
                </p>
              ) : null}
            </div>
            {st.proposed.some(isUnpriced) ? (
              <div className="border-t border-[var(--hairline)] px-6 py-5">
                <h3 className="text-ink font-[family-name:var(--font-sans)] text-[0.9375rem] font-semibold tracking-normal">
                  You asked for — we are pricing these
                </h3>
                <ul className="mt-3 grid gap-3">
                  {st.proposed.filter(isUnpriced).map((a) => (
                    <li key={a.id} className="grid gap-1">
                      <Leader left={a.title} right="price to follow" />
                      {a.details ? (
                        <p className="text-ink-3 text-[0.8125rem]">{a.details}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {st.proposed.some((a) => !isUnpriced(a)) ? (
              <div className="border-t border-[var(--hairline)] px-6 py-5">
                <h3 className="text-ink font-[family-name:var(--font-sans)] text-[0.9375rem] font-semibold tracking-normal">
                  Waiting for your approval
                </h3>
                <ul className="mt-3 grid gap-4">
                  {st.proposed
                    .filter((a) => !isUnpriced(a))
                    .map((a) => (
                      <li key={a.id} className="grid gap-2">
                        <Leader left={a.title} right={inr(Number(a.amount))} />
                        {a.details ? (
                          <p className="text-ink-2 text-[0.875rem]">{a.details}</p>
                        ) : null}
                        {!admin ? (
                          <AddonDecision token={q.token} id={a.id} />
                        ) : (
                          <p className="text-ink-3 text-[0.8125rem]">Awaiting the client.</p>
                        )}
                      </li>
                    ))}
                </ul>
              </div>
            ) : null}
          </Card>
        ) : null}

        {accepted && final && payment?.upiId && st.grand > 0 ? (
          <PaymentPanel
            upiId={payment.upiId}
            upiName={payment.upiName}
            amount={st.grand}
            reference={q.number}
          />
        ) : null}

        {/* The signature block of the printed final quotation */}
        {final && !accepted ? (
          <div className="print-only qv-sign">
            <p>
              To accept this quotation, sign and return it, or accept it online from the private
              link we sent you.
            </p>
            <div>
              <span>Name</span>
              <span>Signature</span>
              <span>Date</span>
            </div>
          </div>
        ) : null}

        {/* Next steps */}
        {open ? (
          <Card
            title={final ? 'Ready to go ahead?' : 'Ready for your final quotation?'}
            className="no-print"
          >
            <div className="grid gap-8 px-6 py-6">
              {final ? (
                <AcceptPanel token={q.token} defaultName={q.name} />
              ) : (
                <RequestFinalPanel
                  token={q.token}
                  requested={requested}
                  hasAdditions={addedLines.length > 0}
                />
              )}
              <div className="grid gap-3 border-t border-[var(--hairline)] pt-6 sm:grid-cols-2">
                <Link
                  href="/book"
                  className="text-ink inline-flex items-center gap-3 rounded-[var(--radius-md)] p-4 ring-1 ring-[var(--hairline-strong)] ring-inset"
                >
                  <CalendarClock className="text-accent h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>
                    <span className="block text-[0.9375rem] font-semibold">Talk first</span>
                    <span className="text-ink-3 block text-[0.8125rem]">
                      {final
                        ? 'A free call before you decide'
                        : 'A free call to confirm your final figure'}
                    </span>
                  </span>
                </Link>
                <a
                  href={whatsappLink(`Hello, I have a question about quotation ${q.number}.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-ink inline-flex items-center gap-3 rounded-[var(--radius-md)] p-4 ring-1 ring-[var(--hairline-strong)] ring-inset"
                >
                  <MessageCircle className="text-accent h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>
                    <span className="block text-[0.9375rem] font-semibold">Ask on WhatsApp</span>
                    <span className="text-ink-3 block text-[0.8125rem]">
                      We reply during working hours
                    </span>
                  </span>
                </a>
              </div>
              <MessageBox token={q.token} />
            </div>
          </Card>
        ) : accepted && !admin ? (
          <Card title="What happens next" className="no-print">
            <div className="text-ink-2 grid gap-3 px-6 py-5 text-[0.9375rem] leading-relaxed">
              <p className="flex gap-2.5">
                <FileText className="text-accent mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
                <span>
                  Thank you. We will call you to understand your needs fully and confirm the final
                  scope and fee in writing before any work begins. Your documents, invoices and
                  deadlines will be in your{' '}
                  <Link href="/portal" className="text-accent font-semibold underline">
                    client portal
                  </Link>
                  .
                </span>
              </p>
            </div>
          </Card>
        ) : null}

        <footer className="text-ink-3 pb-4 text-[0.8125rem] leading-relaxed">
          <p>
            {SITE.name} · {SITE.address.oneLine} · {SITE.email} · {SITE.phone}.{' '}
            {final
              ? `Final quotation ${q.number}${q.revision > 1 ? `, revision ${q.revision}` : ''}.`
              : `Automated quotation ${q.number}: starting prices, not a fixed offer.`}{' '}
            This quotation is private to {q.name} and valid until {dateIN(q.valid_until)}.
          </p>
        </footer>
      </div>
    </div>
  );
}
