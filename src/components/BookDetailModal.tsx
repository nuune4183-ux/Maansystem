import { CheckCircle2, Clock, X, XCircle } from 'lucide-react';
import type { Book } from '../types';
import { BookCover } from './BookCover';

interface BookDetailModalProps {
  book: Book | null;
  hasPendingRequest: boolean;
  isSubmitting: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onRequestBook: (book: Book) => void;
}

export function BookDetailModal({
  book,
  hasPendingRequest,
  isSubmitting,
  isAdmin,
  onClose,
  onRequestBook,
}: BookDetailModalProps) {
  if (!book) return null;

  const available = book.isAvailable && book.availableCopies > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grid grid-cols-1 sm:grid-cols-5">
          <div className="sm:col-span-2 bg-slate-100 min-h-56">
            <BookCover
              src={book.coverImage}
              title={book.title}
              author={book.author}
              category={book.category}
              className="w-full h-full min-h-56"
            />
          </div>

          <div className="sm:col-span-3 p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-4">
                <div className="text-xs font-medium text-blue-700">
                  {book.category}
                  {book.publishedYear ? ` · ${book.publishedYear}` : ''}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close book details"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <h2 id="book-detail-title" className="font-display text-xl font-bold text-slate-900 mt-1">
                {book.title}
              </h2>
              <p className="text-sm text-slate-600 mt-1">by {book.author}</p>

              <p className="text-sm text-slate-700 leading-relaxed mt-4">{book.description}</p>

              <dl className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-slate-500">ISBN</dt>
                  <dd className="font-mono text-slate-800 mt-0.5 tabular-nums">{book.isbn || 'N/A'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Holdings</dt>
                  <dd className="font-mono text-slate-800 mt-0.5 tabular-nums">
                    {book.availableCopies} / {book.totalCopies} available
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-xs font-medium">
                {available ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700">Ready to request</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-slate-400" />
                    <span className="text-slate-600">Currently checked out</span>
                  </>
                )}
              </div>

              {!isAdmin && (
                <button
                  type="button"
                  disabled={!available || hasPendingRequest || isSubmitting}
                  onClick={() => onRequestBook(book)}
                  className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    hasPendingRequest
                      ? 'bg-amber-50 text-amber-800 border border-amber-200 inline-flex items-center gap-1.5'
                      : available
                      ? 'bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {hasPendingRequest ? (
                    <>
                      <Clock className="w-4 h-4" />
                      Request Pending
                    </>
                  ) : isSubmitting ? (
                    'Submitting...'
                  ) : (
                    'Request This Book'
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
