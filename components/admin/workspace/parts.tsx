'use client';

import { useId } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/** The workspace's small form pieces: quiet, large enough to touch, labelled. */

export const FIELD =
  'min-h-11 w-full rounded-[var(--radius-md)] bg-surface px-3.5 py-2.5 text-[0.9375rem] text-ink ' +
  'ring-1 ring-inset ring-[var(--hairline-strong)] outline-none transition-shadow ' +
  'focus:ring-2 focus:ring-accent placeholder:text-ink-3';

export function Text({
  label,
  value,
  onChange,
  hint,
  type = 'text',
  placeholder,
  autoComplete,
  inputMode,
  error,
  className,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  inputMode?: 'text' | 'numeric' | 'email' | 'tel';
  error?: string;
  className?: string;
  required?: boolean;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="text-ink mb-1.5 block text-[0.8125rem] font-medium">
        {label}
        {required ? <span className="text-critical"> *</span> : null}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${id}-d` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={cn(FIELD, 'h-11', error && 'ring-critical ring-2')}
      />
      {hint || error ? (
        <p
          id={`${id}-d`}
          className={cn('mt-1.5 text-[0.75rem]', error ? 'text-critical' : 'text-ink-3')}
        >
          {error ?? hint}
        </p>
      ) : null}
    </div>
  );
}

export function Area({
  label,
  value,
  onChange,
  hint,
  rows = 4,
  placeholder,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  rows?: number;
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="text-ink mb-1.5 block text-[0.8125rem] font-medium">
        {label}
      </label>
      <textarea
        id={id}
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={hint ? `${id}-d` : undefined}
        className={cn(FIELD, 'resize-y leading-relaxed')}
      />
      {hint ? (
        <p id={`${id}-d`} className="text-ink-3 mt-1.5 text-[0.75rem]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Choice<T extends string>({
  legend,
  value,
  onChange,
  options,
}: {
  legend: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; hint: string }[];
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="text-ink mb-2 text-[0.8125rem] font-medium">{legend}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              'flex min-h-11 cursor-pointer gap-3 rounded-[var(--radius-md)] p-4 ring-1 transition-colors ring-inset',
              value === o.value
                ? 'bg-accent-wash ring-accent ring-2'
                : 'ring-[var(--hairline-strong)]',
            )}
          >
            <input
              type="radio"
              name={name}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="mt-1 h-4 w-4 accent-[var(--accent)]"
            />
            <span>
              <span className="text-ink block text-[0.9375rem] font-semibold">{o.label}</span>
              <span className="text-ink-3 mt-0.5 block text-[0.8125rem] leading-relaxed">
                {o.hint}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const Btn = ({
  children,
  onClick,
  tone = 'quiet',
  type = 'button',
  disabled,
  className,
  label,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  tone?: 'accent' | 'quiet' | 'ghost' | 'danger';
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
  label?: string;
}) => (
  <button
    type={type}
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    className={cn(
      'inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] px-4 text-[0.875rem] font-semibold whitespace-nowrap transition-colors disabled:opacity-50',
      tone === 'accent' && 'bg-accent text-accent-ink hover:bg-accent-hover',
      tone === 'quiet' &&
        'text-ink hover:bg-sunken ring-1 ring-[var(--hairline-strong)] ring-inset',
      tone === 'ghost' && 'text-ink-2 hover:text-ink hover:bg-sunken',
      tone === 'danger' && 'text-critical hover:bg-critical/10',
      className,
    )}
  >
    {children}
  </button>
);

/** A list of single-line strings the team can add to, edit, reorder and remove. */
export function StringList({
  label,
  hint,
  items,
  onChange,
  addLabel,
  rows = 2,
}: {
  label: string;
  hint?: string;
  items: string[];
  onChange: (v: string[]) => void;
  addLabel: string;
  rows?: number;
}) {
  const move = (i: number, d: number) => {
    const next = [...items];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  return (
    <fieldset>
      <legend className="text-ink text-[0.8125rem] font-medium">{label}</legend>
      {hint ? <p className="text-ink-3 mt-1 text-[0.75rem]">{hint}</p> : null}
      <ul className="mt-3 grid gap-3">
        {items.map((t, i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
            <textarea
              aria-label={`${label} ${i + 1}`}
              value={t}
              rows={rows}
              onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
              className={cn(FIELD, 'resize-y leading-relaxed')}
            />
            <RowTools
              onUp={() => move(i, -1)}
              onDown={() => move(i, 1)}
              onRemove={() => onChange(items.filter((_, j) => j !== i))}
              first={i === 0}
              last={i === items.length - 1}
              what={`${label} ${i + 1}`}
            />
          </li>
        ))}
      </ul>
      <Btn tone="ghost" className="mt-2 -ml-2" onClick={() => onChange([...items, ''])}>
        <Plus className="h-4 w-4" aria-hidden="true" /> {addLabel}
      </Btn>
    </fieldset>
  );
}

export function RowTools({
  onUp,
  onDown,
  onRemove,
  first,
  last,
  what,
}: {
  onUp?: () => void;
  onDown?: () => void;
  onRemove: () => void;
  first?: boolean;
  last?: boolean;
  what: string;
}) {
  const b =
    'text-ink-3 hover:text-ink hover:bg-sunken inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] disabled:opacity-30';
  return (
    <div className="flex flex-col sm:flex-row">
      {onUp ? (
        <button
          type="button"
          className={b}
          onClick={onUp}
          disabled={first}
          aria-label={`Move ${what} up`}
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
      {onDown ? (
        <button
          type="button"
          className={b}
          onClick={onDown}
          disabled={last}
          aria-label={`Move ${what} down`}
        >
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
      <button
        type="button"
        className={cn(b, 'hover:text-critical')}
        onClick={onRemove}
        aria-label={`Remove ${what}`}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function StepHeading({ n, title, lede }: { n: number; title: string; lede: string }) {
  return (
    <header className="mb-8 max-w-[44rem]">
      <p className="text-accent text-[0.75rem] font-semibold tracking-[0.12em] uppercase">
        Step {n} of 4
      </p>
      <h2
        id={`ws-step-${n}`}
        className="text-ink mt-1 font-[family-name:var(--font-display)] text-[1.75rem] leading-tight font-medium tracking-[-0.01em] sm:text-[2rem]"
      >
        {title}
      </h2>
      <p className="text-ink-3 mt-2 text-[0.9375rem] leading-relaxed">{lede}</p>
    </header>
  );
}

export const Divider = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mt-10 border-t border-[var(--hairline)] pt-8 first:mt-0 first:border-0 first:pt-0">
    <h3 className="text-ink mb-4 text-[1.0625rem] font-semibold tracking-[-0.01em]">{title}</h3>
    {children}
  </section>
);
