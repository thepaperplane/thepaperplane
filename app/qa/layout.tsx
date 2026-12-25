import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

export const metadata: Metadata = { title: 'QA fixtures', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/**
 * Synthetic-fixture pages for browser tests of the quotation screens. They
 * exist only when QUOTE_QA=1, and never in a production deployment: with the
 * variable unset (the default everywhere) every route here is a 404.
 */
export default function QaLayout({ children }: { children: React.ReactNode }) {
  if (process.env.QUOTE_QA !== '1' || process.env.VERCEL_ENV === 'production') notFound();
  return <>{children}</>;
}
