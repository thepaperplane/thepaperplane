import { clientIp, rateLimit } from '@/lib/api';
import { hashIp, logEvent, openQuote } from '@/lib/quotes/engine';
import { pdfForQuote, pdfResponse } from '@/lib/quotes/pdf-data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The client's own copy as a PDF. The private link is the credential, exactly
 * as on the page: the same lifetime, the same open limit, and downloading does
 * not count as an open. Anything that is not available gets the same plain 404.
 */
export async function GET(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const limit = rateLimit(`quote-pdf:${clientIp(request)}`, { limit: 20, windowMs: 600_000 });
  if (!limit.ok) return new Response('Too many requests.', { status: 429 });
  const access = await openQuote(token, { record: false });
  if (!access.ok) return new Response('Not found.', { status: 404 });
  const { pdf, name } = await pdfForQuote(access.quote);
  await logEvent(
    access.quote.id,
    'client',
    'pdf_downloaded',
    `PDF downloaded (${hashIp(clientIp(request)).slice(0, 6)}).`,
  );
  return pdfResponse(pdf, name, false);
}
