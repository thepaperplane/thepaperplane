import { notFound } from 'next/navigation';
import { FX, FX_CATALOG, FX_TAX_NOTE } from '@/lib/quotes/fixtures';
import { quotePdf } from '@/lib/quotes/pdf';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The real PDF renderer, on a synthetic fixture. Guarded by the /qa layout's twin check below. */
export async function GET(req: Request, { params }: { params: Promise<{ fx: string }> }) {
  if (process.env.QUOTE_QA !== '1' || process.env.VERCEL_ENV === 'production') notFound();
  const { fx } = await params;
  const make = (
    FX as Record<
      string,
      () => {
        quote: ReturnType<typeof FX.legacy>['quote'];
        doc: ReturnType<typeof FX.legacy>['doc'];
      }
    >
  )[fx];
  if (!make) notFound();
  const f = make();
  const { pdf } = await quotePdf({
    quote: f.quote,
    catalog: FX_CATALOG,
    doc: f.doc,
    taxNote: FX_TAX_NOTE,
    company: { name: 'The Paper Plane' },
  });
  const inline = new URL(req.url).searchParams.get('inline') === '1';
  return new Response(new Uint8Array(pdf), {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${f.quote.number}.pdf"`,
      'cache-control': 'no-store',
    },
  });
}
