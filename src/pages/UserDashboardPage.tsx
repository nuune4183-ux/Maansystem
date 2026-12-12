import { Bell, BookOpen, Check, CheckCircle2, Clock, RefreshCw, Search, XCircle } from 'lucide-react';
import { useState } from 'react';
import { BookCard } from '../components/BookCard';
import type { AuthUser, Book, BookRequest, LibraryNotification } from '../types';

interface UserDashboardPageProps {
  user: AuthUser;
  books: Book[];
  requests: BookRequest[];
  notifications: LibraryNotification[];
  unreadCount: number;
  loading: boolean;
  submittingBookId: number | null;
  onRequestBook: (book: Book) => void;
  onInspectBook: (book: Book) => void;
  onMarkNotificationRead: (id: number) => void;
  onMarkAllNotificationsRead: () => void;
  onRefresh: () => void;
}

type DashboardTab = 'overview' | 'catalog' | 'requests' | 'notifications';

function formatDate(iso: string): string {
  const normalized = iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function UserDashboardPage({
  user,
  books,
  requests,
  notifications,
  unreadCount,
  loading,
  submittingBookId,
  onRequestBook,
  onInspectBook,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onRefresh,
}: UserDashboardPageProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [requestFilter, setRequestFilter] = useState<'All' | 'Pending' | 'Approved' | 'Rejected'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const pendingRequests = requests.filter((r) => r.status === 'Pending');
  const approvedRequests = requests.filter((r) => r.status === 'Approved');
  const rejectedRequests = requests.filter((r) => r.status === 'Rejected');
  const pendingBookIds = new Set(pendingRequests.map((r) => r.bookId));

  const filteredRequests = requests.filter((r) => requestFilter === 'All' || r.status === requestFilter);

  const availableBooks = books.filter((b) => {
    const isAvail = b.isAvailable && b.availableCopies > 0;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q);
    return isAvail && matchesSearch;
  });

  const renderStatus = (status: BookRequest['status']) => {
    if (status === 'Approved') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          Approved
        </span>
      );
    }
    if (status === 'Rejected') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
          <XCircle className="w-4 h-4 text-red-600" />
          Rejected
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
        <Clock className="w-4 h-4 text-amber-600" />
        Pending
      </span>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-semibold text-blue-700">Member Dashboard</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            Welcome, {user.username}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Track your borrow requests, read librarian updates, and request available volumes.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-700' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPI Strip */}
      <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Pending Requests</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-700 tabular-nums">
            {pendingRequests.length}
          </p>
        </div>
        <div className="p-5 border-l border-slate-200 lg:border-l-0">
          <p className="text-xs font-medium text-slate-500">Approved Requests</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums">
            {approvedRequests.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Rejected Requests</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-700 tabular-nums">
            {rejectedRequests.length}
          </p>
        </div>
        <div className="p-5 border-l border-slate-200 lg:border-l-0">
          <p className="text-xs font-medium text-slate-500">Unread Notifications</p>
          <p className="mt-1 font-display text-2xl font-bold text-blue-700 tabular-nums">
            {unreadCount}
          </p>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="mt-8 flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl overflow-x-auto">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'requests', label: `My Requests (${requests.length})` },
            { id: 'notifications', label: `Notifications${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
            { id: 'catalog', label: 'Available Books' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Recent Requests */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">My Book Requests</h2>
              <button
                type="button"
                onClick={() => setActiveTab('requests')}
                className="text-xs font-semibold text-blue-700 hover:text-blue-800"
              >
                View all
              </button>
            </div>

            {requests.length === 0 ? (
              <div className="p-8 text-center">
                <BookOpen className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-900">No book requests yet</p>
                <p className="text-xs text-slate-600 mt-1">
                  Browse available volumes to submit your first borrow request.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('catalog')}
                  className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  Browse Available Books
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {requests.slice(0, 6).map((req) => (
                  <div key={req.id} className="px-6 py-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{req.bookTitle}</p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        Requested {formatDate(req.requestDate)}
                        {req.bookCategory ? ` · ${req.bookCategory}` : ''}
                      </p>
                    </div>
                    <div className="shrink-0">{renderStatus(req.status)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Admin Notifications */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">
                Notifications
              </h2>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllNotificationsRead}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-800"
                >
                  Mark all read
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <div className="p-8 text-center">
                <Bell className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-900">No notifications yet</p>
                <p className="text-xs text-slate-600 mt-1">
                  Updates appear here when the administrator reviews your requests.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {notifications.slice(0, 5).map((notif) => (
                  <div
                    key={notif.id}
                    className={`px-6 py-4 ${notif.isRead ? 'bg-white' : 'bg-blue-50/50'}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">{notif.title}</p>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{notif.message}</p>
                        <p className="text-[11px] text-slate-400 mt-1.5 tabular-nums">
                          {formatDate(notif.createdAt)}
                        </p>
                      </div>
                      {!notif.isRead && (
                        <button
                          type="button"
                          onClick={() => onMarkNotificationRead(notif.id)}
                          title="Mark as read"
                          className="p-1.5 rounded-lg text-blue-700 hover:bg-blue-100 shrink-0"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* My Requests Tab */}
      {activeTab === 'requests' && (
        <div className="mt-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="font-display text-base font-bold text-slate-900">All My Book Requests</h2>

            <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200 self-start">
              {(['All', 'Pending', 'Approved', 'Rejected'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setRequestFilter(status)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    requestFilter === status
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {filteredRequests.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-600">
              No {requestFilter === 'All' ? '' : requestFilter.toLowerCase()} requests found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-6">Book Title</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Request Date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6">Librarian Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-6 font-medium text-slate-900">{req.bookTitle}</td>
                      <td className="py-3.5 px-4 text-slate-600">{req.bookCategory || '—'}</td>
                      <td className="py-3.5 px-4 text-slate-600 tabular-nums font-mono text-xs">
                        {formatDate(req.requestDate)}
                      </td>
                      <td className="py-3.5 px-4">{renderStatus(req.status)}</td>
                      <td className="py-3.5 px-6 text-slate-600 text-xs">
                        {req.adminNote || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Notifications Tab */}
      {activeTab === 'notifications' && (
        <div className="mt-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900">
              Admin Decisions &amp; Alerts
            </h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllNotificationsRead}
                className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg"
              >
                Mark all as read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-600">
              You have no notifications right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`px-6 py-4 flex items-start justify-between gap-4 ${
                    notif.isRead ? 'bg-white' : 'bg-blue-50/40'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                      <span
                        className={`font-semibold ${
                          notif.type === 'approved'
                            ? 'text-emerald-700'
                            : notif.type === 'rejected'
                            ? 'text-red-700'
                            : 'text-blue-700'
                        }`}
                      >
                        {notif.type === 'approved'
                          ? 'Approved'
                          : notif.type === 'rejected'
                          ? 'Declined'
                          : 'Notice'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatDate(notif.createdAt)}</span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">{notif.title}</p>
                    <p className="text-sm text-slate-600 mt-1">{notif.message}</p>
                  </div>

                  {!notif.isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkNotificationRead(notif.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg whitespace-nowrap shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Available Books Tab */}
      {activeTab === 'catalog' && (
        <div className="mt-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">Available Books</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Search available holdings and submit a borrow request directly.
              </p>
            </div>
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search available books..."
                aria-label="Search available books"
                className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {availableBooks.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              No available books match your search query.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {availableBooks.map((book) => (
                <BookCard
                  key={book.id}
                  book={book}
                  hasPendingRequest={pendingBookIds.has(book.id)}
                  isSubmitting={submittingBookId === book.id}
                  onRequestBook={onRequestBook}
                  onInspectBook={onInspectBook}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
