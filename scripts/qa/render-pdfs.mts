import { writeFileSync } from 'node:fs';
import { FX, FX_CATALOG, FX_TAX_NOTE } from '@/lib/quotes/fixtures';
import { quotePdf } from '@/lib/quotes/pdf';
import { reconcile } from '@/lib/quotes/proposal';

const out = process.argv[2] ?? 'docs/quote-workspace/samples';
const cases = {
  'new-website-final': FX.newWebsiteFinal(),
  'new-website-automated': FX.newWebsiteAutomated(),
  'non-website': FX.nonWebsite(),
  'legacy-quote': FX.legacy(),
  'long-quote': FX.long(),
  accepted: FX.accepted(),
};
for (const [name, f] of Object.entries(cases)) {
  const { pdf, model } = await quotePdf({
    quote: f.quote,
    catalog: FX_CATALOG,
    doc: f.doc,
    taxNote: FX_TAX_NOTE,
    company: { name: 'The Paper Plane' },
  });
  writeFileSync(`${out}/${name}.pdf`, pdf);
  console.log(
    name,
    pdf.length,
    'bytes',
    'total',
    model.total,
    'issues',
    JSON.stringify(reconcile(model)),
  );
}
