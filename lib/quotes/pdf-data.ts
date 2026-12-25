import 'server-only';
import { getSettings } from '@/lib/settings';
import { SITE } from '@/lib/site';
import { getAddons, getCatalog } from './engine';
import { quotePdf } from './pdf';
import { readProposal } from './proposal';
import type { QuoteRow } from './types';

/** Everything the PDF needs, loaded the same way for the client's route and the console's. */
export async function pdfForQuote(q: QuoteRow, opts: { preview?: boolean } = {}) {
  const [catalog, settings, addons] = await Promise.all([
    getCatalog(),
    getSettings(),
    getAddons(q.id),
  ]);
  const { pdf, model } = await quotePdf(
    {
      quote: q,
      catalog,
      doc: readProposal(q.answers),
      addons,
      taxNote: settings.quotes.taxNote,
      company: { name: SITE.name },
    },
    opts,
  );
  const name = `${SITE.name.replace(/\s+/g, '-')}-${model.docLabel.replace(/\s+/g, '-')}-${q.number}${
    q.revision > 1 ? `-r${q.revision}` : ''
  }.pdf`;
  return { pdf, name, model };
}

export function pdfResponse(pdf: Buffer, name: string, inline: boolean) {
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${name}"`,
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
