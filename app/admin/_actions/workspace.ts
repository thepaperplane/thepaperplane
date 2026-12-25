'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requireRole } from '@/lib/auth';
import { createQuote, logEvent, saveProposalDoc, updateQuoteItems } from '@/lib/quotes/engine';
import type { ProposalDoc } from '@/lib/quotes/proposal';
import { WorkspacePayload, isBlankProposal } from '@/lib/quotes/workspace-schema';
import type { QuoteRow } from '@/lib/quotes/types';
import { serviceClient } from '@/lib/supabase';

/**
 * Saves the quote workspace: the same quotation record the classic builder
 * writes (its lines, discount and validity go through the same engine
 * functions, so pricing is unchanged) plus the proposal document stored with
 * it. Saving never sends anything to the client; sending and approval stay on
 * the quotation page.
 */

export type SaveResult = { ok: true; id: string; number: string } | { ok: false; error: string };

export async function saveWorkspace(raw: unknown): Promise<SaveResult> {
  const profile = await requireRole('editor');
  const parsed = WorkspacePayload.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: `Check “${first?.path.join(' › ') ?? 'the form'}”: ${first?.message ?? 'invalid'}.`,
    };
  }
  const d = parsed.data;
  const supabase = serviceClient();
  if (!supabase) return { ok: false, error: 'The database is not configured.' };

  const discount = d.discount !== '' ? Math.max(0, Number(d.discount) || 0) : undefined;
  const name = d.client.name || d.client.company || 'Valued client';
  const inputs = d.lines.map((l) => ({ ...l, qty: l.qty }));
  const doc = d.doc as ProposalDoc;

  try {
    let q: QuoteRow;
    if (d.id) {
      const { data: cur } = await supabase.from('quotes').select('*').eq('id', d.id).maybeSingle();
      if (!cur) return { ok: false, error: 'That quotation no longer exists.' };
      // An accepted quotation is an agreement on record: it is never rewritten.
      if (cur.status === 'accepted')
        return {
          ok: false,
          error:
            'This quotation was accepted, so it can no longer be edited. Make a new one instead.',
        };
      q = await updateQuoteItems(d.id, inputs, {
        name,
        email: d.client.email || null,
        phone: d.client.phone || null,
        company: d.client.company || null,
        note_to_client: d.client.note || null,
        kind: d.kind,
        valid_until: new Date(Date.now() + d.validDays * 86_400_000).toISOString(),
        ...(discount !== undefined ? { discount } : {}),
      });
      await supabase
        .from('quotes')
        .update({ requirement: d.client.requirement || null })
        .eq('id', q.id);
      const had =
        cur.answers && typeof cur.answers === 'object' && '_proposal' in (cur.answers as object);
      if (had || !isBlankProposal(doc))
        q = await saveProposalDoc(q.id, doc, profile.email, 'Edited in the workspace');
      await logEvent(
        q.id,
        profile.email,
        'proposal_saved',
        `Saved in the workspace (${q.items.length} line${q.items.length === 1 ? '' : 's'}, ${doc.scope.length} scope section${doc.scope.length === 1 ? '' : 's'}, opens as ${doc.output === 'a4' ? 'A4 document' : 'web proposal'}).`,
      );
    } else {
      q = await createQuote({
        source: 'console',
        draft: true,
        allowOverride: true,
        name,
        email: d.client.email || null,
        phone: d.client.phone || null,
        company: d.client.company || null,
        requirement: d.client.requirement || null,
        enquiryId: d.client.enquiry_id || null,
        clientId: d.client.client_id || null,
        noteToClient: d.client.note || null,
        kind: d.kind,
        validDays: d.validDays,
        discount,
        items: inputs,
        createdBy: profile.email,
        proposal: {
          ...doc,
          history: [
            {
              rev: 1,
              at: new Date().toISOString(),
              by: profile.email,
              what: 'Created in the workspace',
            },
          ],
        },
      });
    }
    await audit(profile.email, d.id ? 'quote.update' : 'quote.create', 'quotes', q.id, {
      number: q.number,
      via: 'workspace',
    });
    revalidatePath('/admin/quotes');
    revalidatePath(`/admin/quotes/${q.id}`);
    return { ok: true, id: q.id, number: q.number };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Could not save.' };
  }
}

/** Opens the saved quotation's page. A separate action so the client can save, then choose where to go. */
export async function openQuotation(id: string): Promise<void> {
  await requireRole('editor');
  if (!z.string().uuid().safeParse(id).success) redirect('/admin/quotes');
  redirect(`/admin/quotes/${id}`);
}
