import { z } from 'zod';
import { requireConsoleApi } from '@/lib/auth';
import { pdfForQuote, pdfResponse } from '@/lib/quotes/pdf-data';
import { serviceClient } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The console's copy: any quotation, any status, marked as a preview until the letterhead is approved. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const gate = await requireConsoleApi();
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return new Response('Not found.', { status: 404 });
  const supabase = serviceClient();
  if (!supabase) return new Response('The database is not configured.', { status: 503 });
  const { data: q } = await supabase.from('quotes').select('*').eq('id', id).maybeSingle();
  if (!q) return new Response('Not found.', { status: 404 });
  const { pdf, name } = await pdfForQuote(q, { preview: true });
  const inline = new URL(request.url).searchParams.get('inline') === '1';
  return pdfResponse(pdf, name, inline);
}
