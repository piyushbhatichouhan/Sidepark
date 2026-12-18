'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Moon, Sun, Shield, LogOut, ExternalLink } from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';
import { api } from '@/lib/api-client';
import { createSupabaseBrowserClient, isSupabaseBrowserConfigured } from '@/lib/supabase/client';
import type { DemoUserProfile } from '@/types/sidepark';

export function OpsNavbar({ storageMode }: { storageMode?: 'LOCAL_DEMO_STORE' | 'SUPABASE_POSTGRES' }) {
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
    router.push('/login');
    router.refresh();
  };

  const opsLinks = [
    {
      href: '/steward',
      label: 'Steward',
      visible: user?.role === 'SHOPKEEPER' || user?.role === 'ADMIN',
    },
    {
      href: '/volunteer',
      label: 'Volunteer',
      visible: user?.role === 'VOLUNTEER' || user?.role === 'ADMIN',
    },
    {
      href: '/nmc-admin',
      label: 'NMC Command',
      visible: user?.role === 'ADMIN',
    },
  ].filter((l) => l.visible);

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[var(--sp-border)] bg-[var(--sp-surface)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-5">
          <Link href="/ops" className="flex items-center gap-2 text-[var(--sp-text)]">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--sp-primary)] text-[var(--sp-primary-fg)]">
              <Shield className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <span className="font-display text-[15px] font-semibold tracking-[-0.01em] sm:text-[16px]">
              SidePark Operations
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Operations navigation">
            {opsLinks.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[var(--sp-secondary)] text-[var(--sp-text)]'
                      : 'text-[var(--sp-text-secondary)] hover:bg-[var(--sp-elevated)] hover:text-[var(--sp-text)]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-md border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 py-1 text-xs text-[var(--sp-text-secondary)] xl:inline-flex">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                storageMode === 'SUPABASE_POSTGRES'
                  ? 'bg-[var(--sp-success)]'
                  : 'bg-[var(--sp-warning)]'
              }`}
            />
            {storageMode === 'SUPABASE_POSTGRES' ? 'PostgreSQL Live' : 'DB Unconfigured'}
          </span>

          {user && (
            <div className="hidden items-center gap-2 rounded-md border border-[var(--sp-border)] bg-[var(--sp-bg)] px-2.5 py-1 text-xs sm:flex">
              <span className="max-w-[130px] truncate font-medium text-[var(--sp-text)]">
                {user.name}
              </span>
              <span className="rounded bg-[var(--sp-secondary)] px-1.5 py-0.5 text-[10px] font-medium">
                {user.role}
              </span>
            </div>
          )}

          <Link
            href="/"
            className="inline-flex h-11 items-center gap-1 rounded-md border border-[var(--sp-border)] bg-[var(--sp-bg)] px-3 text-xs font-medium text-[var(--sp-text-secondary)] hover:text-[var(--sp-text)] sm:h-9 sm:px-2.5"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Public Map</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex h-11 w-11 items-center justify-center rounded-md border border-[var(--sp-border)] bg-[var(--sp-bg)] text-[var(--sp-text-secondary)] hover:bg-[var(--sp-elevated)] hover:text-[var(--sp-text)] sm:h-9 sm:w-9"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user && (
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              className="inline-flex h-11 items-center gap-1 rounded-md border border-[var(--sp-border)] px-3 text-xs text-[var(--sp-text-secondary)] hover:text-[var(--sp-text)] sm:h-9 sm:px-2.5"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          )}
        </div>
      </div>

      {opsLinks.length > 1 && (
        <div className="flex gap-1 overflow-x-auto border-t border-[var(--sp-border)] px-4 py-2 md:hidden">
          {opsLinks.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium ${
                  active
                    ? 'bg-[var(--sp-secondary)] text-[var(--sp-text)]'
                    : 'text-[var(--sp-text-secondary)]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
