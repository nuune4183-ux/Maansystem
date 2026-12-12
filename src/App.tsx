import { AlertCircle, CheckCircle2, Eye, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { BookDetailModal } from './components/BookDetailModal';
import { Navbar } from './components/Navbar';
import { api, setAuthToken } from './lib/api';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { UserDashboardPage } from './pages/UserDashboardPage';
import type {
  ActivityLog,
  AdminAccount,
  AdminSentNotification,
  AppRoute,
  AuthUser,
  Book,
  BookRequest,
  LibraryNotification,
  LibraryStats,
  MediaAsset,
  RegisteredMember,
  SiteSettings,
} from './types';

interface ToastMessage {
  type: 'success' | 'error';
  text: string;
}

const DEFAULT_SITE_SETTINGS: SiteSettings = {
  siteName: 'Athenaeum',
  siteTagline: 'Civic & Academic Library System',
  welcomeHeadline: 'Curated Knowledge, Managed With Precision',
  welcomeMessage:
    'Search the complete library catalog in real time, verify shelf availability across subject collections, and request loans directly from your member account.',
  siteDescription:
    'A professional Library Management System with real-time catalog search, member book requests, notifications, and role-based administrator management.',
  logoUrl: '',
  faviconUrl: '',
  heroBannerUrl: '/src/assets/images/hero_library_atrium_1797083787499.jpg',
  pageBackgroundUrl: '',
  primaryColor: '#1d4ed8',
  accentColor: '#0f172a',
  surfaceTheme: 'light-blue',
  heroLayout: 'split',
  showStatsStrip: true,
  showHeroBanner: true,
  allowPublicRegistration: true,
  maxPendingRequestsPerUser: 5,
  updatedAt: '',
};

export default function App() {
  const [route, setRoute] = useState<AppRoute>('home');
  const [user, setUser] = useState<AuthUser | null>(null);

  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [previewOverride, setPreviewOverride] = useState<SiteSettings | null>(null);

  const [books, setBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [stats, setStats] = useState<LibraryStats>({
    totalBooks: 0,
    availableBooks: 0,
    registeredUsers: 0,
    pendingRequests: 0,
  });
  const [loadingPublic, setLoadingPublic] = useState(true);
  const [publicError, setPublicError] = useState<string | null>(null);

  // Member state
  const [myRequests, setMyRequests] = useState<BookRequest[]>([]);
  const [notifications, setNotifications] = useState<LibraryNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingMember, setLoadingMember] = useState(false);

  // Admin state
  const [adminRequests, setAdminRequests] = useState<BookRequest[]>([]);
  const [adminMembers, setAdminMembers] = useState<RegisteredMember[]>([]);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccount[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [sentNotifications, setSentNotifications] = useState<AdminSentNotification[]>([]);
  const [loadingAdmin, setLoadingAdmin] = useState(false);

  // Interactive UI state
  const [inspectedBook, setInspectedBook] = useState<Book | null>(null);
  const [pendingBookIntent, setPendingBookIntent] = useState<Book | null>(null);
  const [submittingBookId, setSubmittingBookId] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const activeSettings = previewOverride ?? siteSettings;

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Sync dynamic document title, description, and favicon
  useEffect(() => {
    document.title = `${activeSettings.siteName} — Library Management System`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute('content', activeSettings.siteDescription);
    }

    let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
    if (activeSettings.faviconUrl) {
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = activeSettings.faviconUrl;
    } else if (link) {
      link.remove();
    }
  }, [activeSettings.siteName, activeSettings.siteDescription, activeSettings.faviconUrl]);

  const loadPublicData = useCallback(async () => {
    setLoadingPublic(true);
    setPublicError(null);
    try {
      const [booksRes, statsRes, settingsRes] = await Promise.all([
        api.getBooks(),
        api.getStats(),
        api.getSiteSettings(),
      ]);
      setBooks(booksRes.books);
      setCategories(booksRes.categories);
      setStats(statsRes);
      setSiteSettings(settingsRes.settings);
    } catch (err) {
      setPublicError(err instanceof Error ? err.message : 'Unable to load library catalog.');
    } finally {
      setLoadingPublic(false);
    }
  }, []);

  const loadMemberData = useCallback(async () => {
    setLoadingMember(true);
    try {
      const [reqRes, notifRes] = await Promise.all([api.getMyRequests(), api.getMyNotifications()]);
      setMyRequests(reqRes.requests);
      setNotifications(notifRes.notifications);
      setUnreadCount(notifRes.unreadCount);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to refresh your account data.');
    } finally {
      setLoadingMember(false);
    }
  }, [showToast]);

  const loadAdminData = useCallback(
    async (roleOverride?: AuthUser['role']) => {
      setLoadingAdmin(true);
      try {
        const activeRole = roleOverride ?? user?.role;
        const [booksRes, statsRes, settingsRes, mediaRes, logsRes, notifsRes, reqRes, usersRes, adminsRes] =
          await Promise.all([
            api.getBooks(),
            api.getStats(),
            api.getSiteSettings(),
            api.adminGetMedia().catch(() => ({ assets: [] })),
            api.adminGetActivityLogs().catch(() => ({ logs: [] })),
            api.adminGetNotifications().catch(() => ({ notifications: [] })),
            api.adminGetRequests().catch(() => ({ requests: [] })),
            api.adminGetUsers().catch(() => ({ users: [] })),
            activeRole === 'super_admin'
              ? api.adminGetAdmins().catch(() => ({ admins: [] }))
              : Promise.resolve({ admins: [] }),
          ]);

        setBooks(booksRes.books);
        setCategories(booksRes.categories);
        setStats(statsRes);
        setSiteSettings(settingsRes.settings);
        setMediaAssets(mediaRes.assets);
        setActivityLogs(logsRes.logs);
        setSentNotifications(notifsRes.notifications);
        setAdminRequests(reqRes.requests);
        setAdminMembers(usersRes.users);
        setAdminAccounts(adminsRes.admins);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Failed to load administrator data.');
      } finally {
        setLoadingAdmin(false);
      }
    },
    [showToast, user?.role],
  );

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  // Keep member notifications & admin state fresh
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      if (user.role === 'member') {
        loadMemberData();
      } else if (user.role === 'admin' || user.role === 'super_admin') {
        loadAdminData();
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [user, loadMemberData, loadAdminData]);

  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  const navigate = (nextRoute: AppRoute) => {
    if (nextRoute === 'admin-dashboard' && !isAdmin) {
      setRoute('admin-login');
      return;
    }
    if (nextRoute === 'dashboard' && user?.role !== 'member') {
      setRoute('login');
      return;
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setPreviewOverride(null);
    setMyRequests([]);
    setNotifications([]);
    setUnreadCount(0);
    setAdminRequests([]);
    setAdminMembers([]);
    setAdminAccounts([]);
    setMediaAssets([]);
    setActivityLogs([]);
    setSentNotifications([]);
    setPendingBookIntent(null);
    setRoute('home');
    showToast('success', 'You have been signed out.');
  };

  const submitBookRequest = useCallback(
    async (book: Book) => {
      setSubmittingBookId(book.id);
      try {
        await api.createRequest(book.id);
        await Promise.all([loadMemberData(), loadPublicData()]);
        setInspectedBook(null);
        showToast('success', `Request submitted for "${book.title}".`);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Unable to submit book request.');
      } finally {
        setSubmittingBookId(null);
      }
    },
    [loadMemberData, loadPublicData, showToast],
  );

  const handleRequestBookClick = async (book: Book) => {
    if (!user) {
      setInspectedBook(null);
      setPendingBookIntent(book);
      setRoute('register');
      return;
    }
    if (isAdmin) {
      showToast('error', 'Administrator accounts cannot submit member borrow requests.');
      return;
    }
    await submitBookRequest(book);
  };

  const handleMemberAuthSuccess = async (authenticatedUser: AuthUser) => {
    setUser(authenticatedUser);
    const queuedBook = pendingBookIntent;
    setPendingBookIntent(null);
    setRoute('dashboard');

    if (queuedBook) {
      try {
        await api.createRequest(queuedBook.id);
        showToast('success', `Account ready and request sent for "${queuedBook.title}".`);
      } catch (err) {
        showToast(
          'error',
          err instanceof Error ? err.message : 'Signed in, but could not submit the book request.',
        );
      }
    } else {
      showToast('success', `Signed in as ${authenticatedUser.username}.`);
    }

    await Promise.all([loadMemberData(), loadPublicData()]);
  };

  const handleAdminAuthSuccess = async (adminUser: AuthUser) => {
    setUser(adminUser);
    setPendingBookIntent(null);
    setRoute('admin-dashboard');
    await loadAdminData(adminUser.role);
    showToast(
      'success',
      `${adminUser.role === 'super_admin' ? 'Super Admin' : 'Administrator'} session active (${adminUser.username}).`,
    );
  };

  const pendingBookIds = new Set(
    myRequests.filter((r) => r.status === 'Pending').map((r) => r.bookId),
  );

  const adminPendingCount = adminRequests.filter((r) => r.status === 'Pending').length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {previewOverride && isAdmin && (
        <div className="bg-slate-900 text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3 z-50">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-blue-400" />
            <span>
              <strong>Preview Mode:</strong> Viewing unpublished branding &amp; layout changes.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await api.adminUpdateSiteSettings(previewOverride);
                  setSiteSettings(res.settings);
                  setPreviewOverride(null);
                  await loadAdminData();
                  showToast('success', 'Website customization published live!');
                } catch (err) {
                  showToast('error', err instanceof Error ? err.message : 'Failed to publish changes.');
                }
              }}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 rounded font-semibold"
            >
              Publish Now
            </button>
            <button
              type="button"
              onClick={() => {
                setPreviewOverride(null);
                setRoute('admin-dashboard');
              }}
              className="px-3 py-1 bg-slate-700 hover:bg-slate-600 rounded font-semibold"
            >
              Return to Editor
            </button>
          </div>
        </div>
      )}

      <Navbar
        currentRoute={route}
        user={user}
        siteSettings={activeSettings}
        pendingRequestsCount={adminPendingCount}
        unreadNotificationsCount={unreadCount}
        onNavigate={navigate}
        onLogout={handleLogout}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            role="status"
            className={`flex items-start gap-3 px-4 py-3 rounded-xl border shadow-lg bg-white ${
              toast.type === 'success' ? 'border-emerald-200 text-slate-900' : 'border-red-200 text-red-900'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            )}
            <p className="text-sm font-medium flex-1">{toast.text}</p>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-600 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {route === 'home' && (
          <HomePage
            books={books}
            categories={categories}
            stats={stats}
            siteSettings={activeSettings}
            loading={loadingPublic}
            error={publicError}
            user={user}
            pendingBookIds={pendingBookIds}
            submittingBookId={submittingBookId}
            onRequestBook={handleRequestBookClick}
            onInspectBook={setInspectedBook}
            onNavigate={navigate}
            onRetryLoad={loadPublicData}
          />
        )}

        {(route === 'register' || route === 'login') && (
          <AuthPage
            mode={route}
            pendingBookIntent={pendingBookIntent}
            onModeChange={(nextMode) => setRoute(nextMode)}
            onSuccess={handleMemberAuthSuccess}
            onNavigate={navigate}
          />
        )}

        {route === 'admin-login' && (
          <AdminLoginPage onSuccess={handleAdminAuthSuccess} onNavigate={navigate} />
        )}

        {route === 'dashboard' && user?.role === 'member' && (
          <UserDashboardPage
            user={user}
            books={books}
            requests={myRequests}
            notifications={notifications}
            unreadCount={unreadCount}
            loading={loadingMember}
            submittingBookId={submittingBookId}
            onRequestBook={handleRequestBookClick}
            onInspectBook={setInspectedBook}
            onMarkNotificationRead={async (id) => {
              try {
                await api.markNotificationRead(id);
                await loadMemberData();
              } catch (err) {
                showToast('error', err instanceof Error ? err.message : 'Unable to update notification.');
              }
            }}
            onMarkAllNotificationsRead={async () => {
              try {
                await api.markAllNotificationsRead();
                await loadMemberData();
                showToast('success', 'All notifications marked as read.');
              } catch (err) {
                showToast('error', err instanceof Error ? err.message : 'Unable to update notifications.');
              }
            }}
            onRefresh={async () => {
              await Promise.all([loadMemberData(), loadPublicData()]);
            }}
          />
        )}

        {route === 'admin-dashboard' && isAdmin && user && (
          <AdminDashboardPage
            user={user}
            books={books}
            stats={stats}
            requests={adminRequests}
            members={adminMembers}
            admins={adminAccounts}
            mediaAssets={mediaAssets}
            activityLogs={activityLogs}
            sentNotifications={sentNotifications}
            siteSettings={siteSettings}
            loading={loadingAdmin}
            onRefresh={() => loadAdminData()}
            onLogout={handleLogout}
            onPreviewLiveSite={(draft) => {
              setPreviewOverride(draft);
              setRoute('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onPublishSiteSettings={async (draft) => {
              try {
                const res = await api.adminUpdateSiteSettings(draft);
                setSiteSettings(res.settings);
                setPreviewOverride(null);
                await loadAdminData();
                showToast('success', 'Website branding and customization published.');
              } catch (err) {
                showToast('error', err instanceof Error ? err.message : 'Unable to publish customization.');
                throw err;
              }
            }}
            onSaveSystemSettings={async (payload) => {
              try {
                const res = await api.adminUpdateSystemSettings(payload);
                setSiteSettings(res.settings);
                await loadAdminData();
                showToast('success', 'System policy settings saved.');
              } catch (err) {
                showToast('error', err instanceof Error ? err.message : 'Failed to save system settings.');
                throw err;
              }
            }}
            onUploadMedia={async (file, kind) => {
              try {
                const res = await api.adminUploadMedia(file, kind);
                await loadAdminData();
                showToast('success', `Uploaded "${res.asset.originalName}".`);
                return res.asset;
              } catch (err) {
                showToast('error', err instanceof Error ? err.message : 'Image upload failed.');
                throw err;
              }
            }}
            onDeleteMedia={async (id) => {
              try {
                await api.adminDeleteMedia(id);
                await loadAdminData();
                showToast('success', 'Image deleted from storage.');
              } catch (err) {
                showToast('error', err instanceof Error ? err.message : 'Failed to delete image.');
              }
            }}
            onCreateBook={async (payload) => {
              await api.adminCreateBook(payload);
              await loadAdminData();
              showToast('success', `Added "${payload.title}" to the catalog.`);
            }}
            onUpdateBook={async (id, payload) => {
              await api.adminUpdateBook(id, payload);
              await loadAdminData();
              showToast('success', `Updated "${payload.title}".`);
            }}
            onToggleAvailability={async (book) => {
              const nextAvailable = !(book.isAvailable && book.availableCopies > 0);
              await api.adminToggleAvailability(book.id, nextAvailable);
              await loadAdminData();
              showToast(
                'success',
                `"${book.title}" marked as ${nextAvailable ? 'available' : 'unavailable'}.`,
              );
            }}
            onDeleteBook={async (book) => {
              await api.adminDeleteBook(book.id);
              await loadAdminData();
              showToast('success', `Deleted "${book.title}" from the catalog.`);
            }}
            onDecideRequest={async (requestId, decision, note) => {
              try {
                await api.adminDecideRequest(requestId, decision, note);
                await loadAdminData();
                showToast('success', `Request marked as ${decision}. Member notification sent.`);
              } catch (err) {
                showToast('error', err instanceof Error ? err.message : 'Failed to process decision.');
                throw err;
              }
            }}
            onToggleMemberStatus={async (member) => {
              try {
                await api.adminSetUserStatus(member.id, !member.isActive);
                await loadAdminData();
                showToast(
                  'success',
                  `Member ${member.username} ${member.isActive ? 'deactivated' : 'activated'}.`,
                );
              } catch (err) {
                showToast('error', err instanceof Error ? err.message : 'Unable to update member status.');
              }
            }}
            onBroadcastNotification={async (payload) => {
              try {
                const res = await api.adminBroadcastNotification(payload);
                await loadAdminData();
                showToast('success', `Notification sent to ${res.sentCount} member(s).`);
              } catch (err) {
                showToast('error', err instanceof Error ? err.message : 'Failed to send notification.');
                throw err;
              }
            }}
            onCreateAdmin={async (payload) => {
              await api.adminCreateAdmin(payload);
              await loadAdminData();
              showToast('success', `Administrator "${payload.username}" created.`);
            }}
            onUpdateAdmin={async (id, payload) => {
              await api.adminUpdateAdmin(id, payload);
              await loadAdminData();
              showToast('success', 'Administrator account updated.');
            }}
            onDeleteAdmin={async (id) => {
              try {
                await api.adminDeleteAdmin(id);
                await loadAdminData();
                showToast('success', 'Administrator account removed.');
              } catch (err) {
                showToast('error', err instanceof Error ? err.message : 'Failed to remove administrator.');
              }
            }}
            onChangeOwnPassword={async (currentPassword, newPassword) => {
              await api.adminChangeOwnPassword({ currentPassword, newPassword });
              await loadAdminData();
              showToast('success', 'Administrator password updated.');
            }}
          />
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            {activeSettings.logoUrl && (
              <img
                src={activeSettings.logoUrl}
                alt={`${activeSettings.siteName} logo`}
                className="w-5 h-5 rounded object-contain"
              />
            )}
            <span className="font-display font-bold text-slate-900 text-sm">{activeSettings.siteName}</span>
            <span aria-hidden="true">·</span>
            <span>{activeSettings.siteTagline}</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="hover:text-slate-900 transition-colors"
            >
              Catalog
            </button>
            <button
              type="button"
              onClick={() => navigate(user?.role === 'member' ? 'dashboard' : 'login')}
              className="hover:text-slate-900 transition-colors"
            >
              Member Portal
            </button>
            <button
              type="button"
              onClick={() => navigate(isAdmin ? 'admin-dashboard' : 'admin-login')}
              className="hover:text-slate-900 transition-colors"
            >
              Admin Login
            </button>
          </div>
        </div>
      </footer>

      <BookDetailModal
        book={inspectedBook}
        hasPendingRequest={inspectedBook ? pendingBookIds.has(inspectedBook.id) : false}
        isSubmitting={inspectedBook ? submittingBookId === inspectedBook.id : false}
        isAdmin={isAdmin}
        onClose={() => setInspectedBook(null)}
        onRequestBook={handleRequestBookClick}
      />
    </div>
  );
}
