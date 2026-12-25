import { notFound } from 'next/navigation';
import { Workspace } from '@/components/admin/workspace/workspace';
import { blankState, lineFor, stateFromQuote } from '@/components/admin/workspace/state';
import { qaSave } from '@/app/qa/_actions';
import { FX, FX_CATALOG, FX_TAX_NOTE } from '@/lib/quotes/fixtures';
import { defaultProposal } from '@/lib/quotes/proposal';

export const dynamic = 'force-dynamic';

/**
 * The quote workspace on synthetic data. The page chrome is the admin shell's
 * look without its login: the point is the workspace itself, at every width.
 * Saving validates exactly as the real action does, then answers without a database.
 */
export default async function QaWorkspace({ params }: { params: Promise<{ fx: string }> }) {
  const { fx } = await params;
  const combo = { comboMinServices: 3, comboPercent: 0 };
  let initial;
  let meta = {};
  if (fx === 'blank') {
    initial = blankState();
  } else if (fx === 'new-website') {
    initial = blankState();
    initial.client.name = 'Asha Raman';
    initial.lines = [lineFor(FX_CATALOG.find((c) => c.id === 'landing')!)];
    initial.doc = defaultProposal(initial.lines.map((l) => ({ serviceId: l.serviceId })));
  } else {
    const make = (FX as Record<string, () => { quote: ReturnType<typeof FX.legacy>['quote'] }>)[fx];
    if (!make) notFound();
    const { quote } = make();
    const r = stateFromQuote(quote, FX_CATALOG);
    initial = r.state;
    meta = {
      id: quote.id,
      number: quote.number,
      status: quote.status,
      kind: quote.kind,
      revision: quote.revision,
      legacy: r.legacy,
      locked: quote.status === 'accepted',
    };
  }
  return (
    <div className="bg-ground text-ink min-h-dvh px-4 py-6 sm:px-8">
      <Workspace
        initial={initial}
        meta={meta}
        catalog={FX_CATALOG}
        combo={combo}
        taxNote={FX_TAX_NOTE}
        save={qaSave}
      />
    </div>
  );
}
