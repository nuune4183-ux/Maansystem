import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { AppRoute, AuthUser, SiteSettings } from '../types';

interface NavbarProps {
  currentRoute: AppRoute;
  user: AuthUser | null;
  siteSettings: SiteSettings;
  pendingRequestsCount: number;
  unreadNotificationsCount: number;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

export function Navbar({
  currentRoute,
  user,
  siteSettings,
  pendingRequestsCount,
  unreadNotificationsCount,
  onNavigate,
  onLogout,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  const handleNav = (route: AppRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  const navLinkClass = (active: boolean) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
      active
        ? 'text-slate-900 border-current'
        : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark (with optional custom logo) */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          {siteSettings.logoUrl && (
            <img
              src={siteSettings.logoUrl}
              alt={`${siteSettings.siteName} logo`}
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-md object-contain bg-slate-50 border border-slate-200 shrink-0"
            />
          )}
          <span>{siteSettings.siteName}</span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Primary">
          <button
            type="button"
            onClick={() => handleNav('home')}
            style={currentRoute === 'home' ? { color: siteSettings.primaryColor } : undefined}
            className={navLinkClass(currentRoute === 'home')}
          >
            Catalog
          </button>

          {user?.role === 'member' ? (
            <button
              type="button"
              onClick={() => handleNav('dashboard')}
              style={currentRoute === 'dashboard' ? { color: siteSettings.primaryColor } : undefined}
              className={navLinkClass(currentRoute === 'dashboard')}
            >
              My Dashboard
              {unreadNotificationsCount > 0 ? ` (${unreadNotificationsCount})` : ''}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('login')}
              style={
                currentRoute === 'login' || currentRoute === 'register'
                  ? { color: siteSettings.primaryColor }
                  : undefined
              }
              className={navLinkClass(currentRoute === 'login' || currentRoute === 'register')}
            >
              Member Access
            </button>
          )}

          {isAdmin ? (
            <button
              type="button"
              onClick={() => handleNav('admin-dashboard')}
              style={currentRoute === 'admin-dashboard' ? { color: siteSettings.primaryColor } : undefined}
              className={navLinkClass(currentRoute === 'admin-dashboard')}
            >
              Admin Control Panel
              {pendingRequestsCount > 0 ? ` (${pendingRequestsCount})` : ''}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('admin-login')}
              style={currentRoute === 'admin-login' ? { color: siteSettings.primaryColor } : undefined}
              className={navLinkClass(currentRoute === 'admin-login')}
            >
              Admin Portal
            </button>
          )}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onLogout();
              }}
              className="hidden md:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('register')}
              style={{ backgroundColor: siteSettings.primaryColor }}
              className="hidden md:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white hover:opacity-90 rounded-lg transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              Register
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Catalog
          </button>
          {user?.role === 'member' ? (
            <button
              type="button"
              onClick={() => handleNav('dashboard')}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              My Dashboard {unreadNotificationsCount > 0 ? `(${unreadNotificationsCount})` : ''}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleNav('login')}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                Member Login
              </button>
              <button
                type="button"
                onClick={() => handleNav('register')}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-blue-700 hover:bg-blue-50"
              >
                Register Account
              </button>
            </>
          )}
          {isAdmin ? (
            <button
              type="button"
              onClick={() => handleNav('admin-dashboard')}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Admin Control Panel {pendingRequestsCount > 0 ? `(${pendingRequestsCount})` : ''}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('admin-login')}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Admin Portal
            </button>
          )}
          {user && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onLogout();
              }}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-red-700 hover:bg-red-50"
            >
              Sign Out ({user.username})
            </button>
          )}
        </div>
      )}
    </header>
  );
}
