import type { QuoteItem } from './types';

/** The combination discount (see Settings → Quotations). Pure, so the console preview can use it. */
export function comboDiscount(
  items: QuoteItem[],
  s: { comboMinServices: number; comboPercent: number },
): number {
  if (!s.comboPercent || s.comboPercent <= 0) return 0;
  const services = items.filter((i) => i.kind === 'service' && i.period === 'once');
  if (services.length < s.comboMinServices) return 0;
  const once = services.reduce((n, i) => n + i.amount, 0);
  return Math.round((once * Math.min(s.comboPercent, 30)) / 100);
}
