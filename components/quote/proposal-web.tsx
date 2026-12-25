import Link from 'next/link';
import { Download, FileText, LayoutPanelTop } from 'lucide-react';
import { inr } from '@/lib/quotes/pricing';
import type { Line, ProposalModel } from '@/lib/quotes/proposal';
import { cn } from '@/lib/utils';
import './proposal.css';

const Section = ({
  title,
  kicker,
  children,
  className,
}: {
  title: string;
  kicker?: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <section
    className={cn(
      'pw-section bg-surface rounded-[1.1rem] border border-[var(--hairline)] px-6 py-7 sm:px-9 sm:py-9',
      className,
    )}
  >
    {kicker ? (
      <p className="text-accent text-[0.75rem] font-semibold tracking-[0.12em] uppercase">{kicker}</p>
    ) : null}
    <h2 className="text-ink mt-1 text-[1.375rem] leading-tight sm:text-[1.625rem]">{title}</h2>
    <div className="mt-5">{children}</div>
  </section>
);

function MoneyTable({ lines, caption }: { lines: Line[]; caption: string }) {
  return (
    <div className="pw-scroll" role="region" aria-label={caption} tabIndex={0}>
      <table className="pw-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">What it covers</th>
            <th scope="col" className="is-r">
              Charge
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.key}>
              <th scope="row">{l.name}</th>
              <td>{l.detail || l.summary}</td>
              <td className="is-r">{l.amountText}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The switch between the two outputs, and the download. */
export function ViewSwitch({
  current,
  webHref,
  a4Href,
  pdfHref,
}: {
  current: 'web' | 'a4';
  webHref: string;
  a4Href: string;
  pdfHref: string;
}) {
  const tab = (active: boolean) =>
    cn(
      'inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[0.875rem] font-semibold transition-colors',
      active ? 'bg-ink text-ground' : 'text-ink-2 hover:text-ink',
    );
  return (
    <nav
      aria-label="How to view this quotation"
      className="no-print flex flex-wrap items-center justify-between gap-3"
    >
      <div className="bg-sunken inline-flex rounded-full p-1">
        <Link href={webHref} scroll={false} aria-current={current === 'web' ? 'page' : undefined} className={tab(current === 'web')}>
          <LayoutPanelTop className="h-4 w-4" aria-hidden="true" /> Proposal
        </Link>
        <Link href={a4Href} scroll={false} aria-current={current === 'a4' ? 'page' : undefined} className={tab(current === 'a4')}>
          <FileText className="h-4 w-4" aria-hidden="true" /> A4 document
        </Link>
      </div>
      <a
        href={pdfHref}
        className="text-accent inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[0.875rem] font-semibold ring-1 ring-[var(--hairline-strong)] ring-inset"
      >
        <Download className="h-4 w-4" aria-hidden="true" /> Download PDF
      </a>
    </nav>
  );
}

/** Title, story and goals: the opening of the proposal. */
export function ProposalStory({ m }: { m: ProposalModel }) {
  if (!m.story && !m.goals.length) return null;
  return (
    <section className="pw-story mt-8" aria-labelledby="pw-story-h">
      <p className="text-accent text-[0.75rem] font-semibold tracking-[0.12em] uppercase">The project</p>
      <h2 id="pw-story-h" className="text-ink mt-1 max-w-[28ch] text-[length:var(--text-title-1)] leading-[1.1]">
        {m.title}
      </h2>
      {m.story ? <p className="text-ink-2 mt-4 max-w-[62ch] text-[1.0625rem] leading-relaxed">{m.story}</p> : null}
      {m.goals.length ? (
        <ul className="mt-5 grid max-w-[62ch] gap-2">
          {m.goals.map((g) => (
            <li key={g} className="text-ink flex gap-3 text-[0.9375rem] leading-relaxed">
              <span aria-hidden="true" className="bg-accent mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full" />
              {g}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/**
 * Everything the web proposal adds beneath the priced list: the figures at a
 * glance, the team's scope sections (the launch section among them), the
 * milestones, the payment schedule, recurring costs kept apart, and what we
 * need and do not cover.
 */
export function ProposalSections({ m }: { m: ProposalModel }) {
  const recurring = [...m.amc, ...m.thirdParty, ...m.otherRecurring];
  return (
    <>
      <section aria-label="At a glance" className="pw-glance">
        <div>
          <p>{m.automated ? 'One-time, starting from' : 'One-time total'}</p>
          <strong>{inr(m.total)}</strong>
          <span>{m.discount > 0 ? `after a ${inr(m.discount)} discount` : 'before GST where applicable'}</span>
        </div>
        <div>
          <p>Recurring, kept separate</p>
          <strong>
            {m.recurringTotals.year > 0 ? `${inr(m.recurringTotals.year)} / yr` : null}
            {m.recurringTotals.year > 0 && m.recurringTotals.month > 0 ? ' + ' : null}
            {m.recurringTotals.month > 0 ? `${inr(m.recurringTotals.month)} / mo` : null}
            {recurring.length === 0 ? 'None' : null}
          </strong>
          <span>{m.amc.length ? 'Annual maintenance and care' : 'Not in the one-time total'}</span>
        </div>
        <div>
          <p>{m.acceptance ? 'Accepted' : 'Valid until'}</p>
          <strong>{m.acceptance ? m.acceptance.on : m.validUntil}</strong>
          <span>{m.final ? 'Amounts are agreed' : 'Starting prices only'}</span>
        </div>
      </section>

      {m.scope.map((s) => (
        <Section key={s.id} title={s.title} kicker="Included in your fee">
          {s.intro ? <p className="text-ink-2 max-w-[62ch] text-[0.9375rem] leading-relaxed">{s.intro}</p> : null}
          <dl className="pw-scope">
            {s.rows.map((r) => (
              <div key={r.id} className="pw-scope-row">
                <dt>{r.item}</dt>
                <dd>
                  <span>{r.detail}</span>
                  {r.note ? <em>{r.note}</em> : null}
                </dd>
              </div>
            ))}
          </dl>
        </Section>
      ))}

      {m.milestones.length ? (
        <Section title="Milestones" kicker="How the work unfolds">
          <ol className="pw-steps">
            {m.milestones.map((x, i) => (
              <li key={x.id}>
                <span aria-hidden="true">{i + 1}</span>
                <div>
                  <p className="text-ink font-semibold">{x.title}</p>
                  <p className="text-accent text-[0.8125rem] font-semibold">{x.timing}</p>
                  {x.detail ? <p className="text-ink-2 mt-1 text-[0.875rem]">{x.detail}</p> : null}
                </div>
              </li>
            ))}
          </ol>
          {m.timing ? <p className="text-ink-2 mt-5 text-[0.9375rem]">{m.timing}</p> : null}
        </Section>
      ) : null}

      <Section title="Payment terms" kicker="What you pay, and when">
        {m.payment.agreed ? (
          <div className="pw-scroll" role="region" aria-label="Payment schedule" tabIndex={0}>
            <table className="pw-table">
              <caption className="sr-only">Payment schedule</caption>
              <thead>
                <tr>
                  <th scope="col">Stage</th>
                  <th scope="col">When</th>
                  <th scope="col" className="is-r">
                    %
                  </th>
                  <th scope="col" className="is-r">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {m.payment.lines.map((p) => (
                  <tr key={p.label + p.when}>
                    <th scope="row">{p.label}</th>
                    <td>{p.when}</td>
                    <td className="is-r">{p.percent}%</td>
                    <td className="is-r">{inr(p.amount)}</td>
                  </tr>
                ))}
                <tr className="is-total">
                  <th scope="row">Total</th>
                  <td />
                  <td className="is-r">100%</td>
                  <td className="is-r">{inr(m.total)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-ink-2 text-[0.9375rem]">
            {m.automated
              ? 'Payment terms are set out in your final quotation.'
              : 'Payment terms will be confirmed in writing before work begins.'}
          </p>
        )}
        {m.payment.note ? <p className="text-ink-3 mt-3 text-[0.8125rem]">{m.payment.note}</p> : null}
      </Section>

      {recurring.length ? (
        <Section title="Maintenance and recurring costs" kicker="Separate from the one-time total">
          {m.amc.length ? <MoneyTable lines={m.amc} caption="Annual maintenance" /> : null}
          {m.thirdParty.length ? (
            <div className="mt-5">
              <h3 className="text-ink-2 mb-2 text-[0.875rem] font-semibold">Third-party costs</h3>
              <MoneyTable lines={m.thirdParty} caption="Third-party costs" />
            </div>
          ) : null}
          {m.otherRecurring.length ? (
            <div className="mt-5">
              <h3 className="text-ink-2 mb-2 text-[0.875rem] font-semibold">Other recurring charges</h3>
              <MoneyTable lines={m.otherRecurring} caption="Other recurring charges" />
            </div>
          ) : null}
          {m.maintenance ? <p className="text-ink-2 mt-5 max-w-[62ch] text-[0.9375rem]">{m.maintenance}</p> : null}
        </Section>
      ) : null}

      <Section title="Before we start" kicker="What we need, and what is not covered">
        <details className="pw-more" open>
          <summary>What we need from you</summary>
          {m.dependencies.map((d, i) => (
            <div key={i} className="mt-3">
              {d.service ? <p className="text-ink text-[0.875rem] font-semibold">{d.service}</p> : null}
              <ul>
                {d.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          ))}
        </details>
        <details className="pw-more">
          <summary>What is not covered</summary>
          <ul>
            {m.exclusions.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </details>
      </Section>
    </>
  );
}
