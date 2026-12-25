'use client';

import { useMemo, useState } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { inr } from '@/lib/quotes/pricing';
import {
  LAUNCH_DEFAULTS_VERSION,
  type Issue,
  type ProposalDoc,
  type ScopeSection,
} from '@/lib/quotes/proposal';
import { CATEGORIES, type PricedService } from '@/lib/quotes/types';
import { cn } from '@/lib/utils';
import {
  Area,
  Btn,
  Choice,
  Divider,
  FIELD,
  RowTools,
  StepHeading,
  StringList,
  Text,
} from './parts';
import {
  customLine,
  lineFor,
  uid,
  withLaunch,
  type StepId,
  type WsLine,
  type WsState,
} from './state';

type P = { s: WsState; set: (f: (s: WsState) => WsState) => void; catalog: PricedService[] };
const doc = (set: P['set'], f: (d: ProposalDoc) => ProposalDoc) =>
  set((s) => ({ ...s, doc: f(s.doc) }));
const field = (issues: Issue[], f: string) =>
  issues.find((i) => i.field === f && i.level === 'blocker')?.message;

/* ------------------------------------------------------------------ 1 ---- */

export function ClientStep({ s, set, issues }: P & { issues: Issue[] }) {
  const c = (k: keyof WsState['client']) => (v: string) =>
    set((x) => ({ ...x, client: { ...x.client, [k]: v } }));
  return (
    <>
      <StepHeading
        n={1}
        title="Client & requirements"
        lede="A name is enough to make a private link. Add an email or phone only if you want to send it from here."
      />
      <div className="grid max-w-[44rem] gap-5 sm:grid-cols-2">
        <Text label="Client name" value={s.client.name} onChange={c('name')} autoComplete="off" />
        <Text label="Company" value={s.client.company} onChange={c('company')} autoComplete="off" />
        <Text
          label="Email"
          type="email"
          inputMode="email"
          value={s.client.email}
          onChange={c('email')}
          error={field(issues, 'email')}
          hint="Optional."
        />
        <Text
          label="Phone / WhatsApp"
          type="tel"
          inputMode="tel"
          value={s.client.phone}
          onChange={c('phone')}
          hint="Optional."
        />
        <Area
          className="sm:col-span-2"
          label="What they asked for"
          value={s.client.requirement}
          onChange={c('requirement')}
          rows={4}
          hint="Their words, or yours. Kept on the quotation for the team; not printed on it."
        />
      </div>
      <Divider title="Kind of quotation">
        <div className="max-w-[44rem]">
          <Choice
            legend="What the client will read"
            value={s.kind}
            onChange={(kind) => set((x) => ({ ...x, kind }))}
            options={[
              {
                value: 'indicative',
                label: 'Estimate',
                hint: 'Starting prices only. It cannot be accepted; the final follows.',
              },
              {
                value: 'final',
                label: 'Final quotation',
                hint: 'Fixed, agreed amounts. The client can accept it.',
              },
            ]}
          />
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <Text
              label="Valid for (days)"
              type="number"
              inputMode="numeric"
              value={String(s.validDays)}
              onChange={(v) => set((x) => ({ ...x, validDays: Math.round(Number(v)) || 0 }))}
              error={field(issues, 'validity')}
            />
          </div>
          <Area
            className="mt-5"
            label="A note to the client"
            value={s.client.note}
            onChange={c('note')}
            rows={3}
            hint="Shown at the top of the quotation."
          />
        </div>
      </Divider>
    </>
  );
}

/* ------------------------------------------------------------------ 2 ---- */

export function ScopeStep({ s, set, catalog }: P) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('web');
  const chosen = new Map(s.lines.filter((l) => l.serviceId).map((l) => [l.serviceId!, l]));
  const shown = useMemo(
    () =>
      catalog
        .filter((x) => x.active)
        .filter((x) =>
          q ? `${x.name} ${x.line}`.toLowerCase().includes(q.toLowerCase()) : x.cat === cat,
        ),
    [catalog, q, cat],
  );
  const toggle = (svc: PricedService) =>
    set((x) => {
      const has = x.lines.some((l) => l.serviceId === svc.id);
      const lines = has
        ? x.lines.filter((l) => l.serviceId !== svc.id)
        : [...x.lines, lineFor(svc)];
      return { ...x, lines };
    });

  return (
    <>
      <StepHeading
        n={2}
        title="Scope & deliverables"
        lede="Choose what is being quoted, then say in your own words what the client gets. The catalogue’s own descriptions are added to the document for you."
      />
      <Divider title="Services">
        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Service categories"
        >
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              role="tab"
              type="button"
              aria-selected={!q && cat === c.id}
              onClick={() => {
                setQ('');
                setCat(c.id);
              }}
              className={cn(
                'min-h-11 rounded-full px-4 text-[0.875rem] font-semibold',
                !q && cat === c.id
                  ? 'bg-ink text-ground'
                  : 'text-ink-2 hover:bg-sunken ring-1 ring-[var(--hairline-strong)] ring-inset',
              )}
            >
              {c.label}
            </button>
          ))}
          <div className="relative ml-auto w-full sm:w-64">
            <Search
              className="text-ink-3 pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search services"
              placeholder="Search services"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className={cn(FIELD, 'pl-9')}
            />
          </div>
        </div>
        <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
          {shown.map((svc) => {
            const on = chosen.has(svc.id);
            return (
              <li key={svc.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggle(svc)}
                  className="hover:bg-sunken grid min-h-14 w-full grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-4 px-2 py-3 text-left"
                >
                  <span
                    className={cn(
                      'grid h-5 w-5 place-items-center rounded-[5px] ring-1 ring-inset',
                      on
                        ? 'bg-accent text-accent-ink ring-accent'
                        : 'ring-[var(--hairline-strong)]',
                    )}
                    aria-hidden="true"
                  >
                    {on ? <Check className="h-3.5 w-3.5" /> : null}
                  </span>
                  <span>
                    <span className="text-ink block text-[0.9375rem] font-medium">{svc.name}</span>
                    <span className="text-ink-3 block text-[0.8125rem]">{svc.line}</span>
                  </span>
                  <span className="text-ink-3 text-[0.8125rem] tabular-nums">
                    {svc.from ? 'from ' : ''}
                    {inr(svc.variants[0]?.price ?? 0)}
                  </span>
                </button>
              </li>
            );
          })}
          {shown.length === 0 ? (
            <li className="text-ink-3 px-2 py-6 text-[0.875rem]">Nothing matches.</li>
          ) : null}
        </ul>
        <p className="text-ink-3 mt-3 text-[0.8125rem]" aria-live="polite">
          {s.lines.length} line{s.lines.length === 1 ? '' : 's'} chosen. Prices are set in the next
          step.
        </p>
      </Divider>

      <Divider title="The project, in a few lines">
        <div className="grid max-w-[44rem] gap-5">
          <Text
            label="Title"
            value={s.doc.title}
            onChange={(v) => doc(set, (d) => ({ ...d, title: v }))}
            placeholder="Defaults to the services quoted"
          />
          <Area
            label="Project story"
            value={s.doc.story}
            onChange={(v) => doc(set, (d) => ({ ...d, story: v }))}
            rows={4}
            hint="Why the client is doing this. Shown at the top of the web proposal."
          />
          <StringList
            label="Goals"
            items={s.doc.goals}
            onChange={(goals) => doc(set, (d) => ({ ...d, goals }))}
            addLabel="Add a goal"
            rows={1}
          />
        </div>
      </Divider>

      <Divider title="Scope sections">
        <p className="text-ink-3 mb-5 max-w-[44rem] text-[0.875rem] leading-relaxed">
          Tables the client reads as part of what they are buying. Everything here is editable on
          this quotation alone.
        </p>
        <SectionsEditor s={s} set={set} />
      </Divider>

      <Divider title="What we need, and what is not covered">
        <div className="grid max-w-[44rem] gap-8">
          <StringList
            label="What we need from the client"
            items={s.doc.dependencies}
            onChange={(dependencies) => doc(set, (d) => ({ ...d, dependencies }))}
            addLabel="Add a dependency"
          />
          <StringList
            label="Exclusions"
            items={s.doc.exclusions}
            onChange={(exclusions) => doc(set, (d) => ({ ...d, exclusions }))}
            addLabel="Add an exclusion"
          />
        </div>
      </Divider>
    </>
  );
}

function SectionsEditor({ s, set }: Pick<P, 's' | 'set'>) {
  const secs = s.doc.scope;
  const setSec = (id: string, f: (x: ScopeSection) => ScopeSection) =>
    doc(set, (d) => ({ ...d, scope: d.scope.map((x) => (x.id === id ? f(x) : x)) }));
  const hasLaunch = secs.some((x) => x.source === 'default:launch');
  const move = (i: number, dir: number) =>
    doc(set, (d) => {
      const next = [...d.scope];
      const j = i + dir;
      if (j < 0 || j >= next.length) return d;
      [next[i], next[j]] = [next[j]!, next[i]!];
      return { ...d, scope: next };
    });
  return (
    <div className="grid gap-6">
      {secs.map((sec, i) => (
        <details
          key={sec.id}
          open={secs.length <= 2 || sec.source === 'team'}
          className="group rounded-[var(--radius-md)] ring-1 ring-[var(--hairline-strong)] ring-inset"
        >
          <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-4 py-3">
            <span>
              <span className="text-ink block text-[0.9375rem] font-semibold">
                {sec.title || 'Untitled section'}
              </span>
              <span className="text-ink-3 block text-[0.75rem]">
                {sec.rows.length} row{sec.rows.length === 1 ? '' : 's'}
                {sec.source === 'default:launch'
                  ? ` · default wording v${sec.version}, edited freely on this quotation`
                  : ''}
              </span>
            </span>
            <RowTools
              what={sec.title || 'section'}
              first={i === 0}
              last={i === secs.length - 1}
              onUp={() => move(i, -1)}
              onDown={() => move(i, 1)}
              onRemove={() =>
                doc(set, (d) => ({ ...d, scope: d.scope.filter((x) => x.id !== sec.id) }))
              }
            />
          </summary>
          <div className="grid gap-5 border-t border-[var(--hairline)] p-4">
            <Text
              label="Section title"
              value={sec.title}
              onChange={(v) => setSec(sec.id, (x) => ({ ...x, title: v }))}
            />
            <Area
              label="Introduction"
              rows={2}
              value={sec.intro ?? ''}
              onChange={(v) => setSec(sec.id, (x) => ({ ...x, intro: v }))}
            />
            <ul className="grid gap-5">
              {sec.rows.map((r, ri) => (
                <li
                  key={r.id}
                  className="grid gap-3 border-l-2 border-[var(--hairline-strong)] pl-4"
                >
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                    <Text
                      label={`Item ${ri + 1}`}
                      value={r.item}
                      onChange={(v) =>
                        setSec(sec.id, (x) => ({
                          ...x,
                          rows: x.rows.map((y) => (y.id === r.id ? { ...y, item: v } : y)),
                        }))
                      }
                    />
                    <div className="pt-6">
                      <RowTools
                        what={`item ${ri + 1}`}
                        first={ri === 0}
                        last={ri === sec.rows.length - 1}
                        onUp={() =>
                          setSec(sec.id, (x) => {
                            const rows = [...x.rows];
                            if (ri > 0) [rows[ri - 1], rows[ri]] = [rows[ri]!, rows[ri - 1]!];
                            return { ...x, rows };
                          })
                        }
                        onDown={() =>
                          setSec(sec.id, (x) => {
                            const rows = [...x.rows];
                            if (ri < rows.length - 1)
                              [rows[ri + 1], rows[ri]] = [rows[ri]!, rows[ri + 1]!];
                            return { ...x, rows };
                          })
                        }
                        onRemove={() =>
                          setSec(sec.id, (x) => ({
                            ...x,
                            rows: x.rows.filter((y) => y.id !== r.id),
                          }))
                        }
                      />
                    </div>
                  </div>
                  <Area
                    label="What we do"
                    rows={3}
                    value={r.detail}
                    onChange={(v) =>
                      setSec(sec.id, (x) => ({
                        ...x,
                        rows: x.rows.map((y) => (y.id === r.id ? { ...y, detail: v } : y)),
                      }))
                    }
                  />
                  <Area
                    label="Dependency and limits"
                    rows={2}
                    value={r.note ?? ''}
                    onChange={(v) =>
                      setSec(sec.id, (x) => ({
                        ...x,
                        rows: x.rows.map((y) => (y.id === r.id ? { ...y, note: v } : y)),
                      }))
                    }
                  />
                </li>
              ))}
            </ul>
            <div>
              <Btn
                tone="ghost"
                className="-ml-2"
                onClick={() =>
                  setSec(sec.id, (x) => ({
                    ...x,
                    rows: [...x.rows, { id: uid(), item: '', detail: '', note: '' }],
                  }))
                }
              >
                <Plus className="h-4 w-4" aria-hidden="true" /> Add a row
              </Btn>
            </div>
          </div>
        </details>
      ))}
      <div className="flex flex-wrap gap-2">
        <Btn
          onClick={() =>
            doc(set, (d) => ({
              ...d,
              scope: [
                ...d.scope,
                {
                  id: uid(),
                  title: '',
                  intro: '',
                  rows: [{ id: uid(), item: '', detail: '' }],
                  source: 'team',
                },
              ],
            }))
          }
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Add a section
        </Btn>
        {!hasLaunch ? (
          <Btn tone="quiet" onClick={() => doc(set, withLaunch)}>
            {s.doc.defaultsVersion ? 'Restore' : 'Add'} the “Launch, Search Visibility &amp; Handover” section (v{LAUNCH_DEFAULTS_VERSION})
          </Btn>
        ) : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ 3 ---- */

export function PriceStep({
  s,
  set,
  catalog,
  issues,
  totals,
}: P & {
  issues: Issue[];
  totals: { once: number; month: number; year: number; discount: number; total: number };
}) {
  const upd = (id: string, patch: Partial<WsLine>) =>
    set((x) => ({ ...x, lines: x.lines.map((l) => (l.uid === id ? { ...l, ...patch } : l)) }));
  const svcOf = (l: WsLine) => catalog.find((c) => c.id === l.serviceId);
  const p = s.doc.payment;
  const pct = p.reduce((n, r) => n + (Number(r.percent) || 0), 0);
  return (
    <>
      <StepHeading
        n={3}
        title="Price, AMC & milestones"
        lede="List prices fill in for you; change any to the agreed amount. Maintenance (AMC) and third-party costs stay out of the one-time total."
      />
      <Divider title="Lines">
        {s.lines.length === 0 ? (
          <p className="text-ink-3 text-[0.9375rem]">
            No services chosen yet. Go back to Scope &amp; deliverables.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
            {s.lines.map((l) => {
              const svc = svcOf(l);
              return (
                <li
                  key={l.uid}
                  className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_6rem_9rem_auto] md:items-end"
                >
                  <div className="grid gap-2">
                    {svc ? (
                      <p className="text-ink text-[0.9375rem] font-medium">{svc.name}</p>
                    ) : (
                      <Text
                        label="Custom line"
                        value={l.name}
                        onChange={(v) => upd(l.uid, { name: v })}
                      />
                    )}
                    {svc && svc.variants.length > 1 ? (
                      <select
                        aria-label={`Option for ${svc.name}`}
                        className={FIELD}
                        value={l.variantId}
                        onChange={(e) => {
                          const v = svc.variants.find((x) => x.id === e.target.value)!;
                          upd(l.uid, { variantId: v.id, unitPrice: v.price, period: v.period });
                        }}
                      >
                        {svc.variants.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label || 'Standard'} — {inr(v.price)}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    {l.period !== 'once' ? (
                      <label className="text-ink-2 flex items-center gap-2 text-[0.8125rem]">
                        Shown as
                        <select
                          className={cn(FIELD, 'h-11 w-auto')}
                          value={l.tag ?? ''}
                          onChange={(e) =>
                            upd(l.uid, { tag: (e.target.value || undefined) as WsLine['tag'] })
                          }
                          aria-label="How this recurring line is described"
                        >
                          <option value="">Default for this service</option>
                          <option value="amc">Annual maintenance (AMC)</option>
                          <option value="thirdparty">Third-party cost</option>
                        </select>
                      </label>
                    ) : null}
                    {!svc ? (
                      <div className="flex flex-wrap items-end gap-3">
                        <label className="text-ink-2 text-[0.8125rem]">
                          Billed
                          <select
                            className={cn(FIELD, 'mt-1 w-auto')}
                            value={l.period}
                            onChange={(e) =>
                              upd(l.uid, { period: e.target.value as WsLine['period'] })
                            }
                          >
                            <option value="once">Once</option>
                            <option value="year">Every year</option>
                            <option value="month">Every month</option>
                          </select>
                        </label>
                        <Text
                          label="Unit (optional)"
                          value={l.unit}
                          onChange={(v) => upd(l.uid, { unit: v })}
                          className="w-40"
                        />
                        <Text
                          label="Note"
                          value={l.note}
                          onChange={(v) => upd(l.uid, { note: v })}
                          className="min-w-48 flex-1"
                        />
                      </div>
                    ) : null}
                  </div>
                  <Text
                    label="Qty"
                    type="number"
                    inputMode="numeric"
                    value={String(l.qty)}
                    onChange={(v) =>
                      upd(l.uid, { qty: Math.min(99, Math.max(1, Math.round(Number(v)) || 1)) })
                    }
                  />
                  <Text
                    label="Price each (₹)"
                    type="number"
                    inputMode="numeric"
                    value={String(l.unitPrice)}
                    onChange={(v) => upd(l.uid, { unitPrice: Math.max(0, Number(v) || 0) })}
                  />
                  <div className="flex items-center justify-between gap-3 md:justify-end">
                    <span className="text-ink text-[0.9375rem] font-semibold tabular-nums">
                      {inr(l.unitPrice * l.qty)}
                    </span>
                    <RowTools
                      what={svc?.name ?? (l.name || 'line')}
                      onRemove={() =>
                        set((x) => ({ ...x, lines: x.lines.filter((y) => y.uid !== l.uid) }))
                      }
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div className="mt-3">
          <Btn
            tone="ghost"
            className="-ml-2"
            onClick={() => set((x) => ({ ...x, lines: [...x.lines, customLine()] }))}
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Add a custom line
          </Btn>
        </div>
        {field(issues, 'items') ? (
          <p role="alert" className="text-critical mt-2 text-[0.8125rem]">
            {field(issues, 'items')}
          </p>
        ) : null}

        <dl className="mt-6 ml-auto grid max-w-[22rem] gap-2 text-[0.9375rem]">
          <Row k="One-time subtotal" v={inr(totals.once)} />
          <div className="grid grid-cols-2 items-center gap-3">
            <dt className="text-ink-2">Discount (₹)</dt>
            <dd>
              <input
                aria-label="Discount in rupees"
                inputMode="numeric"
                placeholder="Automatic"
                value={s.discount}
                onChange={(e) =>
                  set((x) => ({ ...x, discount: e.target.value.replace(/[^\d.]/g, '') }))
                }
                className={cn(FIELD, 'text-right tabular-nums')}
              />
            </dd>
          </div>
          {field(issues, 'discount') ? (
            <p role="alert" className="text-critical text-[0.8125rem]">
              {field(issues, 'discount')}
            </p>
          ) : null}
          <Row k="One-time total" v={inr(totals.total)} strong />
          {totals.year > 0 ? <Row k="Yearly, kept separate" v={inr(totals.year)} /> : null}
          {totals.month > 0 ? <Row k="Monthly, kept separate" v={inr(totals.month)} /> : null}
        </dl>
      </Divider>

      <Divider title="Payment terms">
        <p className="text-ink-3 mb-4 max-w-[44rem] text-[0.875rem]">
          Only what you and the client have agreed. Leave it empty and the document says the terms
          are confirmed in writing before work begins.
        </p>
        <ul className="grid gap-4">
          {p.map((r, i) => (
            <li
              key={r.id}
              className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_6rem_minmax(0,1.4fr)_auto] sm:items-end"
            >
              <Text
                label="Stage"
                value={r.label}
                onChange={(v) =>
                  doc(set, (d) => ({
                    ...d,
                    payment: d.payment.map((x) => (x.id === r.id ? { ...x, label: v } : x)),
                  }))
                }
              />
              <Text
                label="%"
                type="number"
                inputMode="numeric"
                value={String(r.percent)}
                onChange={(v) =>
                  doc(set, (d) => ({
                    ...d,
                    payment: d.payment.map((x) =>
                      x.id === r.id ? { ...x, percent: Number(v) || 0 } : x,
                    ),
                  }))
                }
              />
              <Text
                label="When"
                value={r.when}
                onChange={(v) =>
                  doc(set, (d) => ({
                    ...d,
                    payment: d.payment.map((x) => (x.id === r.id ? { ...x, when: v } : x)),
                  }))
                }
              />
              <RowTools
                what={`stage ${i + 1}`}
                onRemove={() =>
                  doc(set, (d) => ({ ...d, payment: d.payment.filter((x) => x.id !== r.id) }))
                }
              />
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Btn
            tone="ghost"
            className="-ml-2"
            onClick={() =>
              doc(set, (d) => ({
                ...d,
                payment: [...d.payment, { id: uid(), label: '', percent: 0, when: '' }],
              }))
            }
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Add a stage
          </Btn>
          {p.length ? (
            <p
              className={cn(
                'text-[0.875rem] font-semibold tabular-nums',
                pct === 100 ? 'text-positive' : 'text-critical',
              )}
              role="status"
            >
              {pct}% of 100%{pct === 100 ? ' — adds up' : ''}
            </p>
          ) : null}
        </div>
        <Area
          className="mt-5 max-w-[44rem]"
          label="A note on payment"
          rows={2}
          value={s.doc.paymentNote}
          onChange={(v) => doc(set, (d) => ({ ...d, paymentNote: v }))}
        />
      </Divider>

      <Divider title="Milestones and timing">
        <ul className="grid gap-4">
          {s.doc.milestones.map((m, i) => (
            <li
              key={m.id}
              className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_minmax(0,1.4fr)_auto] sm:items-end"
            >
              <Text
                label="Milestone"
                value={m.title}
                onChange={(v) =>
                  doc(set, (d) => ({
                    ...d,
                    milestones: d.milestones.map((x) => (x.id === m.id ? { ...x, title: v } : x)),
                  }))
                }
              />
              <Text
                label="Timing"
                value={m.timing}
                placeholder="Week 1–2"
                onChange={(v) =>
                  doc(set, (d) => ({
                    ...d,
                    milestones: d.milestones.map((x) => (x.id === m.id ? { ...x, timing: v } : x)),
                  }))
                }
              />
              <Text
                label="Detail"
                value={m.detail ?? ''}
                onChange={(v) =>
                  doc(set, (d) => ({
                    ...d,
                    milestones: d.milestones.map((x) => (x.id === m.id ? { ...x, detail: v } : x)),
                  }))
                }
              />
              <RowTools
                what={`milestone ${i + 1}`}
                onRemove={() =>
                  doc(set, (d) => ({ ...d, milestones: d.milestones.filter((x) => x.id !== m.id) }))
                }
              />
            </li>
          ))}
        </ul>
        <Btn
          tone="ghost"
          className="mt-2 -ml-2"
          onClick={() =>
            doc(set, (d) => ({
              ...d,
              milestones: [...d.milestones, { id: uid(), title: '', timing: '' }],
            }))
          }
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Add a milestone
        </Btn>
        <div className="mt-6 grid max-w-[44rem] gap-5">
          <Area
            label="Overall timing"
            rows={2}
            value={s.doc.timing}
            onChange={(v) => doc(set, (d) => ({ ...d, timing: v }))}
          />
          <Area
            label="Maintenance (AMC) in a few lines"
            rows={3}
            value={s.doc.maintenance}
            onChange={(v) => doc(set, (d) => ({ ...d, maintenance: v }))}
          />
        </div>
      </Divider>
    </>
  );
}

const Row = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => (
  <div
    className={cn(
      'flex justify-between gap-6',
      strong && 'border-t border-[var(--hairline-strong)] pt-2',
    )}
  >
    <dt className={strong ? 'text-ink font-semibold' : 'text-ink-2'}>{k}</dt>
    <dd
      className={cn('tabular-nums', strong ? 'text-ink text-[1.125rem] font-semibold' : 'text-ink')}
    >
      {v}
    </dd>
  </div>
);

/* ------------------------------------------------------------------ 4 ---- */

export function ReviewStep({
  s,
  set,
  issues,
  goTo,
  total,
}: Pick<P, 's' | 'set'> & { issues: Issue[]; goTo: (id: StepId) => void; total: number }) {
  const where: Record<string, StepId> = {
    client: 'client',
    email: 'client',
    validity: 'client',
    scope: 'scope',
    items: 'price',
    discount: 'price',
    payment: 'price',
    milestones: 'price',
  };
  const sig = (side: 'client' | 'company', k: 'name' | 'designation') => (v: string) =>
    doc(set, (d) => ({
      ...d,
      signatories: { ...d.signatories, [side]: { ...d.signatories[side], [k]: v } },
    }));
  return (
    <>
      <StepHeading
        n={4}
        title="Review & output"
        lede="Check it reads the way you want, choose how the client first sees it, and save. Sending and approval stay on the quotation page."
      />
      <Divider title="Checks">
        {issues.length === 0 ? (
          <p
            className="text-positive flex items-center gap-2 text-[0.9375rem] font-medium"
            role="status"
          >
            <Check className="h-4 w-4" aria-hidden="true" /> Nothing to fix. Total one-time{' '}
            {inr(total)}.
          </p>
        ) : (
          <ul
            className="divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]"
            aria-live="polite"
          >
            {issues.map((i, n) => (
              <li key={n} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <p className="text-[0.9375rem]">
                  <span
                    className={cn(
                      'mr-2 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold uppercase',
                      i.level === 'blocker'
                        ? 'bg-critical/10 text-critical'
                        : 'bg-caution/10 text-caution',
                    )}
                  >
                    {i.level === 'blocker' ? 'Fix' : 'Note'}
                  </span>
                  {i.message}
                </p>
                <Btn tone="ghost" onClick={() => goTo(where[i.field] ?? 'client')}>
                  Go to it
                </Btn>
              </li>
            ))}
          </ul>
        )}
      </Divider>
      <Divider title="How the client first sees it">
        <div className="max-w-[44rem]">
          <Choice
            legend="Opens as"
            value={s.doc.output}
            onChange={(output) => doc(set, (d) => ({ ...d, output }))}
            options={[
              {
                value: 'web',
                label: 'Web proposal',
                hint: 'An editorial page: story, scope, milestones, price and actions.',
              },
              {
                value: 'a4',
                label: 'A4 document',
                hint: 'The traditional letterhead quotation, ready to print or sign.',
              },
            ]}
          />
          <p className="text-ink-3 mt-3 text-[0.8125rem]">
            The client can switch between the two, and download the PDF, either way.
          </p>
        </div>
      </Divider>
      <Divider title="Signature blocks">
        <p className="text-ink-3 mb-4 max-w-[44rem] text-[0.875rem]">
          Printed names only. The signature space is always left blank to sign by hand.
        </p>
        <div className="grid max-w-[44rem] gap-5 sm:grid-cols-2">
          <Text
            label="Client: name"
            value={s.doc.signatories.client.name}
            onChange={sig('client', 'name')}
            placeholder={s.client.name}
          />
          <Text
            label="Client: designation"
            value={s.doc.signatories.client.designation}
            onChange={sig('client', 'designation')}
          />
          <Text
            label="The Paper Plane: name"
            value={s.doc.signatories.company.name}
            onChange={sig('company', 'name')}
          />
          <Text
            label="The Paper Plane: designation"
            value={s.doc.signatories.company.designation}
            onChange={sig('company', 'designation')}
          />
        </div>
      </Divider>
    </>
  );
}
