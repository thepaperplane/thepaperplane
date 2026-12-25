import { notFound } from 'next/navigation';
import { QuoteView } from '@/components/quote/quote-view';
import QuoteLayout from '@/app/q/layout';
import { FX, FX_ADDONS, FX_CATALOG, FX_TAX_NOTE } from '@/lib/quotes/fixtures';
import { buildProposalModel, readProposal } from '@/lib/quotes/proposal';

export const metadata = {
  title: 'Your quotation (QA fixture)',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

/** The client's quotation page for a synthetic fixture. No database, no token, no event, no message. */
export default async function QaClient({
  params,
  searchParams,
}: {
  params: Promise<{ fx: string }>;
  searchParams: Promise<{ style?: string }>;
}) {
  const { fx } = await params;
  const { style } = await searchParams;
  const make = (FX as Record<string, () => { quote: ReturnType<typeof FX.legacy>['quote'] }>)[fx];
  if (!make) notFound();
  const { quote } = make();
  const doc = readProposal(quote.answers);
  const proposal = doc
    ? buildProposalModel({
        quote,
        catalog: FX_CATALOG,
        doc,
        addons: FX_ADDONS,
        taxNote: FX_TAX_NOTE,
        company: { name: 'The Paper Plane' },
      })
    : null;
  const view: 'web' | 'a4' =
    style === 'a4' ? 'a4' : style === 'web' ? 'web' : (doc?.output ?? 'web');
  const base = `/qa/client/${fx}`;
  return (
    <QuoteLayout>
      <QuoteView
        proposal={proposal}
        view={view}
        links={
          proposal
            ? { web: `${base}?style=web`, a4: `${base}?style=a4`, pdf: `/qa/pdf/${fx}` }
            : undefined
        }
        quote={quote}
        addons={FX_ADDONS}
        catalog={FX_CATALOG}
        taxNote={FX_TAX_NOTE}
        work={[]}
        stories={[]}
      />
    </QuoteLayout>
  );
}
