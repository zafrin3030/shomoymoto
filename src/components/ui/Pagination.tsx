import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const PAGE_SIZE = 10;

export function Pagination({
  page,
  totalItems,
  onPageChange,
  language = 'en',
}: {
  page: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  language?: string;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  if (totalPages <= 1) return null;
  const isBn = language === 'bn';
  const pages: (number | '…')[] = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 2) pages.push(p);
    else if (pages[pages.length - 1] !== '…') pages.push('…');
  }
  const btn =
    'flex h-10 min-w-10 items-center justify-center rounded-full border px-2 text-[14px] font-semibold transition-colors disabled:opacity-40';
  return (
    <nav aria-label={isBn ? 'পৃষ্ঠা' : 'Pages'} className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
      <button type="button" aria-label={isBn ? 'আগের পৃষ্ঠা' : 'Previous page'} disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        className={`${btn} border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]`}>
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      {pages.map((p, i) =>
        p === '…' ? (
          <span key={`gap-${i}`} className="px-1 text-[#5B7186] dark:text-[#9FB3C8]">…</span>
        ) : (
          <button key={p} type="button" aria-current={p === page ? 'page' : undefined}
            onClick={() => onPageChange(p)}
            className={`${btn} ${p === page
              ? 'border-transparent bg-brand-gradient text-[#FFFFFF]'
              : 'border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]'}`}>
            {p}
          </button>
        ),
      )}
      <button type="button" aria-label={isBn ? 'পরের পৃষ্ঠা' : 'Next page'} disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        className={`${btn} border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]`}>
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </nav>
  );
}
