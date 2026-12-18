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
      <div className="sp-nav">
        <Link href="/" className="sp-nav-brand">
          <span className="sp-nav-mark">
            <MapPin className="h-4 w-4" strokeWidth={1.85} />
          </span>
          <span className="sp-nav-name">SidePark</span>
          <span className="sp-nav-tag hidden sm:inline">NGP</span>
        </Link>

        <nav aria-label="Primary navigation" className="sp-nav-groups">
          <div className="sp-nav-group">
            <Link href="/find" className="sp-nav-link" data-active={pathname === '/' || pathname === '/find'}>
              Find Parking
            </Link>
            <Link href="/twin" className="sp-nav-link" data-active={pathname === '/twin'}>
              3D Twin
            </Link>
          </div>

          <span className="sp-nav-sep" aria-hidden="true" />

          <div className="sp-nav-group">
            <Link href="/steward" className="sp-nav-link" data-active={pathname === '/steward'}>
              Steward
            </Link>
            <Link href="/volunteer" className="sp-nav-link" data-active={pathname === '/volunteer'}>
              Volunteer
            </Link>
            <Link href="/nmc-admin" className="sp-nav-link" data-active={pathname === '/nmc-admin'}>
              NMC Admin
            </Link>
          </div>
        </nav>

        <div className="sp-nav-actions">
          {isStaff ? (
            <>
              <Link href="/ops" aria-label="Operations" className="sp-nav-staff">
                <Shield className="h-4 w-4 text-[var(--sp-primary)] sm:h-3.5 sm:w-3.5" />
                <span className="hidden sm:inline">Operations</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                className="sp-nav-icon-btn"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <Link href="/ops" aria-label="Ops Portal" className="sp-nav-staff">
              <Shield className="h-4 w-4 text-[var(--sp-primary)] sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Ops Portal</span>
            </Link>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="sp-nav-icon-btn"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </div>

      <nav aria-label="Mobile navigation" className="sp-nav-mobile-rail">
        <Link href="/find" className="sp-nav-link" data-active={pathname === '/' || pathname === '/find'}>
          Find Parking
        </Link>
        <Link href="/twin" className="sp-nav-link" data-active={pathname === '/twin'}>
          3D Twin
        </Link>
        <Link href="/steward" className="sp-nav-link" data-active={pathname === '/steward'}>
          Steward
        </Link>
        <Link href="/volunteer" className="sp-nav-link" data-active={pathname === '/volunteer'}>
          Volunteer
        </Link>
        <Link href="/nmc-admin" className="sp-nav-link" data-active={pathname === '/nmc-admin'}>
          NMC Admin
        </Link>
      </nav>
    </header>
  );
}
