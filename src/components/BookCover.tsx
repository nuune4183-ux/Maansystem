import { BookOpen } from 'lucide-react';
import { useState } from 'react';

interface BookCoverProps {
  src: string;
  title: string;
  author: string;
  category: string;
  className?: string;
}

export function BookCover({ src, title, author, category, className = '' }: BookCoverProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`relative flex flex-col justify-between p-5 bg-gradient-to-br from-blue-900 via-blue-800 to-slate-900 text-white select-none overflow-hidden ${className}`}
      >
        <div className="flex items-center justify-between text-xs text-blue-200 font-medium">
          <span className="truncate">{category}</span>
          <BookOpen className="w-4 h-4 shrink-0 text-blue-300" />
        </div>
        <div className="space-y-1.5 my-auto py-3">
          <p className="font-display text-base font-semibold leading-snug line-clamp-3 text-white">
            {title}
          </p>
          <p className="text-xs text-blue-200 truncate">{author}</p>
        </div>
        <div className="h-px bg-blue-400/30 w-full" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`Cover for ${title} by ${author}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-slate-100 ${className}`}
    />
  );
}
