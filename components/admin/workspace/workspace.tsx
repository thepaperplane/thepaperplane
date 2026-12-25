'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Download, ExternalLink, Eye, FileText, Loader2, Save } from 'lucide-react';
import { ProposalPaper } from '@/components/quote/proposal-paper';
import { ProposalSections, ProposalStory } from '@/components/quote/proposal-web';
import { documentBlocks } from '@/lib/quotes/document';
import { computeTotals, inr } from '@/lib/quotes/pricing';
import { hasBlockers, isWebsiteDevelopment } from '@/lib/quotes/proposal';
import type { PricedService } from '@/lib/quotes/types';
import { cn } from '@/lib/utils';
import { saveWorkspace as realSave } from '@/app/admin/_actions/workspace';
import { Btn } from './parts';
import { ClientStep, PriceStep, ReviewStep, ScopeStep } from './steps';
import {
  FIELD_STEP,
  STEPS,
  computeItems,
  discountFor,
  issuesFor,
  previewModel,
  withLaunch,
  type Combo,
  type StepId,
  type WsState,
} from './state';

export type WorkspaceMeta = {
  id?: string;
  number?: string;
  status?: string;
  kind?: 'indicative' | 'final';
  revision?: number;
  approvedBy?: string | null;
  approvedAt?: string | null;
  updatedAt?: string;
  createdAt?: string;
  /** An old quotation, made before the workspace: its document is left as it was unless the team adds to it. */
  legacy?: boolean;
  locked?: boolean;
};

const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  pending_review: 'Awaiting approval',
  sent: 'Sent',
  viewed: 'Opened by the client',
  final_requested: 'Final requested',
  accepted: 'Accepted',
  declined: 'Declined',
  expired: 'Expired',
  void: 'Void',
};

export function Workspace({
  initial,
  meta,
  catalog,
  combo,
  taxNote,
  save: saveAction = realSave,
}: {
  /** The QA page passes a save that validates and answers without a database. */
  save?: typeof realSave;
  initial: WsState;
  meta: WorkspaceMeta;
  catalog: PricedService[];
  combo: Combo;
  taxNote: string;
}) {
  const router = useRouter();
  const [s, setS] = useState<WsState>(initial);
  const [id, setId] = useState(meta.id);
  const [number, setNumber] = useState(meta.number);
  const [step, setStep] = useState<StepId>('client');
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [preview, setPreview] = useState<'web' | 'a4'>(initial.doc.output);
  const [showPreview, setShowPreview] = useState(false);
  const [recovered, setRecovered] = useState<WsState | null>(null);
  const first = useRef(true);
  const key = `pp-ws:${meta.id ?? 'new'}`;
  const headingRef = useRef<HTMLDivElement>(null);

  /** Every change goes through here so the unsaved marker and the local copy stay honest. */
  const set = useCallback((f: (x: WsState) => WsState) => {
    setS((x) => {
      const n = f(x);
      // A NEW website quotation gets the launch section by default, the moment a website service is chosen.
      // Once it has been added (or removed on purpose) the defaults version is recorded and nothing re-adds it.
      if (
        !n.id &&
        n.doc.defaultsVersion === null &&
        isWebsiteDevelopment(
          n.lines.filter((l) => l.serviceId).map((l) => ({ serviceId: l.serviceId! })),
        )
      )
        return { ...n, doc: withLaunch(n.doc) };
      return n;
    });
    setDirty(true);
    setSaved(null);
  }, []);

  // A copy of unsaved work is kept in this browser only, so a closed tab does not lose it.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const prev = JSON.parse(raw) as { at: number; state: WsState };
        if (JSON.stringify(prev.state) !== JSON.stringify(initial)) setRecovered(prev.state);
      }
    } catch {
      /* private mode: no local copy, nothing lost that was saved */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!dirty) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify({ at: Date.now(), state: s }));
      } catch {
        /* ignore */
      }
    }, 600);
    return () => clearTimeout(t);
  }, [s, dirty, key]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const items = useMemo(() => computeItems(s.lines, catalog), [s.lines, catalog]);
  const discount = discountFor(s, items, combo);
  const t = computeTotals(items, discount);
  const issues = useMemo(() => issuesFor(s, catalog, combo), [s, catalog, combo]);
  const blockers = issues.filter((i) => i.level === 'blocker');
  const stepIssues = (st: StepId) => blockers.filter((i) => FIELD_STEP[i.field] === st).length;

  const { model, blocks } = useMemo(() => {
    const m = previewModel(s, catalog, combo, taxNote, {
      number: number ?? 'PP-Q-PREVIEW',
      status: (meta.status as never) ?? 'draft',
      revision: meta.revision ?? 1,
    });
    return { model: m.model, blocks: documentBlocks(m.model) };
  }, [s, catalog, combo, taxNote, number, meta.status, meta.revision]);

  const save = useCallback(
    (then?: 'stay' | 'open') => {
      setError(null);
      start(async () => {
        const r = await saveAction({
          id,
          client: s.client,
          kind: s.kind,
          validDays: s.validDays,
          discount: s.discount,
          lines: s.lines.map((l) => ({
            ...(l.serviceId
              ? { serviceId: l.serviceId, variantId: l.variantId }
              : { name: l.name, unit: l.unit, period: l.period, note: l.note || undefined }),
            qty: l.qty,
            unitPrice: l.unitPrice,
            ...(l.tag ? { tag: l.tag } : {}),
          })),
          doc: s.doc,
        });
        if (!r.ok) {
          setError(r.error);
          return;
        }
        setId(r.id);
        setNumber(r.number);
        setDirty(false);
        setSaved(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
        try {
          localStorage.removeItem(key);
          localStorage.removeItem('pp-ws:new');
        } catch {
          /* ignore */
        }
        if (!meta.id) router.replace(`/admin/quotes/${r.id}/workspace`);
        if (then === 'open') router.push(`/admin/quotes/${r.id}`);
      });
    },
    [id, s, key, meta.id, router, saveAction],
  );

  // Cmd/Ctrl+S saves; Alt+←/→ moves between steps.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!meta.locked) save('stay');
      }
      if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        const i = STEPS.findIndex((x) => x.id === step);
        const n = STEPS[i + (e.key === 'ArrowRight' ? 1 : -1)];
        if (n) go(n.id);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [save, step, meta.locked]);

  const go = (st: StepId) => {
    setStep(st);
    requestAnimationFrame(() => headingRef.current?.focus());
  };
  const idx = STEPS.findIndex((x) => x.id === step);
  const status = meta.status ?? 'draft';
  const locked = !!meta.locked;
  const common = { s, set, catalog };

  return (
    <div className="ws" data-testid="workspace">
      {/* --- top bar: the document's identity, save state, the one primary action --- */}
      <div className="border-b border-[var(--hairline)] pb-5">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <p className="text-ink-3 text-[0.75rem] font-medium tracking-[0.08em] uppercase">
              Quotation workspace
            </p>
            <h1 className="text-ink mt-1 font-[family-name:var(--font-display)] text-[1.625rem] font-medium tracking-[-0.01em]">
              {number ?? 'New quotation'}
              <span className="text-ink-3 ml-3 font-[family-name:var(--font-sans)] text-[0.9375rem] font-normal">
                {s.client.name || s.client.company || 'Unnamed client'}
              </span>
            </h1>
            <p
              className="text-ink-3 mt-1 text-[0.8125rem]"
              role="status"
              aria-live="polite"
              data-testid="save-state"
            >
              {STATUS_LABEL[status] ?? status} ·{' '}
              {s.kind === 'final' ? 'Final quotation' : 'Estimate'} ·{' '}
              {pending
                ? 'Saving…'
                : dirty
                  ? 'Unsaved changes'
                  : saved
                    ? `Saved at ${saved}`
                    : id
                      ? 'All changes saved'
                      : 'Not saved yet'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Btn
              tone="quiet"
              className="lg:hidden"
              onClick={() => setShowPreview((v) => !v)}
            >
              <Eye className="h-4 w-4" aria-hidden="true" />{' '}
              {showPreview ? 'Back to editing' : 'Preview'}
            </Btn>
            {id ? (
              <>
                <a
                  className="text-ink hover:bg-sunken inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] px-4 text-[0.875rem] font-semibold ring-1 ring-[var(--hairline-strong)] ring-inset"
                  href={`/api/admin/quotes/${id}/pdf`}
                  data-testid="download-pdf"
                >
                  <Download className="h-4 w-4" aria-hidden="true" /> PDF
                </a>
                <Link
                  className="text-ink hover:bg-sunken inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] px-4 text-[0.875rem] font-semibold ring-1 ring-[var(--hairline-strong)] ring-inset"
                  href={`/admin/quotes/${id}`}
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" /> Approval &amp; sending
                </Link>
              </>
            ) : null}
            <Btn
              tone="accent"
              onClick={() => save('stay')}
              disabled={pending || locked}
              label="Save"
            >
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              Save
            </Btn>
          </div>
        </div>
        {locked ? (
          <p
            role="note"
            className="bg-sunken text-ink-2 mt-4 rounded-[var(--radius-md)] px-4 py-3 text-[0.875rem]"
          >
            This quotation was accepted, so it is kept exactly as agreed. You can read it and
            download the PDF, but not change it.
          </p>
        ) : null}
        {meta.legacy ? (
          <p
            role="note"
            className="bg-sunken text-ink-2 mt-4 rounded-[var(--radius-md)] px-4 py-3 text-[0.875rem]"
          >
            This quotation was made before the workspace. Its prices, tax note and wording are
            untouched; nothing is added to it unless you add it here.
          </p>
        ) : null}
        {recovered ? (
          <p
            role="alert"
            className="bg-caution/10 text-ink mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] px-4 py-3 text-[0.875rem]"
          >
            There are unsaved changes from an earlier visit in this browser.
            <span className="flex gap-2">
              <Btn
                tone="quiet"
                onClick={() => {
                  setS(recovered);
                  setDirty(true);
                  setRecovered(null);
                }}
              >
                Restore them
              </Btn>
              <Btn
                tone="ghost"
                onClick={() => {
                  try {
                    localStorage.removeItem(key);
                  } catch {
                    /* ignore */
                  }
                  setRecovered(null);
                }}
              >
                Discard
              </Btn>
            </span>
          </p>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="bg-critical/10 text-critical mt-4 rounded-[var(--radius-md)] px-4 py-3 text-[0.875rem]"
            data-testid="save-error"
          >
            {error}
          </p>
        ) : null}
      </div>

      <div className="grid gap-x-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,44rem)]">
        <div className={cn('min-w-0 pb-24', showPreview && 'hidden lg:block')}>
          {/* --- stepper --- */}
          <nav aria-label="Quotation steps" className="border-b border-[var(--hairline)]">
            <ol className="-mb-px flex gap-1 overflow-x-auto" data-testid="stepper">
              {STEPS.map((st, i) => {
                const active = st.id === step;
                const n = stepIssues(st.id);
                return (
                  <li key={st.id} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => go(st.id)}
                      aria-current={active ? 'step' : undefined}
                      className={cn(
                        'flex min-h-12 items-center gap-2.5 border-b-2 px-3 text-[0.875rem] font-medium whitespace-nowrap sm:px-4',
                        active
                          ? 'border-ink text-ink'
                          : 'text-ink-3 hover:text-ink border-transparent',
                      )}
                    >
                      <span
                        className={cn(
                          'grid h-6 w-6 place-items-center rounded-full text-[0.75rem] tabular-nums',
                          active
                            ? 'bg-ink text-ground'
                            : 'ring-1 ring-[var(--hairline-strong)] ring-inset',
                        )}
                        aria-hidden="true"
                      >
                        {i + 1}
                      </span>
                      <span className="hidden sm:inline">{st.label}</span>
                      <span className="sm:hidden">{st.short}</span>
                      {n > 0 ? (
                        <span
                          className="bg-critical ml-0.5 h-2 w-2 rounded-full"
                          role="img"
                          aria-label={`${n} to fix`}
                        />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          <fieldset disabled={locked} className="min-w-0 border-0 p-0">
            <div
              ref={headingRef}
              tabIndex={-1}
              className="pt-10 outline-none"
              aria-labelledby={`ws-step-${idx + 1}`}
            >
              {step === 'client' ? <ClientStep {...common} issues={issues} /> : null}
              {step === 'scope' ? <ScopeStep {...common} /> : null}
              {step === 'price' ? (
                <PriceStep
                  {...common}
                  issues={issues}
                  totals={{ once: t.once, month: t.month, year: t.year, discount, total: t.dueNow }}
                />
              ) : null}
              {step === 'review' ? (
                <ReviewStep s={s} set={set} issues={issues} goTo={go} total={t.dueNow} />
              ) : null}
            </div>
          </fieldset>

          <div className="bg-ground/95 sticky bottom-0 mt-12 flex items-center justify-between gap-3 border-t border-[var(--hairline)] py-4 backdrop-blur">
            <Btn
              tone="ghost"
              onClick={() => go(STEPS[Math.max(0, idx - 1)]!.id)}
              disabled={idx === 0}
            >
              Back
            </Btn>
            <p className="text-ink-3 hidden text-[0.8125rem] tabular-nums sm:block">
              {inr(t.dueNow)} one-time{t.year ? ` · ${inr(t.year)}/yr` : ''}
              {t.month ? ` · ${inr(t.month)}/mo` : ''}
            </p>
            {idx < STEPS.length - 1 ? (
              <Btn tone="accent" onClick={() => go(STEPS[idx + 1]!.id)}>
                Continue
              </Btn>
            ) : (
              <Btn
                tone="accent"
                onClick={() => save('open')}
                disabled={pending || locked || hasBlockers(issues)}
              >
                <Check className="h-4 w-4" aria-hidden="true" /> Save &amp; go to approval
              </Btn>
            )}
          </div>
        </div>

        {/* --- live preview: the real renderers, on the same model the PDF is made from --- */}
        <aside
          aria-label="Live preview"
          className={cn(
            'border-[var(--hairline)] lg:border-l lg:pl-8',
            !showPreview && 'hidden lg:block',
          )}
        >
          <div className="sticky top-4 grid max-h-[calc(100vh-2rem)] grid-rows-[auto_minmax(0,1fr)] gap-4 pt-6 lg:pt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Preview style"
                className="bg-sunken inline-flex rounded-full p-1"
              >
                {(['web', 'a4'] as const).map((v) => (
                  <button
                    key={v}
                    role="tab"
                    type="button"
                    aria-selected={preview === v}
                    onClick={() => setPreview(v)}
                    className={cn(
                      'min-h-9 rounded-full px-4 text-[0.8125rem] font-semibold',
                      preview === v ? 'bg-surface text-ink shadow-sm' : 'text-ink-3 hover:text-ink',
                    )}
                  >
                    {v === 'web' ? 'Web proposal' : 'A4 document'}
                  </button>
                ))}
              </div>
              <p className="text-ink-3 inline-flex items-center gap-1.5 text-[0.75rem]">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" /> What the client will read
              </p>
            </div>
            <div
              className="min-h-0 overflow-auto rounded-[var(--radius-md)] ring-1 ring-[var(--hairline)] ring-inset"
              data-testid="preview"
              tabIndex={0}
              aria-label="Preview of the quotation"
            >
              {preview === 'a4' ? (
                <div className="bg-sunken p-3 sm:p-5">
                  <ProposalPaper model={model} blocks={blocks} previewNote />
                </div>
              ) : (
                <div className="bg-ground p-5 sm:p-7">
                  <ProposalStory m={model} />
                  <ProposalSections m={model} />
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
