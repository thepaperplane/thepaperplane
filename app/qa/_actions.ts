'use server';

import { notFound } from 'next/navigation';
import { WorkspacePayload } from '@/lib/quotes/workspace-schema';
import type { SaveResult } from '@/app/admin/_actions/workspace';

/** Mirrors saveWorkspace's validation and nothing else: no session, no database, nothing stored or sent. */
export async function qaSave(raw: unknown): Promise<SaveResult> {
  if (process.env.QUOTE_QA !== '1' || process.env.VERCEL_ENV === 'production') notFound();
  const parsed = WorkspacePayload.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: `Check “${first?.path.join(' › ') ?? 'the form'}”: ${first?.message ?? 'invalid'}.`,
    };
  }
  return {
    ok: true,
    id: parsed.data.id ?? '00000000-0000-4000-8000-0000000000aa',
    number: 'PP-Q-QA-001',
  };
}
