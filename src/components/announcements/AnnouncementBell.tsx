import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCheck, Megaphone, X } from 'lucide-react';
import { useAuth, usePreferences } from '../../app/providers';
import { listAnnouncements } from '../../lib/firestoreApi';
import type { AnnouncementRecord } from '../../types/models';

function readKey(uid: string) {
  return `shomoymoto_announcement_read_${uid}`;
}

function loadReadIds(uid: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(readKey(uid));
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

/**
 * Dashboard announcement icon + notifications-style panel.
 * Backdrop is fully transparent (no blur, no colour) so the dashboard
 * stays visible behind the panel, as requested.
 */
export function AnnouncementBell() {
  const { user } = useAuth();
  const { language } = usePreferences();
  const isBn = language === 'bn';
  const uid = user?.uid ?? '';

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AnnouncementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (uid) setReadIds(loadReadIds(uid));
  }, [uid]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await listAnnouncements(50);
      setItems(list.filter((a) => a.status === 'published'));
    } catch {
      setItems([]);
      setError(isBn ? 'ঘোষণা লোড করা যায়নি। আবার চেষ্টা করুন।' : 'Could not load announcements. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [isBn]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const persist = useCallback(
    (next: Set<string>) => {
      setReadIds(next);
      if (!uid) return;
      try {
        window.localStorage.setItem(readKey(uid), JSON.stringify(Array.from(next).slice(-200)));
      } catch {
        /* storage unavailable: read state just won't persist */
      }
    },
    [uid],
  );

  const unreadCount = useMemo(
    () => items.filter((a) => !readIds.has(a.id)).length,
    [items, readIds],
  );

  const markRead = (id: string) => {
    if (readIds.has(id)) return;
    persist(new Set([...readIds, id]));
  };

  const markAllRead = () => {
    persist(new Set([...readIds, ...items.map((a) => a.id)]));
  };

  const formatDate = (ann: AnnouncementRecord) => {
    const d = ann.createdAt?.toDate?.();
    if (!d) return '';
    return new Intl.DateTimeFormat(isBn ? 'bn-BD' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          void load();
        }}
        aria-label={isBn ? 'ঘোষণা' : 'Announcements'}
        title={isBn ? 'ঘোষণা' : 'Announcements'}
        className="relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] transition-colors hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF] dark:hover:bg-white/10"
      >
        <Megaphone className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#E53935] px-1 text-[10px] leading-none font-extrabold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open &&
        createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-transparent"
          role="dialog"
          aria-modal="false"
          aria-label={isBn ? 'ঘোষণা' : 'Announcements'}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="absolute top-20 right-3 z-[10000] flex max-h-[min(70dvh,560px)] w-[min(92vw,380px)] flex-col overflow-hidden rounded-[28px] border border-[#DCE6EF] bg-white text-[#102A43] opacity-100 shadow-[0_24px_60px_-12px_rgba(16,42,67,0.55)] sm:right-6 dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#DCE6EF]/75 px-5 py-4 dark:border-[#1B3350]/85">
              <h2 className="flex items-center gap-2 text-[16px] font-bold">
                <Megaphone className="h-4 w-4 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
                {isBn ? 'ঘোষণা' : 'Announcements'}
              </h2>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-bold text-[#1565C0] hover:bg-[#1E88E5]/8 dark:text-[#29B6F6]"
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {isBn ? 'সব পড়া হয়েছে' : 'Mark all read'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full hover:bg-[#1E88E5]/8"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
              {loading ? (
                <p className="px-2 py-6 text-center text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                  {isBn ? 'লোড হচ্ছে...' : 'Loading...'}
                </p>
              ) : error ? (
                <div className="px-2 py-6 text-center">
                  <p className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">{error}</p>
                  <button
                    type="button"
                    onClick={() => void load()}
                    className="mt-3 cursor-pointer rounded-full border border-[#DCE6EF] px-4 py-1.5 text-[12px] font-bold dark:border-[#1B3350]"
                  >
                    {isBn ? 'আবার চেষ্টা করুন' : 'Retry'}
                  </button>
                </div>
              ) : items.length === 0 ? (
                <p className="px-2 py-6 text-center text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                  {isBn ? 'এখনো কোনো ঘোষণা নেই।' : 'No announcements yet.'}
                </p>
              ) : (
                <ul className="space-y-2">
                  {items.map((ann) => {
                    const unread = !readIds.has(ann.id);
                    const title = isBn ? ann.titleBn || ann.titleEn : ann.titleEn || ann.titleBn;
                    const body = isBn ? ann.bodyBn || ann.bodyEn : ann.bodyEn || ann.bodyBn;
                    return (
                      <li key={ann.id}>
                        <button
                          type="button"
                          onClick={() => markRead(ann.id)}
                          className={`w-full cursor-pointer rounded-2xl border px-4 py-3 text-left transition-colors ${
                            unread
                              ? 'border-[#1E88E5]/35 bg-[#1E88E5]/6 dark:border-[#29B6F6]/35 dark:bg-[#29B6F6]/8'
                              : 'border-[#DCE6EF] bg-transparent dark:border-[#1B3350]'
                          }`}
                        >
                          <span className="flex items-start gap-2">
                            {unread && (
                              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#1E88E5] dark:bg-[#29B6F6]" aria-hidden="true" />
                            )}
                            <span className="min-w-0">
                              <span className="block text-[14px] leading-[19px] font-bold break-words">{title}</span>
                              {body && (
                                <span className="mt-1 block text-[13px] leading-[18px] break-words whitespace-pre-line text-[#5B7186] dark:text-[#9FB3C8]">
                                  {body}
                                </span>
                              )}
                              {formatDate(ann) && (
                                <span className="mt-1.5 block text-[11px] font-medium text-[#5B7186] dark:text-[#9FB3C8]">
                                  {formatDate(ann)}
                                </span>
                              )}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>,
        document.body,
        )}
    </>
  );
}
