import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Workspace } from '@/components/admin/workspace/workspace';
import { stateFromQuote } from '@/components/admin/workspace/state';
import { requireRole } from '@/lib/auth';
import { getCatalog } from '@/lib/quotes/engine';
import { getSettings } from '@/lib/settings';
import { serviceClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Quotation workspace' };

export default async function WorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('editor');
  const { id } = await params;
  const supabase = serviceClient();
  if (!supabase || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: q } = await supabase.from('quotes').select('*').eq('id', id).maybeSingle();
  if (!q) notFound();
  const [catalog, settings] = await Promise.all([getCatalog(), getSettings()]);
  const { state, legacy } = stateFromQuote(q, catalog);
  return (
    <>
      <Workspace
        initial={state}
        catalog={catalog}
        combo={{
          comboMinServices: settings.quotes.comboMinServices,
          comboPercent: settings.quotes.comboPercent,
        }}
        taxNote={settings.quotes.taxNote}
        meta={{
          id: q.id,
          number: q.number,
          status: q.status,
          kind: q.kind,
          revision: q.revision,
          approvedBy: q.approved_by,
          approvedAt: q.approved_at,
          updatedAt: q.updated_at,
          createdAt: q.created_at,
          legacy,
          locked: q.status === 'accepted',
        }}
      />
      <p className="text-ink-3 mt-2 text-[0.8125rem]">
        Prefer the plain form?{' '}
        <Link href={`/admin/quotes/${q.id}/edit`} className="text-accent font-semibold">
          Open the classic editor
        </Link>
        .
      </p>
    </>
  );
}
