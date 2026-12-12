import { ArrowRight, BookOpen, RefreshCw, Search } from 'lucide-react';
import { useState } from 'react';
import { BookCard } from '../components/BookCard';
import type { AppRoute, AuthUser, Book, LibraryStats, SiteSettings } from '../types';

interface HomePageProps {
  books: Book[];
  categories: string[];
  stats: LibraryStats;
  siteSettings: SiteSettings;
  loading: boolean;
  error: string | null;
  user: AuthUser | null;
  pendingBookIds: Set<number>;
  submittingBookId: number | null;
  onRequestBook: (book: Book) => void;
  onInspectBook: (book: Book) => void;
  onNavigate: (route: AppRoute) => void;
  onRetryLoad: () => void;
}

export function HomePage({
  books,
  categories,
  stats,
  siteSettings,
  loading,
  error,
  user,
  pendingBookIds,
  submittingBookId,
  onRequestBook,
  onInspectBook,
  onNavigate,
  onRetryLoad,
}: HomePageProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available'>('all');

  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  const filteredBooks = books.filter((book) => {
    const matchesCategory = selectedCategory === 'All' || book.category === selectedCategory;
    const isAvail = book.isAvailable && book.availableCopies > 0;
    const matchesAvailability = availabilityFilter === 'all' || isAvail;
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      book.title.toLowerCase().includes(q) ||
      book.author.toLowerCase().includes(q) ||
      book.category.toLowerCase().includes(q) ||
      book.description.toLowerCase().includes(q);
    return matchesCategory && matchesAvailability && matchesSearch;
  });

  const surfaceBgClass =
    siteSettings.surfaceTheme === 'crisp-white'
      ? 'bg-white'
      : siteSettings.surfaceTheme === 'slate-contrast'
      ? 'bg-slate-100/80'
      : 'bg-white';

  const renderHeroCtas = (centered = false) => (
    <div className={`mt-8 flex flex-wrap items-center gap-4 ${centered ? 'justify-center' : ''}`}>
      <a
        href="#catalog"
        style={{ backgroundColor: siteSettings.primaryColor }}
        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 rounded-lg transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
      >
        Browse Catalog
        <ArrowRight className="w-4 h-4" />
      </a>

      {user?.role === 'member' ? (
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          style={{ color: siteSettings.primaryColor }}
          className="inline-flex items-center px-5 py-2.5 text-sm font-semibold bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Open My Dashboard
        </button>
      ) : isAdmin ? (
        <button
          type="button"
          onClick={() => onNavigate('admin-dashboard')}
          style={{ color: siteSettings.primaryColor }}
          className="inline-flex items-center px-5 py-2.5 text-sm font-semibold bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Open Admin Control Panel
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onNavigate('register')}
          className="inline-flex items-center px-5 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Create Member Account
        </button>
      )}
    </div>
  );

  return (
    <div
      style={
        siteSettings.pageBackgroundUrl
          ? {
              backgroundImage: `linear-gradient(to bottom, rgba(248, 250, 252, 0.92), rgba(248, 250, 252, 0.96)), url("${siteSettings.pageBackgroundUrl}")`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundAttachment: 'fixed',
            }
          : undefined
      }
    >
      {/* Hero Section */}
      <section className={`${surfaceBgClass} border-b border-slate-200`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          {siteSettings.heroLayout === 'centered' ? (
            <div className="max-w-3xl mx-auto text-center">
              <p
                style={{ color: siteSettings.primaryColor }}
                className="text-sm font-semibold tracking-wide mb-3"
              >
                {siteSettings.siteTagline}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] text-balance">
                {siteSettings.welcomeHeadline}
              </h1>
              <p className="mt-4 text-base text-slate-600 leading-relaxed">
                {siteSettings.welcomeMessage}
              </p>
              {renderHeroCtas(true)}
              {siteSettings.showHeroBanner && siteSettings.heroBannerUrl && (
                <div className="mt-10 h-64 sm:h-80 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                  <img
                    src={siteSettings.heroBannerUrl}
                    alt={`${siteSettings.siteName} banner`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
          ) : siteSettings.heroLayout === 'compact' ? (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <p
                  style={{ color: siteSettings.primaryColor }}
                  className="text-sm font-semibold tracking-wide mb-2"
                >
                  {siteSettings.siteTagline}
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-[1.15] text-balance">
                  {siteSettings.welcomeHeadline}
                </h1>
                <p className="mt-3 text-base text-slate-600 leading-relaxed">
                  {siteSettings.welcomeMessage}
                </p>
              </div>
              <div className="shrink-0">{renderHeroCtas(false)}</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              <div className={siteSettings.showHeroBanner && siteSettings.heroBannerUrl ? 'lg:col-span-6 flex flex-col justify-center' : 'lg:col-span-10 flex flex-col justify-center'}>
                <p
                  style={{ color: siteSettings.primaryColor }}
                  className="text-sm font-semibold tracking-wide mb-3"
                >
                  {siteSettings.siteTagline}
                </p>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-slate-900 leading-[1.12] text-balance">
                  {siteSettings.welcomeHeadline}
                </h1>
                <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                  {siteSettings.welcomeMessage}
                </p>
                {renderHeroCtas(false)}
              </div>

              {siteSettings.showHeroBanner && siteSettings.heroBannerUrl && (
                <div className="lg:col-span-6">
                  <div className="relative h-64 sm:h-80 lg:h-full min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                    <img
                      src={siteSettings.heroBannerUrl}
                      alt={`${siteSettings.siteName} reading hall`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4-column live KPI strip */}
          {siteSettings.showStatsStrip && (
            <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-slate-50/80 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
              <div className="p-5 sm:p-6">
                <p className="text-xs font-medium text-slate-500">Total Books</p>
                <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                  {stats.totalBooks}
                </p>
              </div>
              <div className="p-5 sm:p-6 border-l border-slate-200 lg:border-l-0">
                <p className="text-xs font-medium text-slate-500">Available Books</p>
                <p
                  style={{ color: siteSettings.primaryColor }}
                  className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tabular-nums"
                >
                  {stats.availableBooks}
                </p>
              </div>
              <div className="p-5 sm:p-6">
                <p className="text-xs font-medium text-slate-500">Registered Users</p>
                <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                  {stats.registeredUsers}
                </p>
              </div>
              <div className="p-5 sm:p-6 border-l border-slate-200 lg:border-l-0">
                <p className="text-xs font-medium text-slate-500">Pending Requests</p>
                <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                  {stats.pendingRequests}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Catalog Section */}
      <section id="catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              Library Catalog
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Explore {books.length} cataloged volumes across {categories.length} subject areas.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search title, author, or topic..."
                aria-label="Search library books"
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>

            <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200 shrink-0">
              <button
                type="button"
                onClick={() => setAvailabilityFilter('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  availabilityFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Volumes
              </button>
              <button
                type="button"
                onClick={() => setAvailabilityFilter('available')}
                style={availabilityFilter === 'available' ? { color: siteSettings.primaryColor } : undefined}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  availabilityFilter === 'available'
                    ? 'bg-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Available Only
              </button>
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-8">
          {['All', ...categories].map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setSelectedCategory(category)}
              style={
                selectedCategory === category
                  ? { backgroundColor: siteSettings.primaryColor, borderColor: siteSettings.primaryColor }
                  : undefined
              }
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === category
                  ? 'text-white'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              {category}
            </button>
          ))}
        </div>

        {error ? (
          <div className="bg-white border border-red-200 rounded-xl p-8 text-center">
            <p className="text-sm font-medium text-red-700">{error}</p>
            <button
              type="button"
              onClick={onRetryLoad}
              style={{ backgroundColor: siteSettings.primaryColor }}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white hover:opacity-90 rounded-lg transition-opacity"
            >
              <RefreshCw className="w-4 h-4" />
              Retry Loading Catalog
            </button>
          </div>
        ) : loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-200" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-24 bg-slate-200 rounded" />
                  <div className="h-5 w-4/5 bg-slate-200 rounded" />
                  <div className="h-3 w-1/2 bg-slate-200 rounded" />
                  <div className="h-9 w-full bg-slate-100 rounded mt-4" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredBooks.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <h3 className="font-display text-lg font-semibold text-slate-900">
              No matching books found
            </h3>
            <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
              Try clearing your search terms or switching back to all subject categories.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('All');
                setAvailabilityFilter('all');
              }}
              className="mt-5 px-4 py-2 text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredBooks.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                hasPendingRequest={pendingBookIds.has(book.id)}
                isSubmitting={submittingBookId === book.id}
                isAdmin={isAdmin}
                onRequestBook={onRequestBook}
                onInspectBook={onInspectBook}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
