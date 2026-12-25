/**
 * Turning chosen services into quotation lines. Pure and shared: the console
 * builder's live preview and the server that saves the quotation run this one
 * function, so what is previewed is what is stored.
 */
import type { CatalogService, Period, PricedService, QuoteItem } from './types';

export const defaultVariant = (svc: CatalogService) =>
  svc.variants.find((v) => v.id === svc.defaultVariant) ?? svc.variants[0]!;

export type ItemInput = {
  serviceId?: string;
  variantId?: string;
  qty?: number;
  /** Console only: a negotiated amount. Never accepted from a public request. */
  unitPrice?: number;
  /** Custom lines only. */
  name?: string;
  unit?: string;
  period?: Period;
  note?: string;
  /** Console only: describes a recurring line as our maintenance (AMC) or a third-party cost. */
  tag?: 'amc' | 'thirdparty';
};

const clampQty = (n: unknown) => Math.min(99, Math.max(1, Math.round(Number(n) || 1)));

export function buildItems(
  catalog: PricedService[],
  inputs: ItemInput[],
  opts: { allowOverride?: boolean; onlyActive?: boolean } = {},
): QuoteItem[] {
  const out: QuoteItem[] = [];
  const seen = new Set<string>();
  for (const [i, input] of inputs.entries()) {
    if (input.serviceId) {
      const svc = catalog.find((s) => s.id === input.serviceId);
      if (!svc || (opts.onlyActive && !svc.active)) continue;
      const variant = svc.variants.find((v) => v.id === input.variantId) ?? defaultVariant(svc);
      const dedupe = `${svc.id}:${variant.id}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      const qty = clampQty(input.qty);
      const unitPrice =
        opts.allowOverride && typeof input.unitPrice === 'number' && input.unitPrice >= 0
          ? input.unitPrice
          : variant.price;
      out.push({
        key: `${svc.id}-${variant.id}`,
        kind: 'service',
        serviceId: svc.id,
        variantId: variant.id,
        name: svc.name,
        label: variant.label,
        unit: svc.unit,
        qty,
        unitPrice,
        amount: unitPrice * qty,
        period: variant.period,
        from: svc.from,
        // Kept as written, tokens and all: the page fills in today's price when it
        // is shown, so an automated quotation never carries a stale one.
        note: input.note || svc.noteTemplate || undefined,
        value: svc.value || undefined,
        ...(opts.allowOverride && input.tag ? { tag: input.tag } : {}),
        gov: svc.govFees
          .filter((g) => !g.variants || g.variants.includes(variant.id))
          .map((g) => ({
            label: g.label,
            amount: g.amount === null ? null : g.amount * qty,
            per: g.per,
            note: g.note,
          })),
      });
    } else if (opts.allowOverride && input.name?.trim()) {
      const unitPrice = Math.max(0, Number(input.unitPrice) || 0);
      const qty = clampQty(input.qty);
      out.push({
        key: `custom-${i}`,
        kind: 'custom',
        name: input.name.trim().slice(0, 160),
        label: '',
        unit: input.unit?.trim().slice(0, 60) || '',
        qty,
        unitPrice,
        amount: unitPrice * qty,
        period: input.period ?? 'once',
        from: false,
        note: input.note?.slice(0, 300),
        ...(input.tag ? { tag: input.tag } : {}),
      });
    }
  }
  return applyIncludes(catalog, out);
}

/**
 * A service that another chosen service already includes (the deed and firm
 * PAN inside a partnership registration, GST inside a company incorporation)
 * is not a separate line: it would charge the client twice for one piece of
 * work. It is dropped, and named on the line that includes it.
 */
export function applyIncludes(catalog: PricedService[], items: QuoteItem[]): QuoteItem[] {
  const names = new Map(catalog.map((s) => [s.id, s.name]));
  const included = new Set<string>();
  for (const it of items) {
    if (it.kind !== 'service' || !it.serviceId) continue;
    catalog.find((s) => s.id === it.serviceId)?.includes.forEach((x) => included.add(x));
  }
  return items
    .filter((it) => !(it.kind === 'service' && it.serviceId && included.has(it.serviceId)))
    .map((it) => {
      const svc = it.serviceId ? catalog.find((s) => s.id === it.serviceId) : undefined;
      return svc?.includes.length
        ? { ...it, includes: svc.includes.map((x) => names.get(x) ?? x) }
        : it;
    });
}
