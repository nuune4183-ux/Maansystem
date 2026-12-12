import {
  Activity,
  Bell,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  Eye,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutGrid,
  List,
  Loader2,
  LogOut,
  Menu,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { BookCover } from '../components/BookCover';
import type {
  ActivityLog,
  AdminAccount,
  AdminPermissions,
  AdminSentNotification,
  AuthUser,
  Book,
  BookRequest,
  LibraryStats,
  MediaAsset,
  MediaAssetKind,
  RegisteredMember,
  SiteSettings,
} from '../types';

interface AdminDashboardPageProps {
  user: AuthUser;
  books: Book[];
  stats: LibraryStats;
  requests: BookRequest[];
  members: RegisteredMember[];
  admins: AdminAccount[];
  mediaAssets: MediaAsset[];
  activityLogs: ActivityLog[];
  sentNotifications: AdminSentNotification[];
  siteSettings: SiteSettings;
  loading: boolean;
  onRefresh: () => void;
  onLogout: () => void;
  onPreviewLiveSite: (draft: SiteSettings) => void;
  onPublishSiteSettings: (draft: Partial<SiteSettings>) => Promise<void>;
  onSaveSystemSettings: (payload: { allowPublicRegistration: boolean; maxPendingRequestsPerUser: number }) => Promise<void>;
  onUploadMedia: (file: File, kind: MediaAssetKind) => Promise<MediaAsset>;
  onDeleteMedia: (id: number) => Promise<void>;
  onCreateBook: (payload: {
    title: string;
    author: string;
    category: string;
    description: string;
    coverImage: string;
    isbn: string;
    publishedYear: number | null;
    totalCopies: number;
    isAvailable: boolean;
  }) => Promise<void>;
  onUpdateBook: (
    id: number,
    payload: {
      title: string;
      author: string;
      category: string;
      description: string;
      coverImage: string;
      isbn: string;
      publishedYear: number | null;
      totalCopies: number;
      isAvailable: boolean;
    },
  ) => Promise<void>;
  onToggleAvailability: (book: Book) => Promise<void>;
  onDeleteBook: (book: Book) => Promise<void>;
  onDecideRequest: (requestId: number, decision: 'Approved' | 'Rejected', note: string) => Promise<void>;
  onToggleMemberStatus: (member: RegisteredMember) => Promise<void>;
  onBroadcastNotification: (payload: { targetUserId: 'all' | number; title: string; message: string }) => Promise<void>;
  onCreateAdmin: (payload: {
    username: string;
    fullName: string;
    password: string;
    permissions: AdminPermissions;
  }) => Promise<void>;
  onUpdateAdmin: (
    id: number,
    payload: Partial<{
      fullName: string;
      isActive: boolean;
      permissions: AdminPermissions;
      password: string;
    }>,
  ) => Promise<void>;
  onDeleteAdmin: (id: number) => Promise<void>;
  onChangeOwnPassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

type SidebarSection =
  | 'overview'
  | 'books'
  | 'requests'
  | 'users'
  | 'admins'
  | 'customization'
  | 'branding'
  | 'notifications'
  | 'logs'
  | 'settings';

const COVER_PRESETS = [
  { label: 'Architecture Cover', value: '/src/assets/images/book_cover_architecture_1797083786423.jpg' },
  { label: 'Science Cover', value: '/src/assets/images/book_cover_science_1797083788813.jpg' },
  { label: 'Literature Cover', value: '/src/assets/images/book_cover_literature_1797083786776.jpg' },
  { label: 'Computing Cover', value: '/src/assets/images/book_cover_computing_1797083787706.jpg' },
  { label: 'Typographic Cover (Auto)', value: '' },
];

const COLOR_PRESETS = [
  { name: 'Cobalt Blue', primary: '#1d4ed8', accent: '#0f172a' },
  { name: 'Royal Navy', primary: '#1e3a8a', accent: '#0f172a' },
  { name: 'Sky Sapphire', primary: '#0284c7', accent: '#0f172a' },
  { name: 'Emerald Archive', primary: '#047857', accent: '#0f172a' },
  { name: 'Oxford Slate', primary: '#334155', accent: '#020617' },
];

function formatDateTime(iso: string): string {
  const normalized = iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDate(iso: string): string {
  const normalized = iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function AdminDashboardPage({
  user,
  books,
  stats,
  requests,
  members,
  admins,
  mediaAssets,
  activityLogs,
  sentNotifications,
  siteSettings,
  loading,
  onRefresh,
  onLogout,
  onPreviewLiveSite,
  onPublishSiteSettings,
  onSaveSystemSettings,
  onUploadMedia,
  onDeleteMedia,
  onCreateBook,
  onUpdateBook,
  onToggleAvailability,
  onDeleteBook,
  onDecideRequest,
  onToggleMemberStatus,
  onBroadcastNotification,
  onCreateAdmin,
  onUpdateAdmin,
  onDeleteAdmin,
  onChangeOwnPassword,
}: AdminDashboardPageProps) {
  const isSuperAdmin = user.role === 'super_admin';
  const perms: AdminPermissions = isSuperAdmin
    ? {
        manageBooks: true,
        manageRequests: true,
        manageMedia: true,
        viewUsers: true,
        manageBranding: true,
      }
    : user.permissions ?? {
        manageBooks: true,
        manageRequests: true,
        manageMedia: true,
        viewUsers: true,
        manageBranding: false,
      };

  const [section, setSection] = useState<SidebarSection>('overview');
  const [sidebarMobileOpen, setSidebarMobileOpen] = useState(false);

  // Books section state
  const [booksViewMode, setBooksViewMode] = useState<'table' | 'grid'>('table');
  const [bookSearch, setBookSearch] = useState('');
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formAuthor, setFormAuthor] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formIsbn, setFormIsbn] = useState('');
  const [formYear, setFormYear] = useState('');
  const [formCopies, setFormCopies] = useState('1');
  const [formCover, setFormCover] = useState(COVER_PRESETS[0].value);
  const [formAvailable, setFormAvailable] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingBook, setSavingBook] = useState(false);
  const [uploadingCoverInModal, setUploadingCoverInModal] = useState(false);
  const [bookToDelete, setBookToDelete] = useState<Book | null>(null);

  // Requests section state
  const [requestFilter, setRequestFilter] = useState<'All' | 'Pending' | 'Approved' | 'Rejected'>('All');
  const [decisionPrompt, setDecisionPrompt] = useState<{
    request: BookRequest;
    decision: 'Approved' | 'Rejected';
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState('');

  // Users search state
  const [memberSearch, setMemberSearch] = useState('');

  // Admin Management modal state
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdminAccount | null>(null);
  const [adminUsername, setAdminUsername] = useState('');
  const [adminFullName, setAdminFullName] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPerms, setAdminPerms] = useState<AdminPermissions>({
    manageBooks: true,
    manageRequests: true,
    manageMedia: true,
    viewUsers: true,
    manageBranding: false,
  });
  const [adminFormError, setAdminFormError] = useState<string | null>(null);
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [adminToDelete, setAdminToDelete] = useState<AdminAccount | null>(null);

  // Website Customization & Branding draft state
  const [draftSettings, setDraftSettings] = useState<SiteSettings>(siteSettings);
  const [publishingSettings, setPublishingSettings] = useState(false);
  const [uploadingAssetKind, setUploadingAssetKind] = useState<MediaAssetKind | null>(null);

  useEffect(() => {
    setDraftSettings(siteSettings);
  }, [siteSettings]);

  // Notifications composer state
  const [notifTarget, setNotifTarget] = useState<'all' | number>('all');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [sendingNotif, setSendingNotif] = useState(false);

  // Activity log search
  const [logSearch, setLogSearch] = useState('');

  // System Settings & Password change state
  const [sysRegAllowed, setSysRegAllowed] = useState(siteSettings.allowPublicRegistration);
  const [sysMaxPending, setSysMaxPending] = useState(String(siteSettings.maxPendingRequestsPerUser));
  const [savingSys, setSavingSys] = useState(false);
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    setSysRegAllowed(siteSettings.allowPublicRegistration);
    setSysMaxPending(String(siteSettings.maxPendingRequestsPerUser));
  }, [siteSettings.allowPublicRegistration, siteSettings.maxPendingRequestsPerUser]);

  const [busyId, setBusyId] = useState<string | null>(null);

  const pendingRequests = requests.filter((r) => r.status === 'Pending');
  const pendingRequestsCount = pendingRequests.length;
  const filteredRequests = requests.filter((r) => requestFilter === 'All' || r.status === requestFilter);

  const filteredBooks = books.filter((b) => {
    const q = bookSearch.trim().toLowerCase();
    return (
      !q ||
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q)
    );
  });

  const filteredMembers = members.filter((m) => {
    const q = memberSearch.trim().toLowerCase();
    return !q || m.username.toLowerCase().includes(q) || m.fullName.toLowerCase().includes(q);
  });

  const filteredLogs = activityLogs.filter((l) => {
    const q = logSearch.trim().toLowerCase();
    return (
      !q ||
      l.actorUsername.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.targetLabel.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q)
    );
  });

  const hasDraftChanges =
    draftSettings.siteName !== siteSettings.siteName ||
    draftSettings.siteTagline !== siteSettings.siteTagline ||
    draftSettings.welcomeHeadline !== siteSettings.welcomeHeadline ||
    draftSettings.welcomeMessage !== siteSettings.welcomeMessage ||
    draftSettings.siteDescription !== siteSettings.siteDescription ||
    draftSettings.logoUrl !== siteSettings.logoUrl ||
    draftSettings.faviconUrl !== siteSettings.faviconUrl ||
    draftSettings.heroBannerUrl !== siteSettings.heroBannerUrl ||
    draftSettings.pageBackgroundUrl !== siteSettings.pageBackgroundUrl ||
    draftSettings.primaryColor !== siteSettings.primaryColor ||
    draftSettings.accentColor !== siteSettings.accentColor ||
    draftSettings.surfaceTheme !== siteSettings.surfaceTheme ||
    draftSettings.heroLayout !== siteSettings.heroLayout ||
    draftSettings.showStatsStrip !== siteSettings.showStatsStrip ||
    draftSettings.showHeroBanner !== siteSettings.showHeroBanner;

  const sidebarItems: {
    id: SidebarSection;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'books', label: 'Books Management', icon: BookOpen },
    { id: 'requests', label: 'Book Requests', icon: ClipboardList, badge: pendingRequestsCount },
    { id: 'users', label: 'User Management', icon: Users },
    { id: 'admins', label: 'Admin Management', icon: Shield },
    { id: 'customization', label: 'Website Customization', icon: Palette },
    { id: 'branding', label: 'Logo and Branding', icon: ImageIcon },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: pendingRequestsCount },
    { id: 'logs', label: 'Activity Logs', icon: Activity },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  // Book Modal Handlers
  const openAddBookModal = () => {
    setEditingBook(null);
    setFormTitle('');
    setFormAuthor('');
    setFormCategory('Computer Science');
    setFormDescription('');
    setFormIsbn('');
    setFormYear(String(new Date().getFullYear()));
    setFormCopies('2');
    setFormCover(COVER_PRESETS[0].value);
    setFormAvailable(true);
    setFormError(null);
    setBookModalOpen(true);
  };

  const openEditBookModal = (book: Book) => {
    setEditingBook(book);
    setFormTitle(book.title);
    setFormAuthor(book.author);
    setFormCategory(book.category);
    setFormDescription(book.description);
    setFormIsbn(book.isbn);
    setFormYear(book.publishedYear ? String(book.publishedYear) : '');
    setFormCopies(String(book.totalCopies));
    setFormCover(book.coverImage);
    setFormAvailable(book.isAvailable);
    setFormError(null);
    setBookModalOpen(true);
  };

  const handleBookCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);
    setUploadingCoverInModal(true);
    try {
      const asset = await onUploadMedia(file, 'book_cover');
      setFormCover(asset.url);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to upload book cover.');
    } finally {
      setUploadingCoverInModal(false);
    }
  };

  const handleBookSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formTitle.trim() || !formAuthor.trim() || !formCategory.trim() || !formDescription.trim()) {
      setFormError('Title, author, category, and description are required.');
      return;
    }
    const totalCopies = Number(formCopies);
    if (!Number.isInteger(totalCopies) || totalCopies < 0 || totalCopies > 1000) {
      setFormError('Total copies must be an integer between 0 and 1000.');
      return;
    }
    const parsedYear = formYear.trim() ? Number(formYear.trim()) : null;
    if (parsedYear !== null && (!Number.isInteger(parsedYear) || parsedYear < 1000 || parsedYear > 2100)) {
      setFormError('Published year must be a valid 4-digit year.');
      return;
    }
    setSavingBook(true);
    try {
      const payload = {
        title: formTitle.trim(),
        author: formAuthor.trim(),
        category: formCategory.trim(),
        description: formDescription.trim(),
        coverImage: formCover.trim(),
        isbn: formIsbn.trim(),
        publishedYear: parsedYear,
        totalCopies,
        isAvailable: formAvailable,
      };
      if (editingBook) {
        await onUpdateBook(editingBook.id, payload);
      } else {
        await onCreateBook(payload);
      }
      setBookModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save book.');
    } finally {
      setSavingBook(false);
    }
  };

  // Branding Upload Handlers
  const handleBrandUpload = async (e: ChangeEvent<HTMLInputElement>, kind: MediaAssetKind) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAssetKind(kind);
    try {
      const asset = await onUploadMedia(file, kind);
      setDraftSettings((prev) => {
        if (kind === 'logo') return { ...prev, logoUrl: asset.url };
        if (kind === 'favicon') return { ...prev, faviconUrl: asset.url };
        if (kind === 'banner') return { ...prev, heroBannerUrl: asset.url };
        if (kind === 'background') return { ...prev, pageBackgroundUrl: asset.url };
        return prev;
      });
    } finally {
      setUploadingAssetKind(null);
    }
  };

  const handlePublishDraft = async () => {
    setPublishingSettings(true);
    try {
      await onPublishSiteSettings(draftSettings);
    } finally {
      setPublishingSettings(false);
    }
  };

  // Admin Account Modal Handlers
  const openCreateAdminModal = () => {
    setEditingAdmin(null);
    setAdminUsername('');
    setAdminFullName('');
    setAdminPassword('');
    setAdminPerms({
      manageBooks: true,
      manageRequests: true,
      manageMedia: true,
      viewUsers: true,
      manageBranding: false,
    });
    setAdminFormError(null);
    setAdminModalOpen(true);
  };

  const openEditAdminModal = (admin: AdminAccount) => {
    setEditingAdmin(admin);
    setAdminUsername(admin.username);
    setAdminFullName(admin.fullName);
    setAdminPassword('');
    setAdminPerms({ ...admin.permissions });
    setAdminFormError(null);
    setAdminModalOpen(true);
  };

  const handleAdminFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAdminFormError(null);
    if (!editingAdmin) {
      if (!/^[a-zA-Z0-9_.-]{3,35}$/.test(adminUsername.trim())) {
        setAdminFormError('Username must be 3–35 characters (letters, numbers, _, ., -).');
        return;
      }
      if (adminPassword.length < 6) {
        setAdminFormError('Password must be at least 6 characters.');
        return;
      }
    } else if (adminPassword && adminPassword.length < 6) {
      setAdminFormError('New password must be at least 6 characters.');
      return;
    }

    setSavingAdmin(true);
    try {
      if (editingAdmin) {
        await onUpdateAdmin(editingAdmin.id, {
          fullName: adminFullName.trim() || editingAdmin.username,
          permissions: adminPerms,
          ...(adminPassword ? { password: adminPassword } : {}),
        });
      } else {
        await onCreateAdmin({
          username: adminUsername.trim(),
          fullName: adminFullName.trim() || adminUsername.trim(),
          password: adminPassword,
          permissions: adminPerms,
        });
      }
      setAdminModalOpen(false);
    } catch (err) {
      setAdminFormError(err instanceof Error ? err.message : 'Unable to save administrator account.');
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleBroadcastSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMessage.trim()) return;
    setSendingNotif(true);
    try {
      await onBroadcastNotification({
        targetUserId: notifTarget,
        title: notifTitle.trim(),
        message: notifMessage.trim(),
      });
      setNotifTitle('');
      setNotifMessage('');
    } finally {
      setSendingNotif(false);
    }
  };

  const handlePasswordChangeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    if (!curPwd || newPwd.length < 6) {
      setPwdError('Enter your current password and a new password of at least 6 characters.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError('New passwords do not match.');
      return;
    }
    setSavingPwd(true);
    try {
      await onChangeOwnPassword(curPwd, newPwd);
      setCurPwd('');
      setNewPwd('');
      setConfirmPwd('');
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSavingPwd(false);
    }
  };

  const renderSidebarNav = (isMobile = false) => (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 border-b border-slate-200 flex items-center justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-blue-700">
            {isSuperAdmin ? 'Super Admin' : 'Administrator'}
          </p>
          <p className="font-display text-sm font-bold text-slate-900 truncate mt-0.5">{user.username}</p>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setSidebarMobileOpen(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Admin sections">
        {sidebarItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setSidebarMobileOpen(false);
              }}
              style={active ? { backgroundColor: siteSettings.primaryColor } : undefined}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                active ? 'text-white' : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 text-xs font-bold rounded tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-800'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200">
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 bg-white border border-slate-200 rounded-xl sticky top-20 overflow-hidden">
          {renderSidebarNav(false)}
        </aside>

        {/* Mobile Sidebar Toggle & Drawer */}
        <div className="lg:hidden w-full flex items-center justify-between bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarMobileOpen(true)}
              className="p-2 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100"
              aria-label="Open admin navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-sm font-bold text-slate-900">
              {sidebarItems.find((i) => i.id === section)?.label}
            </span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Refresh admin data"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {sidebarMobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-slate-900/40" onClick={() => setSidebarMobileOpen(false)} />
            <div className="relative w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 z-10">
              {renderSidebarNav(true)}
            </div>
          </div>
        )}

        {/* Main Content Viewport */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {/* Top Bar inside Workspace */}
          <div className="bg-white border border-slate-200 rounded-xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Admin Control Panel · {sidebarItems.find((i) => i.id === section)?.label}
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
                {sidebarItems.find((i) => i.id === section)?.label}
              </h1>
            </div>

            <div className="flex items-center gap-3 self-start sm:self-auto">
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-700' : ''}`} />
                Refresh
              </button>
              {perms.manageBooks && (
                <button
                  type="button"
                  onClick={openAddBookModal}
                  style={{ backgroundColor: siteSettings.primaryColor }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:opacity-90 rounded-lg transition-opacity whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add Book
                </button>
              )}
            </div>
          </div>

          {/* 1. OVERVIEW SECTION */}
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 border border-slate-200 rounded-xl bg-white divide-y md:divide-y-0 md:divide-x divide-slate-200">
                <div className="p-4">
                  <p className="text-xs text-slate-500">Total Books</p>
                  <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">{stats.totalBooks}</p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-slate-500">Available</p>
                  <p className="mt-1 font-display text-2xl font-bold text-blue-700 tabular-nums">{stats.availableBooks}</p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-slate-500">Registered Users</p>
                  <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">{stats.registeredUsers}</p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-slate-500">Pending Requests</p>
                  <p className="mt-1 font-display text-2xl font-bold text-amber-700 tabular-nums">{pendingRequestsCount}</p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-slate-500">Media Assets</p>
                  <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">{mediaAssets.length}</p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-slate-500">Admins</p>
                  <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                    {isSuperAdmin ? admins.length : '—'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-slate-900">Pending Book Requests</h2>
                    <button
                      type="button"
                      onClick={() => setSection('requests')}
                      className="text-xs font-semibold text-blue-700 hover:text-blue-800"
                    >
                      Manage all
                    </button>
                  </div>
                  {pendingRequests.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-600">
                      All incoming book requests have been reviewed.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {pendingRequests.slice(0, 5).map((req) => (
                        <div key={req.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">{req.bookTitle}</p>
                            <p className="text-xs text-slate-500">
                              Requested by <span className="font-medium text-slate-700">{req.username}</span> ·{' '}
                              {formatDate(req.requestDate)}
                            </p>
                          </div>
                          {perms.manageRequests && (
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setDecisionNote('');
                                  setDecisionPrompt({ request: req, decision: 'Approved' });
                                }}
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDecisionNote('');
                                  setDecisionPrompt({ request: req, decision: 'Rejected' });
                                }}
                                className="px-2.5 py-1 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-md"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-slate-900">Recent Admin Activity</h2>
                    <button
                      type="button"
                      onClick={() => setSection('logs')}
                      className="text-xs font-semibold text-blue-700 hover:text-blue-800"
                    >
                      View log
                    </button>
                  </div>
                  {activityLogs.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-600">No recorded actions yet.</div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {activityLogs.slice(0, 6).map((log) => (
                        <div key={log.id} className="px-6 py-3">
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-slate-800">{log.actorUsername}</span>
                            <span className="tabular-nums font-mono">{formatDateTime(log.createdAt)}</span>
                          </div>
                          <p className="text-xs text-slate-700 mt-0.5">
                            <span className="font-medium">{log.action.replace(/_/g, ' ')}</span> · {log.targetLabel}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. BOOKS MANAGEMENT SECTION */}
          {section === 'books' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Catalog &amp; Cover Management ({filteredBooks.length})
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={bookSearch}
                      onChange={(e) => setBookSearch(e.target.value)}
                      placeholder="Filter books..."
                      aria-label="Filter catalog inventory"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setBooksViewMode('table')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md ${
                        booksViewMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                      Table
                    </button>
                    <button
                      type="button"
                      onClick={() => setBooksViewMode('grid')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md ${
                        booksViewMode === 'grid' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      Cover Grid
                    </button>
                  </div>
                </div>
              </div>

              {!perms.manageBooks && (
                <div className="px-6 py-3 bg-amber-50 border-b border-amber-200 text-xs font-medium text-amber-800">
                  Read-only view: your administrator role does not include book modification permissions.
                </div>
              )}

              {booksViewMode === 'table' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-6">Book &amp; Cover</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Copies</th>
                        <th className="py-3 px-4">Availability</th>
                        <th className="py-3 px-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredBooks.map((book) => {
                        const avail = book.isAvailable && book.availableCopies > 0;
                        return (
                          <tr key={book.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-6">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-12 rounded overflow-hidden border border-slate-200 shrink-0">
                                  <BookCover
                                    src={book.coverImage}
                                    title={book.title}
                                    author={book.author}
                                    category={book.category}
                                    className="w-full h-full"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 truncate">{book.title}</p>
                                  <p className="text-xs text-slate-500">by {book.author}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-600">{book.category}</td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                              {book.availableCopies} / {book.totalCopies}
                            </td>
                            <td className="py-3 px-4">
                              <button
                                type="button"
                                disabled={!perms.manageBooks || busyId === `avail-${book.id}`}
                                onClick={async () => {
                                  setBusyId(`avail-${book.id}`);
                                  try {
                                    await onToggleAvailability(book);
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors ${
                                  avail
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                                } disabled:opacity-60`}
                              >
                                {avail ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                                {avail ? 'Available' : 'Unavailable'}
                              </button>
                            </td>
                            <td className="py-3 px-6 text-right">
                              {perms.manageBooks && (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openEditBookModal(book)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setBookToDelete(book)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Delete
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {filteredBooks.map((book) => (
                    <div key={book.id} className="border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                      <div className="aspect-[3/4] bg-slate-100">
                        <BookCover
                          src={book.coverImage}
                          title={book.title}
                          author={book.author}
                          category={book.category}
                          className="w-full h-full"
                        />
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between">
                        <div>
                          <p className="text-xs font-medium text-blue-700">{book.category}</p>
                          <p className="font-display text-sm font-bold text-slate-900 mt-0.5 line-clamp-1">
                            {book.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">{book.author}</p>
                        </div>
                        {perms.manageBooks && (
                          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openEditBookModal(book)}
                              className="flex-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                            >
                              Replace Cover / Edit
                            </button>
                            {book.coverImage && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateBook(book.id, {
                                    title: book.title,
                                    author: book.author,
                                    category: book.category,
                                    description: book.description,
                                    coverImage: '',
                                    isbn: book.isbn,
                                    publishedYear: book.publishedYear,
                                    totalCopies: book.totalCopies,
                                    isAvailable: book.isAvailable,
                                  })
                                }
                                title="Remove cover image"
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-md"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. BOOK REQUESTS SECTION */}
          {section === 'requests' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">Incoming Book Requests</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Review requests, update inventory automatically, and notify members.
                  </p>
                </div>

                <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200 self-start">
                  {(['All', 'Pending', 'Approved', 'Rejected'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setRequestFilter(status)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        requestFilter === status ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              {filteredRequests.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-600">
                  No {requestFilter === 'All' ? '' : requestFilter.toLowerCase()} book requests found.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-6">Member</th>
                        <th className="py-3 px-4">Requested Book</th>
                        <th className="py-3 px-4">Request Date</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-6 text-right">Decision</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredRequests.map((req) => (
                        <tr key={req.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-6 font-semibold text-slate-900">{req.username}</td>
                          <td className="py-3.5 px-4">
                            <p className="font-medium text-slate-900">{req.bookTitle}</p>
                            {req.bookAuthor && <p className="text-xs text-slate-500">by {req.bookAuthor}</p>}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono text-slate-600 tabular-nums">
                            {formatDate(req.requestDate)}
                          </td>
                          <td className="py-3.5 px-4">
                            {req.status === 'Pending' ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                                <Clock className="w-4 h-4 text-amber-600" />
                                Pending
                              </span>
                            ) : req.status === 'Approved' ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                Approved
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                                <XCircle className="w-4 h-4 text-red-600" />
                                Rejected
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-6 text-right">
                            {req.status === 'Pending' && perms.manageRequests ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busyId === `req-${req.id}`}
                                  onClick={() => {
                                    setDecisionNote('');
                                    setDecisionPrompt({ request: req, decision: 'Approved' });
                                  }}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === `req-${req.id}`}
                                  onClick={() => {
                                    setDecisionNote('');
                                    setDecisionPrompt({ request: req, decision: 'Rejected' });
                                  }}
                                  className="px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-500">
                                {req.decidedAt ? `Decided ${formatDate(req.decidedAt)}` : 'View only'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 4. USER MANAGEMENT SECTION */}
          {section === 'users' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Registered Members ({filteredMembers.length})
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Monitor member accounts and request activity.
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Search members..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {filteredMembers.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-600">No registered members found.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-6">Username</th>
                        <th className="py-3 px-4">Full Name</th>
                        <th className="py-3 px-4">Joined</th>
                        <th className="py-3 px-4">Requests</th>
                        <th className="py-3 px-4">Account Status</th>
                        {isSuperAdmin && <th className="py-3 px-6 text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredMembers.map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-6 font-semibold text-slate-900">{m.username}</td>
                          <td className="py-3.5 px-4 text-slate-600">{m.fullName}</td>
                          <td className="py-3.5 px-4 text-xs font-mono text-slate-600 tabular-nums">
                            {formatDate(m.createdAt)}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono text-slate-800 tabular-nums">
                            {m.totalRequests} total · {m.pendingRequests} pending
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                m.isActive ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {m.isActive ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5" />
                              )}
                              {m.isActive ? 'Active' : 'Deactivated'}
                            </span>
                          </td>
                          {isSuperAdmin && (
                            <td className="py-3.5 px-6 text-right">
                              <button
                                type="button"
                                onClick={() => onToggleMemberStatus(m)}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                                  m.isActive
                                    ? 'text-red-700 bg-red-50 border-red-200 hover:bg-red-100'
                                    : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                                }`}
                              >
                                {m.isActive ? 'Deactivate' : 'Activate'}
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 5. ADMIN MANAGEMENT SECTION (SUPER ADMIN ONLY) */}
          {section === 'admins' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Administrator Accounts &amp; Permissions
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Only the Main Super Admin can create, configure permissions for, or remove additional administrators.
                  </p>
                </div>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={openCreateAdminModal}
                    style={{ backgroundColor: siteSettings.primaryColor }}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white hover:opacity-90 rounded-lg whitespace-nowrap self-start sm:self-auto"
                  >
                    <UserPlus className="w-4 h-4" />
                    Create Admin Account
                  </button>
                )}
              </div>

              {!isSuperAdmin ? (
                <div className="p-10 text-center">
                  <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto mb-3" />
                  <h3 className="font-display text-base font-bold text-slate-900">Super Admin Access Required</h3>
                  <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
                    Your account holds standard Administrator privileges. Creating or removing admins and editing role permissions is strictly restricted to the Main Super Admin.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-6">Administrator</th>
                        <th className="py-3 px-4">Access Level</th>
                        <th className="py-3 px-4">Permissions</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {admins.map((adm) => {
                        const isMain = adm.role === 'super_admin';
                        const activePermNames = Object.entries(adm.permissions)
                          .filter(([, enabled]) => enabled)
                          .map(([key]) =>
                            key === 'manageBooks'
                              ? 'Books'
                              : key === 'manageRequests'
                              ? 'Requests'
                              : key === 'manageMedia'
                              ? 'Media'
                              : key === 'viewUsers'
                              ? 'Users'
                              : 'Branding',
                          );
                        return (
                          <tr key={adm.id} className="hover:bg-slate-50/70">
                            <td className="py-3.5 px-6">
                              <p className="font-semibold text-slate-900">{adm.username}</p>
                              <p className="text-xs text-slate-500">{adm.fullName}</p>
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                  isMain ? 'text-blue-700' : 'text-slate-700'
                                }`}
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                {isMain ? 'Super Admin (Main)' : 'Admin'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-600">
                              {isMain
                                ? 'Full System Control'
                                : activePermNames.length > 0
                                ? activePermNames.join(' · ')
                                : 'None'}
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`text-xs font-semibold ${
                                  adm.isActive ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {adm.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            <td className="py-3.5 px-6 text-right">
                              {isMain ? (
                                <span className="text-xs text-slate-400">Protected</span>
                              ) : (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openEditAdminModal(adm)}
                                    className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                                  >
                                    Permissions
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateAdmin(adm.id, {
                                        isActive: !adm.isActive,
                                      })
                                    }
                                    className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                                  >
                                    {adm.isActive ? 'Deactivate' : 'Activate'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setAdminToDelete(adm)}
                                    className="px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg"
                                  >
                                    Remove
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 6. WEBSITE CUSTOMIZATION SECTION */}
          {section === 'customization' && (
            <div className="space-y-6">
              {!perms.manageBranding ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                  <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto mb-3" />
                  <h3 className="font-display text-base font-bold text-slate-900">Branding Permission Required</h3>
                  <p className="text-sm text-slate-600 mt-1">
                    Only the Super Admin or administrators granted Branding permission can modify website customization.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  {/* Editor Controls */}
                  <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-900">
                          Appearance, Copy &amp; Theme Editor
                        </h2>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Preview your adjustments in real time before publishing to all visitors.
                        </p>
                      </div>
                      {hasDraftChanges && (
                        <span className="text-xs font-semibold text-amber-700">Unpublished changes</span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Website Name</label>
                        <input
                          type="text"
                          value={draftSettings.siteName}
                          onChange={(e) => setDraftSettings({ ...draftSettings, siteName: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Tagline / Subtitle</label>
                        <input
                          type="text"
                          value={draftSettings.siteTagline}
                          onChange={(e) => setDraftSettings({ ...draftSettings, siteTagline: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Homepage Welcome Headline</label>
                      <input
                        type="text"
                        value={draftSettings.welcomeHeadline}
                        onChange={(e) => setDraftSettings({ ...draftSettings, welcomeHeadline: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Welcome Message</label>
                      <textarea
                        rows={3}
                        value={draftSettings.welcomeMessage}
                        onChange={(e) => setDraftSettings({ ...draftSettings, welcomeMessage: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Website Description (Meta &amp; Footer)
                      </label>
                      <textarea
                        rows={2}
                        value={draftSettings.siteDescription}
                        onChange={(e) => setDraftSettings({ ...draftSettings, siteDescription: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    {/* Theme & Colors */}
                    <div className="pt-4 border-t border-slate-200 space-y-4">
                      <p className="text-xs font-semibold text-slate-700">Theme Presets &amp; Primary Colors</p>
                      <div className="flex flex-wrap gap-2">
                        {COLOR_PRESETS.map((preset) => (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() =>
                              setDraftSettings({
                                ...draftSettings,
                                primaryColor: preset.primary,
                                accentColor: preset.accent,
                              })
                            }
                            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-black/10"
                              style={{ backgroundColor: preset.primary }}
                            />
                            {preset.name}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Primary Color</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={draftSettings.primaryColor}
                              onChange={(e) => setDraftSettings({ ...draftSettings, primaryColor: e.target.value })}
                              className="w-10 h-9 rounded border border-slate-300 cursor-pointer"
                            />
                            <input
                              type="text"
                              value={draftSettings.primaryColor}
                              onChange={(e) => setDraftSettings({ ...draftSettings, primaryColor: e.target.value })}
                              className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Homepage Layout</label>
                          <select
                            value={draftSettings.heroLayout}
                            onChange={(e) =>
                              setDraftSettings({
                                ...draftSettings,
                                heroLayout: e.target.value as SiteSettings['heroLayout'],
                              })
                            }
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="split">Split (Text + Banner)</option>
                            <option value="centered">Centered Editorial</option>
                            <option value="compact">Compact Header</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Surface Theme</label>
                          <select
                            value={draftSettings.surfaceTheme}
                            onChange={(e) =>
                              setDraftSettings({
                                ...draftSettings,
                                surfaceTheme: e.target.value as SiteSettings['surfaceTheme'],
                              })
                            }
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="light-blue">Light Blue &amp; White</option>
                            <option value="crisp-white">Pure White</option>
                            <option value="slate-contrast">Cool Slate</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-6 pt-1">
                        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={draftSettings.showStatsStrip}
                            onChange={(e) =>
                              setDraftSettings({ ...draftSettings, showStatsStrip: e.target.checked })
                            }
                            className="w-4 h-4 rounded border-slate-300"
                          />
                          Show Live KPI Strip on Homepage
                        </label>
                        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={draftSettings.showHeroBanner}
                            onChange={(e) =>
                              setDraftSettings({ ...draftSettings, showHeroBanner: e.target.checked })
                            }
                            className="w-4 h-4 rounded border-slate-300"
                          />
                          Show Hero Banner Image
                        </label>
                      </div>
                    </div>

                    {/* Homepage Banner & Page Background Upload */}
                    <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 border border-slate-200 rounded-xl space-y-3">
                        <p className="text-xs font-semibold text-slate-900">Homepage Hero Banner</p>
                        {draftSettings.heroBannerUrl ? (
                          <img
                            src={draftSettings.heroBannerUrl}
                            alt="Hero banner preview"
                            className="w-full h-28 object-cover rounded-lg border border-slate-200"
                          />
                        ) : (
                          <div className="w-full h-28 rounded-lg bg-slate-100 flex items-center justify-center text-xs text-slate-500">
                            No banner image
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            {uploadingAssetKind === 'banner' ? 'Uploading...' : 'Upload Banner'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => handleBrandUpload(e, 'banner')}
                            />
                          </label>
                          {draftSettings.heroBannerUrl && (
                            <button
                              type="button"
                              onClick={() => setDraftSettings({ ...draftSettings, heroBannerUrl: '' })}
                              className="px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 rounded-lg"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="p-4 border border-slate-200 rounded-xl space-y-3">
                        <p className="text-xs font-semibold text-slate-900">Homepage Background Image</p>
                        {draftSettings.pageBackgroundUrl ? (
                          <img
                            src={draftSettings.pageBackgroundUrl}
                            alt="Background preview"
                            className="w-full h-28 object-cover rounded-lg border border-slate-200"
                          />
                        ) : (
                          <div className="w-full h-28 rounded-lg bg-slate-100 flex items-center justify-center text-xs text-slate-500">
                            Default clean canvas
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            {uploadingAssetKind === 'background' ? 'Uploading...' : 'Upload Background'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => handleBrandUpload(e, 'background')}
                            />
                          </label>
                          {draftSettings.pageBackgroundUrl && (
                            <button
                              type="button"
                              onClick={() => setDraftSettings({ ...draftSettings, pageBackgroundUrl: '' })}
                              className="px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 rounded-lg"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onPreviewLiveSite(draftSettings)}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                      >
                        <Eye className="w-4 h-4" />
                        Preview on Live Site
                      </button>

                      <div className="flex items-center gap-2">
                        {hasDraftChanges && (
                          <button
                            type="button"
                            onClick={() => setDraftSettings(siteSettings)}
                            className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-900"
                          >
                            Discard
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={publishingSettings}
                          onClick={handlePublishDraft}
                          style={{ backgroundColor: draftSettings.primaryColor }}
                          className="inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:opacity-90 rounded-lg disabled:opacity-60"
                        >
                          {publishingSettings && <Loader2 className="w-4 h-4 animate-spin" />}
                          Publish Changes
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Embedded Live Preview Pane */}
                  <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden sticky top-20">
                    <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">Live Homepage Preview</span>
                      <span className="text-xs font-mono text-slate-500">{draftSettings.heroLayout}</span>
                    </div>

                    <div className="p-5 space-y-4">
                      {/* Mini Navbar */}
                      <div className="border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between bg-white">
                        <div className="flex items-center gap-2 min-w-0">
                          {draftSettings.logoUrl && (
                            <img
                              src={draftSettings.logoUrl}
                              alt="Logo"
                              className="w-5 h-5 rounded object-contain bg-slate-50"
                            />
                          )}
                          <span className="font-display text-sm font-bold text-slate-900 truncate">
                            {draftSettings.siteName || 'Library'}
                          </span>
                        </div>
                        <span
                          style={{ backgroundColor: draftSettings.primaryColor }}
                          className="px-2.5 py-1 text-[11px] font-semibold text-white rounded"
                        >
                          Register
                        </span>
                      </div>

                      {/* Mini Hero */}
                      <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
                        <p style={{ color: draftSettings.primaryColor }} className="text-[11px] font-semibold">
                          {draftSettings.siteTagline}
                        </p>
                        <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
                          {draftSettings.welcomeHeadline}
                        </h3>
                        <p className="text-xs text-slate-600 line-clamp-3">{draftSettings.welcomeMessage}</p>
                        {draftSettings.showHeroBanner && draftSettings.heroBannerUrl && (
                          <img
                            src={draftSettings.heroBannerUrl}
                            alt="Preview banner"
                            className="w-full h-28 object-cover rounded-lg border border-slate-200"
                          />
                        )}
                        <div className="flex items-center gap-2 pt-1">
                          <span
                            style={{ backgroundColor: draftSettings.primaryColor }}
                            className="px-3 py-1.5 text-[11px] font-semibold text-white rounded-md"
                          >
                            Browse Catalog
                          </span>
                          <span className="px-3 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-md">
                            Create Account
                          </span>
                        </div>
                      </div>

                      {draftSettings.showStatsStrip && (
                        <div className="grid grid-cols-4 border border-slate-200 rounded-lg divide-x divide-slate-200 text-center py-2.5 bg-white">
                          <div>
                            <p className="text-[10px] text-slate-500">Books</p>
                            <p className="text-sm font-bold text-slate-900 tabular-nums">{stats.totalBooks}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">Available</p>
                            <p style={{ color: draftSettings.primaryColor }} className="text-sm font-bold tabular-nums">
                              {stats.availableBooks}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">Users</p>
                            <p className="text-sm font-bold text-slate-900 tabular-nums">{stats.registeredUsers}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">Pending</p>
                            <p className="text-sm font-bold text-slate-900 tabular-nums">{stats.pendingRequests}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 7. LOGO AND BRANDING + MEDIA GALLERY SECTION */}
          {section === 'branding' && (
            <div className="space-y-6">
              {!perms.manageBranding && !perms.manageMedia ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                  <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto mb-3" />
                  <h3 className="font-display text-base font-bold text-slate-900">Permission Required</h3>
                  <p className="text-sm text-slate-600 mt-1">
                    You do not have Media or Branding permissions to modify brand assets.
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Website Logo */}
                    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-900">Website Logo</h2>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Displayed in the navigation bar and website footer (PNG, JPEG, or WEBP).
                        </p>
                      </div>

                      <div className="h-32 border border-dashed border-slate-300 rounded-xl bg-slate-50 flex items-center justify-center p-4">
                        {draftSettings.logoUrl ? (
                          <img
                            src={draftSettings.logoUrl}
                            alt="Current website logo"
                            className="max-h-24 object-contain"
                          />
                        ) : (
                          <span className="text-xs text-slate-500">No custom logo uploaded (text wordmark active)</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer">
                          <Upload className="w-4 h-4" />
                          {uploadingAssetKind === 'logo' ? 'Uploading...' : 'Upload / Replace Logo'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => handleBrandUpload(e, 'logo')}
                          />
                        </label>
                        {draftSettings.logoUrl && (
                          <button
                            type="button"
                            onClick={() => setDraftSettings({ ...draftSettings, logoUrl: '' })}
                            className="px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg"
                          >
                            Remove Logo
                          </button>
                        )}
                        {hasDraftChanges && perms.manageBranding && (
                          <button
                            type="button"
                            onClick={handlePublishDraft}
                            disabled={publishingSettings}
                            className="ml-auto px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                          >
                            {publishingSettings ? 'Publishing...' : 'Publish Logo'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Website Favicon */}
                    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-900">Browser Favicon</h2>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Displayed in browser tabs and bookmarks (PNG, ICO, or WEBP).
                        </p>
                      </div>

                      <div className="h-32 border border-dashed border-slate-300 rounded-xl bg-slate-50 flex items-center justify-center p-4">
                        {draftSettings.faviconUrl ? (
                          <div className="flex items-center gap-3 px-4 py-2 bg-white border border-slate-200 rounded-lg shadow-xs">
                            <img
                              src={draftSettings.faviconUrl}
                              alt="Favicon preview"
                              className="w-6 h-6 object-contain"
                            />
                            <span className="text-xs font-medium text-slate-800">{draftSettings.siteName}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">Default browser icon active</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer">
                          <Upload className="w-4 h-4" />
                          {uploadingAssetKind === 'favicon' ? 'Uploading...' : 'Upload / Replace Favicon'}
                          <input
                            type="file"
                            accept="image/png,image/x-icon,image/webp,image/jpeg"
                            className="hidden"
                            onChange={(e) => handleBrandUpload(e, 'favicon')}
                          />
                        </label>
                        {draftSettings.faviconUrl && (
                          <button
                            type="button"
                            onClick={() => setDraftSettings({ ...draftSettings, faviconUrl: '' })}
                            className="px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg"
                          >
                            Remove Favicon
                          </button>
                        )}
                        {hasDraftChanges && perms.manageBranding && (
                          <button
                            type="button"
                            onClick={handlePublishDraft}
                            disabled={publishingSettings}
                            className="ml-auto px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                          >
                            {publishingSettings ? 'Publishing...' : 'Publish Favicon'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Uploaded Image Library Grid */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-900">
                          Uploaded Media &amp; Book Cover Library ({mediaAssets.length})
                        </h2>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Upload book covers from desktop or mobile and manage stored brand imagery.
                        </p>
                      </div>
                      {perms.manageMedia && (
                        <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer self-start sm:self-auto">
                          <Upload className="w-4 h-4" />
                          {uploadingAssetKind === 'book_cover' ? 'Uploading...' : 'Upload Book Cover'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => handleBrandUpload(e, 'book_cover')}
                          />
                        </label>
                      )}
                    </div>

                    {mediaAssets.length === 0 ? (
                      <div className="p-10 text-center text-sm text-slate-600">
                        No custom images uploaded yet. Upload a logo, favicon, banner, or book cover above.
                      </div>
                    ) : (
                      <div className="p-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                        {mediaAssets.map((asset) => (
                          <div key={asset.id} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                            <div className="aspect-square bg-slate-100">
                              <img
                                src={asset.url}
                                alt={asset.originalName}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="p-3 space-y-1.5">
                              <p className="text-xs font-semibold text-slate-900 truncate" title={asset.originalName}>
                                {asset.originalName}
                              </p>
                              <p className="text-[11px] text-slate-500 capitalize">
                                {asset.assetKind.replace('_', ' ')} · {Math.round(asset.sizeBytes / 1024)} KB
                              </p>
                              {perms.manageMedia && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteMedia(asset.id)}
                                  className="w-full mt-1 px-2 py-1 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-md"
                                >
                                  Delete Image
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* 8. NOTIFICATIONS SECTION */}
          {section === 'notifications' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleBroadcastSubmit}
                className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">Send Member Notification</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Deliver announcements or pickup reminders directly to member dashboards.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Recipient</label>
                  <select
                    value={String(notifTarget)}
                    onChange={(e) =>
                      setNotifTarget(e.target.value === 'all' ? 'all' : Number(e.target.value))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="all">All Active Members ({members.filter((m) => m.isActive).length})</option>
                    {members
                      .filter((m) => m.isActive)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.username} ({m.fullName})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                    placeholder="e.g. Extended Weekend Hours"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Message</label>
                  <textarea
                    rows={4}
                    required
                    value={notifMessage}
                    onChange={(e) => setNotifMessage(e.target.value)}
                    placeholder="Write the message members will see in their dashboard..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sendingNotif}
                  style={{ backgroundColor: siteSettings.primaryColor }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 rounded-lg disabled:opacity-60"
                >
                  {sendingNotif ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Send Notification
                </button>
              </form>

              <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Recent Member Notifications ({sentNotifications.length})
                  </h2>
                </div>
                {sentNotifications.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-600">No notifications sent yet.</div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                    {sentNotifications.map((n) => (
                      <div key={n.id} className="px-6 py-3.5">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span>
                            To <span className="font-semibold text-slate-900">{n.recipientUsername}</span> ·{' '}
                            {n.type}
                          </span>
                          <span className="font-mono tabular-nums">{formatDateTime(n.createdAt)}</span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 mt-1">{n.title}</p>
                        <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 9. ACTIVITY LOGS SECTION */}
          {section === 'logs' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Administrator Activity Audit Log
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Chronological record of book edits, request decisions, branding updates, and admin actions.
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Filter logs..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {filteredLogs.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-600">No activity entries match your search.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-6">Date &amp; Time</th>
                        <th className="py-3 px-4">Admin</th>
                        <th className="py-3 px-4">Action</th>
                        <th className="py-3 px-4">Target</th>
                        <th className="py-3 px-6">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-6 text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-slate-900">{log.actorUsername}</span>
                            <span className="block text-[11px] text-slate-500">
                              {log.actorRole === 'super_admin' ? 'Super Admin' : 'Admin'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold text-blue-700 whitespace-nowrap">
                            {log.action.replace(/_/g, ' ')}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-800">{log.targetLabel}</td>
                          <td className="py-3 px-6 text-xs text-slate-600">{log.details || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 10. SETTINGS SECTION */}
          {section === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">Library Policy Settings</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Configure member registration and request limits (Super Admin only).
                  </p>
                </div>

                {!isSuperAdmin ? (
                  <p className="text-sm text-slate-600">
                    System policy settings can only be changed by the Main Super Admin.
                  </p>
                ) : (
                  <>
                    <label className="flex items-start gap-3 p-3.5 border border-slate-200 rounded-lg cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sysRegAllowed}
                        onChange={(e) => setSysRegAllowed(e.target.checked)}
                        className="w-4 h-4 mt-0.5 rounded border-slate-300"
                      />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Allow Public Member Registration</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          When disabled, new visitors cannot create member accounts.
                        </p>
                      </div>
                    </label>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Max Pending Requests per Member
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={sysMaxPending}
                        onChange={(e) => setSysMaxPending(e.target.value)}
                        className="w-32 px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={savingSys}
                      onClick={async () => {
                        setSavingSys(true);
                        try {
                          await onSaveSystemSettings({
                            allowPublicRegistration: sysRegAllowed,
                            maxPendingRequestsPerUser: Math.min(Math.max(Number(sysMaxPending) || 5, 1), 50),
                          });
                        } finally {
                          setSavingSys(false);
                        }
                      }}
                      style={{ backgroundColor: siteSettings.primaryColor }}
                      className="px-4 py-2 text-sm font-semibold text-white hover:opacity-90 rounded-lg disabled:opacity-60"
                    >
                      {savingSys ? 'Saving...' : 'Save Policy Settings'}
                    </button>
                  </>
                )}
              </div>

              <form
                onSubmit={handlePasswordChangeSubmit}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">Change My Admin Password</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Update your administrator sign-in password securely on the server.
                  </p>
                </div>

                {pwdError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                    {pwdError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
                  <input
                    type="password"
                    required
                    value={curPwd}
                    onChange={(e) => setCurPwd(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                  <input
                    type="password"
                    required
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                  <input
                    type="password"
                    required
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingPwd}
                  className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-60"
                >
                  {savingPwd ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Book Modal with Direct File Upload */}
      {bookModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingBook ? 'Edit Book Details' : 'Add New Book'}
              </h2>
              <button
                type="button"
                onClick={() => setBookModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleBookSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Book Title</label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Author Name</label>
                  <input
                    type="text"
                    required
                    value={formAuthor}
                    onChange={(e) => setFormAuthor(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Category</label>
                  <input
                    type="text"
                    required
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  required
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">ISBN</label>
                  <input
                    type="text"
                    value={formIsbn}
                    onChange={(e) => setFormIsbn(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Year</label>
                  <input
                    type="number"
                    value={formYear}
                    onChange={(e) => setFormYear(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Total Copies</label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    required
                    value={formCopies}
                    onChange={(e) => setFormCopies(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Book Cover Upload & Selection */}
              <div className="p-3.5 border border-slate-200 rounded-xl bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">Book Cover Image</span>
                  {formCover && (
                    <button
                      type="button"
                      onClick={() => setFormCover('')}
                      className="text-xs font-semibold text-red-700 hover:underline"
                    >
                      Remove cover
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-14 h-18 rounded-md overflow-hidden border border-slate-200 shrink-0 bg-white">
                    <BookCover
                      src={formCover}
                      title={formTitle || 'Preview'}
                      author={formAuthor || 'Author'}
                      category={formCategory || 'Book'}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="flex-1 space-y-2">
                    {perms.manageMedia && (
                      <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingCoverInModal ? 'Uploading image...' : 'Upload Cover from Device'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={handleBookCoverUpload}
                        />
                      </label>
                    )}

                    <select
                      value={
                        COVER_PRESETS.some((p) => p.value === formCover) ||
                        mediaAssets.some((m) => m.url === formCover)
                          ? formCover
                          : ''
                      }
                      onChange={(e) => setFormCover(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {COVER_PRESETS.map((preset) => (
                        <option key={preset.label} value={preset.value}>
                          {preset.label}
                        </option>
                      ))}
                      {mediaAssets
                        .filter((m) => m.assetKind === 'book_cover')
                        .map((m) => (
                          <option key={m.id} value={m.url}>
                            Uploaded: {m.originalName}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={formAvailable}
                  onChange={(e) => setFormAvailable(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300"
                />
                Mark volume as available for member requests
              </label>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setBookModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingBook}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60"
                >
                  {savingBook && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingBook ? 'Save Changes' : 'Add to Catalog'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Book Confirmation */}
      {bookToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl">
            <h2 className="font-display text-lg font-bold text-slate-900">Confirm Book Deletion</h2>
            <p className="text-sm text-slate-600 mt-2">
              Permanently remove <span className="font-semibold text-slate-900">"{bookToDelete.title}"</span> from the catalog?
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setBookToDelete(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === `del-${bookToDelete.id}`}
                onClick={async () => {
                  setBusyId(`del-${bookToDelete.id}`);
                  try {
                    await onDeleteBook(bookToDelete);
                    setBookToDelete(null);
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                Delete Book
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Request Decision Modal */}
      {decisionPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusyId(`req-${decisionPrompt.request.id}`);
              try {
                await onDecideRequest(
                  decisionPrompt.request.id,
                  decisionPrompt.decision,
                  decisionNote.trim(),
                );
                setDecisionPrompt(null);
                setDecisionNote('');
              } finally {
                setBusyId(null);
              }
            }}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl"
          >
            <h2 className="font-display text-lg font-bold text-slate-900">
              {decisionPrompt.decision === 'Approved' ? 'Approve Book Request' : 'Reject Book Request'}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Member <span className="font-semibold text-slate-900">{decisionPrompt.request.username}</span>{' '}
              requested <span className="font-semibold text-slate-900">"{decisionPrompt.request.bookTitle}"</span>.
            </p>
            <div className="mt-4">
              <label className="block text-sm font-medium text-slate-700 mb-1">Notification Note (optional)</label>
              <textarea
                rows={3}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDecisionPrompt(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === `req-${decisionPrompt.request.id}`}
                className={`px-4 py-2 text-sm font-semibold text-white rounded-lg ${
                  decisionPrompt.decision === 'Approved' ? 'bg-emerald-600' : 'bg-red-600'
                }`}
              >
                Confirm {decisionPrompt.decision}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Admin Account Modal (Super Admin Only) */}
      {adminModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingAdmin ? `Edit Admin: ${editingAdmin.username}` : 'Create Administrator Account'}
              </h2>
              <button
                type="button"
                onClick={() => setAdminModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {adminFormError && (
              <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                {adminFormError}
              </div>
            )}

            <form onSubmit={handleAdminFormSubmit} className="mt-4 space-y-4">
              {!editingAdmin && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Username</label>
                  <input
                    type="text"
                    required
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    placeholder="e.g. librarian_sara"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={adminFullName}
                  onChange={(e) => setAdminFullName(e.target.value)}
                  placeholder="Sara Ahmed"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {editingAdmin ? 'Reset Password (leave blank to keep current)' : 'Password'}
                </label>
                <input
                  type="password"
                  required={!editingAdmin}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 space-y-2">
                <p className="text-xs font-semibold text-slate-700">Assigned Permissions</p>
                {(
                  [
                    { key: 'manageBooks', label: 'Add, edit, and delete books' },
                    { key: 'manageRequests', label: 'Approve or reject book requests' },
                    { key: 'manageMedia', label: 'Upload & delete book cover images' },
                    { key: 'viewUsers', label: 'View registered member accounts' },
                    { key: 'manageBranding', label: 'Customize website branding & layout' },
                  ] as const
                ).map((perm) => (
                  <label key={perm.key} className="flex items-center gap-2.5 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={adminPerms[perm.key]}
                      onChange={(e) =>
                        setAdminPerms((prev) => ({ ...prev, [perm.key]: e.target.checked }))
                      }
                      className="w-4 h-4 rounded border-slate-300"
                    />
                    {perm.label}
                  </label>
                ))}
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setAdminModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAdmin}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  {savingAdmin && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingAdmin ? 'Save Permissions' : 'Create Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Admin Confirmation */}
      {adminToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl">
            <h2 className="font-display text-lg font-bold text-slate-900">Remove Administrator</h2>
            <p className="text-sm text-slate-600 mt-2">
              Are you sure you want to remove administrator{' '}
              <span className="font-semibold text-slate-900">{adminToDelete.username}</span>? They will immediately lose all dashboard access.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setAdminToDelete(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteAdmin(adminToDelete.id);
                  setAdminToDelete(null);
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                Remove Admin
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
