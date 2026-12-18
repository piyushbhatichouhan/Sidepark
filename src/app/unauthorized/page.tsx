import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { Navbar } from '@/components/Navbar';

export default async function UnauthorizedPage({
  searchParams,
}: {
  searchParams: Promise<{ required?: string; current?: string }>;
}) {
  const params = await searchParams;

  return (
    <div className="min-h-screen bg-[var(--sp-bg)] text-[var(--sp-text)]">
      <Navbar />
      <main className="mx-auto max-w-lg px-4 py-16 sm:px-6">
        <div className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sp-danger)]">
            <ShieldAlert className="h-5 w-5" strokeWidth={1.5} />
            Access denied
          </div>
          <h1 className="mt-2 font-display text-2xl font-semibold">
            Insufficient role permissions
          </h1>
          <p className="mt-2 text-sm text-[var(--sp-text-secondary)]">
            Your current role (<strong>{params.current || 'Unknown'}</strong>) does not have
            permission to access this route
            {params.required ? ` (requires ${params.required})` : ''}.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              href="/driver/dashboard"
              className="inline-flex h-9 items-center rounded-lg bg-[var(--sp-primary)] px-4 text-xs font-medium text-[var(--sp-primary-fg)]"
            >
              Go to Driver Dashboard
            </Link>
            <Link
              href="/find"
              className="inline-flex h-9 items-center rounded-lg border border-[var(--sp-border)] px-4 text-xs font-medium"
            >
              Find parking
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

