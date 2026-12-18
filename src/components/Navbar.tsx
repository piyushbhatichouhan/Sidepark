'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Moon, Sun, MapPin, LogOut, Shield } from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';
import { api } from '@/lib/api-client';
import {
  createSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
} from '@/lib/supabase/client';
import type { DemoUserProfile } from '@/types/sidepark';

/**
 * Clean zero-login public header for drivers.
 * Staff/Admin sign-in is separated into /ops and /login.
 */
export function Navbar({
  storageMode: _storageMode,
}: {
  storageMode?: 'LOCAL_DEMO_STORE' | 'SUPABASE_POSTGRES';
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [user, setUser] = useState<DemoUserProfile | null>(null);

  useEffect(() => {
    api
      .getMe()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null));
  }, [pathname]);

  const handleLogout = async () => {
    if (isSupabaseBrowserConfigured()) {
      await createSupabaseBrowserClient().auth.signOut();
    }
    setUser(null);
    router.push('/');
    router.refresh();
  };

  const isStaff =
    user && (user.role === 'SHOPKEEPER' || user.role === 'VOLUNTEER' || user.role === 'ADMIN');

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[var(--sp-border)] bg-[var(--sp-surface)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 text-[var(--sp-text)]">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]">
            <MapPin className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div className="leading-tight">
            <span className="font-display text-[17px] font-semibold tracking-[-0.01em]">
              SidePark
            </span>
            <span className="ml-1.5 text-xs text-[var(--sp-text-muted)]">Nagpur</span>
          </div>
        </Link>

        <div className="flex items-center gap-2">
          {isStaff && (
            <>
              <Link
                href="/ops"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs font-medium text-[var(--sp-primary)] hover:bg-[var(--sp-elevated)]"
              >
                <Shield className="h-3.5 w-3.5" />
                <span>Operations</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--sp-border)] text-[var(--sp-text-secondary)] hover:text-[var(--sp-text)]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--sp-border)] bg-[var(--sp-bg)] text-[var(--sp-text-secondary)] transition-colors duration-150 hover:bg-[var(--sp-elevated)] hover:text-[var(--sp-text)]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
