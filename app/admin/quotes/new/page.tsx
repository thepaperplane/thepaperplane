import Link from 'next/link';
import { Workspace } from '@/components/admin/workspace/workspace';
import { blankState, lineFor } from '@/components/admin/workspace/state';
import { requireRole } from '@/lib/auth';
import { getCatalog } from '@/lib/quotes/engine';
import { defaultProposal } from '@/lib/quotes/proposal';
import { getSettings } from '@/lib/settings';
import { serviceClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New quotation' };

/**
 * A quotation for one client and the services they asked about, and only
 * those. Start from an enquiry or a client and their details are filled in.
 */
export default async function NewQuotePage({
  searchParams,
}: {
  searchParams: Promise<{ enquiry?: string; client?: string; services?: string }>;
}) {
  await requireRole('editor');
  const sp = await searchParams;
  const [catalog, settings] = await Promise.all([getCatalog(), getSettings()]);
  const state = blankState();
  state.validDays = settings.quotes.validDays;
  const pre = (sp.services ?? '').split(',').filter(Boolean);
  state.lines = pre
    .map((id) => catalog.find((c) => c.id === id && c.active))
    .filter((c): c is NonNullable<typeof c> => !!c)
    .map((c) => lineFor(c));
  // A new website quotation starts with the launch section; anything else starts clean.
  state.doc = defaultProposal(state.lines.map((l) => ({ serviceId: l.serviceId })));

  const supabase = serviceClient();
  if (supabase && sp.enquiry && /^[0-9a-f-]{36}$/.test(sp.enquiry)) {
    const { data: e } = await supabase
      .from('enquiries')
      .select('*')
      .eq('id', sp.enquiry)
      .maybeSingle();
    if (e) {
      Object.assign(state.client, {
        name: e.name,
        email: e.email.endsWith('.invalid') ? '' : e.email,
        phone: e.phone ?? '',
        company: e.company ?? '',
        enquiry_id: e.id,
        client_id: e.client_id ?? '',
        requirement: e.message,
      });
    }
  }
  if (supabase && sp.client && /^[0-9a-f-]{36}$/.test(sp.client)) {
    const { data: c } = await supabase
      .from('clients')
      .select('*')
      .eq('id', sp.client)
      .maybeSingle();
    if (c)
      Object.assign(state.client, {
        name: c.name,
        email: c.email ?? '',
        phone: c.phone ?? '',
        client_id: c.id,
      });
  }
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
        meta={{}}
      />
      <p className="text-ink-3 mt-2 text-[0.8125rem]">
        Prefer the plain form?{' '}
        <Link href="/admin/quotes/new/classic" className="text-accent font-semibold">
          Open the classic builder
        </Link>
        .
      </p>
    </>
  );
}
