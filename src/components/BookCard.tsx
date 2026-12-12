import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { Book } from '../types';
import { BookCover } from './BookCover';

interface BookCardProps {
  book: Book;
  hasPendingRequest?: boolean;
  isSubmitting?: boolean;
  isAdmin?: boolean;
  onRequestBook: (book: Book) => void;
  onInspectBook: (book: Book) => void;
}

export function BookCard({
  book,
  hasPendingRequest = false,
  isSubmitting = false,
  isAdmin = false,
  onRequestBook,
  onInspectBook,
}: BookCardProps) {
  const available = book.isAvailable && book.availableCopies > 0;

  return (
    <article className="group flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden transition-colors hover:border-blue-300">
      <button
        type="button"
        onClick={() => onInspectBook(book)}
        className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
      >
        <BookCover
          src={book.coverImage}
          title={book.title}
          author={book.author}
          category={book.category}
          className="w-full h-full transition-transform duration-200 group-hover:scale-[1.02]"
        />
      </button>

      <div className="flex flex-col flex-1 p-5">
        {/* Clean unboxed metadata with typographic separator */}
        <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
          <span className="font-medium text-blue-700 truncate">{book.category}</span>
          {book.publishedYear && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{book.publishedYear}</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => onInspectBook(book)}
          className="text-left focus-visible:outline-none focus-visible:underline"
        >
          <h3 className="font-display text-base font-semibold text-slate-900 leading-snug line-clamp-2 group-hover:text-blue-700 transition-colors">
            {book.title}
          </h3>
        </button>

        <p className="text-sm text-slate-600 mt-1 truncate">by {book.author}</p>

        <p className="text-sm text-slate-600 mt-3 line-clamp-2 leading-relaxed flex-1">
          {book.description}
        </p>

        <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs font-medium min-w-0">
            {available ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-emerald-700 tabular-nums truncate">
                  Available · {book.availableCopies} {book.availableCopies === 1 ? 'copy' : 'copies'}
                </span>
              </>
            ) : (
              <>
                <XCircle className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-slate-600 truncate">Unavailable</span>
              </>
            )}
          </div>

          {!isAdmin && (
            <button
              type="button"
              disabled={!available || hasPendingRequest || isSubmitting}
              onClick={() => onRequestBook(book)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 ${
                hasPendingRequest
                  ? 'bg-amber-50 text-amber-800 border border-amber-200 cursor-default inline-flex items-center gap-1.5'
                  : available
                  ? 'bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              {hasPendingRequest ? (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  Pending
                </>
              ) : isSubmitting ? (
                'Sending...'
              ) : (
                'Request This Book'
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
