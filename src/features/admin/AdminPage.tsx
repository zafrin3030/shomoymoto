import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  Megaphone,
  Moon,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  ShieldOff,
  Sun,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth, usePreferences, useToast } from '../../app/providers';
import { auth } from '../../lib/firebase';
import { CURATED_BD_JOB_SOURCES } from '../../data/bdJobSources';
import {
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  listJobSources,
  updateAnnouncementStatus,
  } from '../../lib/firestoreApi';
import { mergeCuratedAndFirestoreSources } from '../../lib/jobSourceFilters';
import type { AnnouncementRecord, JobSourceRecord } from '../../types/models';
import { Button, Input, Textarea } from '../../components/ui/Primitives';
import { SourceActionButtons, SourceModals, useAdminSourceActions } from './AdminSourceActions';
import { BackButton } from '../../components/ui/BackButton';
import { StripedProgressBar } from '../../components/ui/Motion';
import { TiltCard } from '../../components/ui/Tilt3D';
import {
  computeJobCategoryShares,
  formatLocaleNumber,
  toLocaleDigits,
  type AdminRange,
  type AdminTab,
} from './adminData';
import {
  AdminCategoryRings,
  AdminLocalizedCount,
  AdminWeeklyArcGauge,
} from './AdminCharts';

/**
 * Simple, friendly blocked notice shown whenever a normal user or guest
 * tries to open an admin-only address directly.
 */
export function AdminAccessBlocked({
  backTo = '/',
  backLabelEn,
  backLabelBn,
  hideBackButton = false,
}: {
  backTo?: string;
  backLabelEn?: string;
  backLabelBn?: string;
  hideBackButton?: boolean;
}) {
  const { language } = usePreferences();
  const isBn = language === 'bn';
  void backLabelEn;
  void backLabelBn;

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg items-center justify-center px-4 py-12">
      <div className="surface-card w-full border border-[#DCE6EF] bg-white p-7 text-center sm:p-9 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#F4F7FA] text-[#1565C0] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#29B6F6]">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-[22px] leading-[28px] font-bold text-[#102A43] dark:text-white">
          {isBn ? 'এই পেজটি শুধু অ্যাডমিনের জন্য' : 'Admin access only'}
        </h1>
        <p className="mt-2.5 text-[15px] leading-[1.6] text-[#5B7186] dark:text-[#9FB3C8]">
          {isBn
            ? 'সাধারণ অ্যাকাউন্ট থেকে এই পেজ দেখা যাবে না। আপনার নিজের সব কাজ, নোট ও খরচ আগের মতোই ব্যবহার করতে পারবেন।'
            : 'This page is restricted to administrator accounts. You can keep using all your tasks, notes, calendar, and expenses as usual.'}
        </p>
        {!hideBackButton && (
          <div className="mt-6 flex justify-center">
            <BackButton fallbackTo={backTo} />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Owner-only Admin Dashboard (/app/admin).
 * Strict blue-cyan palette (#1E88E5 → #29B6F6), zero purple, zero private user data.
 * Shows live public collections (jobSources, announcements) and honest zero/empty states where aggregate analytics are not yet available.
 */
export function AdminPage() {
  const { language, toggleLanguage, theme, toggleTheme } = usePreferences();
  const { account, user, isAdmin, authReady, profileLoading } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const isBn = language === 'bn';

  const [activeTab, setActiveTabState] = useState<AdminTab>('overview');
  const [tabHistory, setTabHistory] = useState<AdminTab[]>([]);
  const setActiveTab = (next: AdminTab) => {
    if (next === activeTab) return;
    if (next === 'overview') {
      setTabHistory([]);
    } else {
      setTabHistory((h) => [...h.slice(-8), activeTab]);
    }
    setActiveTabState(next);
  };
  const goBackAdminTab = () => {
    if (tabHistory.length === 0) {
      setActiveTabState('overview');
      return;
    }
    const prev = tabHistory[tabHistory.length - 1];
    setTabHistory((h) => h.slice(0, -1));
    setActiveTabState(prev);
  };
  const [range, setRange] = useState<AdminRange>('month');
  const [jobFilter, setJobFilter] = useState<'all' | 'verified' | 'to_verify'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sources, setSources] = useState<JobSourceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [annLoading, setAnnLoading] = useState(true);
  const [annSaving, setAnnSaving] = useState(false);
  const [newAnnTitle, setNewAnnTitle] = useState('');
  const [newAnnBody, setNewAnnBody] = useState('');
  const {
    sourceBusyId, deleteSourceTarget, setDeleteSourceTarget,
    editSource, setEditSource, editForm, setEditForm, editSaving,
    handleToggleSourceVerification, handleDeleteSource, openEditSource, handleSaveEditSource,
  } = useAdminSourceActions({ isBn, pushToast, setSources });

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setAnnLoading(true);
      try {
        const [sourceList, annList] = await Promise.all([
          listJobSources({ includeDisabled: true }).catch(() => [] as JobSourceRecord[]),
          listAnnouncements(50).catch(() => [] as AnnouncementRecord[]),
        ]);
        if (!active) return;
        setSources(sourceList);
        setAnnouncements(annList);
      } finally {
        if (active) {
          setLoading(false);
          setAnnLoading(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  // All derived public job source metrics (real data when available, fallback to curated public list)
  const effectiveSources = useMemo(
    () =>
      mergeCuratedAndFirestoreSources(
        CURATED_BD_JOB_SOURCES as unknown as JobSourceRecord[],
        sources,
      ).filter((src) => src.enabled),
    [sources],
  );
  const totalSources = effectiveSources.length;
  const toVerifyCount = useMemo(
    () => effectiveSources.filter((s) => s.verificationStatus === 'to_verify').length,
    [effectiveSources],
  );
  const verifiedCount = totalSources - toVerifyCount;
  const verifiedPct = totalSources > 0 ? Math.round((verifiedCount / totalSources) * 100) : 0;
  const pendingPct = Math.max(0, 100 - verifiedPct);
  const categoryShares = useMemo(
    () => computeJobCategoryShares(effectiveSources),
    [effectiveSources],
  );

  const filteredSources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return effectiveSources.filter((s) => {
      if (jobFilter !== 'all' && s.verificationStatus !== jobFilter) return false;
      if (!q) return true;
      return (
        (s.nameEn || '').toLowerCase().includes(q) ||
        (s.nameBn || '').toLowerCase().includes(q) ||
        (s.officialUrl || '').toLowerCase().includes(q)
      );
    });
  }, [effectiveSources, jobFilter, searchQuery]);

  if (!authReady || profileLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7FA] dark:bg-[#050D1A]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#DCE6EF] border-t-[#1E88E5] dark:border-[#1B3350] dark:border-t-[#29B6F6]" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] text-[#102A43] dark:bg-[#050D1A] dark:text-white">
        <AdminAccessBlocked backTo={user ? '/app' : '/'} />
      </div>
    );
  }

  const handleAdminLogout = async () => {
    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }
    pushToast(
      isBn ? 'সাইন আউট সম্পন্ন হয়েছে।' : 'Signed out safely.',
      'info',
    );
    navigate('/', { replace: true });
  };

  const adminName =
    account?.displayName?.trim() ||
    user?.displayName?.trim() ||
    (isBn ? 'অ্যাডমিন' : 'Admin');
  const adminPhotoUrl = account?.photoUrl || user?.photoURL || undefined;
  const initials =
    adminName
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || '')
      .join('')
      .toUpperCase() || (isBn ? 'অ্যা' : 'A');

  const todayFormatted = new Intl.DateTimeFormat(isBn ? 'bn-BD' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const rangeOrder: AdminRange[] = ['week', 'month', 'year'];
  const cycleRange = (dir: -1 | 1) => {
    const idx = rangeOrder.indexOf(range);
    const next = rangeOrder[(idx + dir + rangeOrder.length) % rangeOrder.length];
    setRange(next);
  };
  const rangeLabel = (r: AdminRange) => {
    if (r === 'week') return isBn ? 'এই সপ্তাহ' : 'This week';
    if (r === 'month') return isBn ? 'এই মাস' : 'This month';
    return isBn ? 'এই বছর' : 'This year';
  };

  const navItems: { id: AdminTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
    {
      id: 'overview',
      label: isBn ? 'ওভারভিউ' : 'Overview',
      shortLabel: isBn ? 'হোম' : 'Home',
      icon: LayoutDashboard,
    },
    {
      id: 'jobs',
      label: isBn ? 'চাকরির লিংক' : 'Job Links',
      shortLabel: isBn ? 'লিংক' : 'Links',
      icon: Link2,
    },
    {
      id: 'announcements',
      label: isBn ? 'ঘোষণা' : 'Announcements',
      shortLabel: isBn ? 'ঘোষণা' : 'Alerts',
      icon: Megaphone,
    },
    {
      id: 'reports',
      label: isBn ? 'রিপোর্ট' : 'Reports',
      shortLabel: isBn ? 'রিপোর্ট' : 'Reports',
      icon: BarChart3,
    },
    {
      id: 'settings',
      label: isBn ? 'সেটিংস' : 'Settings',
      shortLabel: isBn ? 'সেটিংস' : 'Settings',
      icon: Settings,
    },
  ];

  const publishedAnnCount = announcements.filter((a) => a.status === 'published').length;

  const formatAnnDate = (ann: AnnouncementRecord) => {
    const dt = ann.createdAt?.toDate?.();
    if (!dt) return todayFormatted;
    return new Intl.DateTimeFormat(isBn ? 'bn-BD' : 'en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(dt);
  };

  const handleAddAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAnnTitle.trim() || annSaving) return;
    setAnnSaving(true);
    try {
      const title = newAnnTitle.trim();
      const body = newAnnBody.trim() || (isBn ? 'অ্যাডমিন কর্তৃক প্রকাশিত সাধারণ আপডেট।' : 'Public update posted by Admin.');
      await createAnnouncement({
        titleEn: title,
        titleBn: title,
        bodyEn: body,
        bodyBn: body,
        status: 'published',
      });
      const updated = await listAnnouncements(50).catch(() => [] as AnnouncementRecord[]);
      setAnnouncements(updated);
      setNewAnnTitle('');
      setNewAnnBody('');
      pushToast(isBn ? 'ঘোষণা প্রকাশিত হয়েছে।' : 'Announcement published.', 'success');
    } catch (err) {
      pushToast(
        err instanceof Error
          ? err.message
          : isBn
            ? 'ঘোষণা সংরক্ষণ করা যায়নি।'
            : 'Could not publish announcement.',
        'error',
      );
    } finally {
      setAnnSaving(false);
    }
  };

  const handleToggleAnnouncement = async (id: string) => {
    const target = announcements.find((a) => a.id === id);
    if (!target) return;
    const nextStatus = target.status === 'published' ? 'draft' : 'published';
    setAnnouncements((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: nextStatus } : a)),
    );
    try {
      await updateAnnouncementStatus(id, nextStatus);
    } catch (err) {
      setAnnouncements((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: target.status } : a)),
      );
      pushToast(
        err instanceof Error
          ? err.message
          : isBn
            ? 'স্ট্যাটাস আপডেট করা যায়নি।'
            : 'Could not update status.',
        'error',
      );
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      await deleteAnnouncement(id);
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      pushToast(isBn ? 'ঘোষণা মুছে ফেলা হয়েছে।' : 'Announcement removed.', 'info');
    } catch (err) {
      pushToast(
        err instanceof Error
          ? err.message
          : isBn
            ? 'ঘোষণা মুছে ফেলা যায়নি।'
            : 'Could not delete announcement.',
        'error',
      );
    }
  };

  const topKpis = [
    {
      id: 'total-users',
      label: isBn ? 'মোট ব্যবহারকারী' : 'Total Users',
      value: 0,
      delta: isBn ? 'সমষ্টিগত তথ্য এখনো সংযুক্ত হয়নি' : 'Aggregate count not connected yet',
      pct: 0,
      icon: Users,
      targetTab: 'reports' as AdminTab,
    },
    {
      id: 'active-today',
      label: isBn ? 'আজ সক্রিয়' : 'Active Today',
      value: 0,
      delta: isBn ? 'ব্যক্তিগত তথ্য দেখানো হয় না' : 'No private user data shown',
      pct: 0,
      icon: Activity,
      targetTab: 'reports' as AdminTab,
    },
    {
      id: 'new-users',
      label: isBn ? 'এই মাসে নতুন' : 'New Users This Month',
      value: 0,
      delta: isBn ? 'সমষ্টিগত তথ্য এখনো সংযুক্ত হয়নি' : 'Aggregate count not connected yet',
      pct: 0,
      icon: UserPlus,
      targetTab: 'reports' as AdminTab,
    },
    {
      id: 'job-links-verified',
      label: isBn ? 'যাচাইকৃত চাকরির লিংক' : 'Job Links Verified',
      value: verifiedCount,
      delta: isBn
        ? `${toLocaleDigits(totalSources, true)}টির মধ্যে ${toLocaleDigits(verifiedPct, true)}% যাচাইকৃত`
        : `${verifiedPct}% of ${totalSources} sources verified`,
      pct: verifiedPct,
      icon: CheckCircle2,
      targetTab: 'jobs' as AdminTab,
    },
  ];

  const recentPublicSources = effectiveSources.slice(0, 4);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F4F7FA] text-[#102A43] dark:bg-[#050D1A] dark:text-white">
      {/* Subtle blue-cyan ambient glow corners */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-24 -top-24 h-80 w-80 rounded-full bg-[#29B6F6]/16 blur-3xl dark:bg-[#1E88E5]/18"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-24 -right-24 h-96 w-96 rounded-full bg-[#1E88E5]/14 blur-3xl dark:bg-[#29B6F6]/14"
      />

      <div className="relative mx-auto flex min-h-screen max-w-[1480px] gap-0 lg:gap-5 lg:p-4">
        {/* ================================================================
         * SLIM ICON-ONLY DESKTOP RAIL (Deep Navy Blue, matches reference)
         * ================================================================ */}
        <aside
          aria-label={isBn ? 'অ্যাডমিন নেভিগেশন' : 'Admin navigation'}
          className="relative z-30 hidden lg:sticky lg:top-4 lg:flex lg:h-[calc(100vh-32px)] lg:w-[76px] lg:shrink-0 lg:flex-col lg:items-center lg:justify-between lg:overflow-visible lg:rounded-[30px] lg:bg-gradient-to-b lg:from-[#0B2545] lg:via-[#0D3366] lg:to-[#081A33] lg:px-2.5 lg:py-5 lg:text-white lg:shadow-[0_24px_48px_-20px_rgba(11,37,69,0.6)]"
        >
          <div className="flex w-full flex-col items-center gap-7">
            {/* Brand Logo Icon */}
            <Link
              to="/app/admin"
              onClick={() => setActiveTab('overview')}
              aria-label={isBn ? 'সময়মতো অ্যাডমিন' : 'সময়মতো Admin'}
              className="group relative flex h-12 w-12 items-center justify-center rounded-full bg-brand-gradient text-white shadow-[0_10px_22px_-6px_rgba(41,182,246,0.8)] transition-all duration-200 hover:-translate-y-0.5 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7DD3FC]"
            >
              <img src="/logo.png" alt="" className="h-full w-full rounded-full object-cover" />
              <span
                role="tooltip"
                className="pointer-events-none absolute left-[calc(100%+14px)] top-1/2 z-50 -translate-x-1 -translate-y-1/2 whitespace-nowrap rounded-full border border-[#DCE6EF] bg-white px-3 py-1.5 text-[12px] font-bold text-[#102A43] opacity-0 shadow-[0_10px_26px_-8px_rgba(11,37,69,0.35)] transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-white"
              >
                {isBn ? 'সময়মতো অ্যাডমিন' : 'সময়মতো Admin'}
              </span>
            </Link>

            {/* Primary icon-only nav stack */}
            <nav className="flex w-full flex-col items-center gap-2.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    aria-label={item.label}
                    className={`group relative flex h-12 w-12 cursor-pointer items-center justify-center rounded-[18px] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7DD3FC] ${
                      active
                        ? 'bg-brand-gradient -translate-y-0.5 scale-[1.03] text-white shadow-[0_12px_24px_-6px_rgba(41,182,246,0.75)]'
                        : 'text-[#B9D6EC] hover:-translate-y-0.5 hover:scale-105 hover:bg-white/14 hover:text-white'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute -left-[10px] top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-[#29B6F6] shadow-[0_0_10px_#29B6F6]"
                      />
                    )}
                    <Icon
                      className={`h-5 w-5 transition-transform duration-200 group-hover:scale-110 ${
                        active ? 'text-white' : 'text-[#7DD3FC]'
                      }`}
                      aria-hidden="true"
                    />
                    {item.id === 'announcements' && !active && (
                      <span
                        aria-hidden="true"
                        className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#29B6F6] ring-2 ring-[#0D3366]"
                      />
                    )}
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute left-[calc(100%+14px)] top-1/2 z-50 -translate-x-1 -translate-y-1/2 whitespace-nowrap rounded-full border border-[#DCE6EF] bg-white px-3 py-1.5 text-[12px] font-bold text-[#102A43] opacity-0 shadow-[0_10px_26px_-8px_rgba(11,37,69,0.35)] transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-white"
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Logout icon pinned at bottom */}
          <div className="flex w-full flex-col items-center border-t border-white/12 pt-4">
            <button
              type="button"
              onClick={() => void handleAdminLogout()}
              aria-label={isBn ? 'সাইন আউট' : 'Sign Out'}
              className="group relative flex h-12 w-12 cursor-pointer items-center justify-center rounded-[18px] text-[#B9D6EC] transition-all duration-200 hover:-translate-y-0.5 hover:scale-105 hover:bg-white/14 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7DD3FC]"
            >
              <LogOut className="h-5 w-5 text-[#7DD3FC] transition-colors group-hover:text-white" aria-hidden="true" />
              <span
                role="tooltip"
                className="pointer-events-none absolute left-[calc(100%+14px)] top-1/2 z-50 -translate-x-1 -translate-y-1/2 whitespace-nowrap rounded-full border border-[#DCE6EF] bg-white px-3 py-1.5 text-[12px] font-bold text-[#102A43] opacity-0 shadow-[0_10px_26px_-8px_rgba(11,37,69,0.35)] transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-white"
              >
                {isBn ? 'সাইন আউট' : 'Sign Out'}
              </span>
            </button>
          </div>
        </aside>

        {/* ================================================================
         * MAIN CONTENT AREA (Web + Mobile responsive)
         * ================================================================ */}
        <main className="min-w-0 flex-1 px-4 pb-28 pt-4 sm:px-6 lg:px-2 lg:pb-8 lg:pt-2">
          {/* Inner-page Back button ONLY (hidden on Overview root) */}
          {activeTab !== 'overview' && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <BackButton onClick={goBackAdminTab} />
            </div>
          )}

          {/* Mobile Top Header (matches Reference #2) */}
          <header className="mb-5 flex items-center justify-between gap-3 lg:hidden">
            <div className="flex min-w-0 items-center gap-3">
              <div className="bg-brand-gradient flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[15px] font-extrabold text-white ring-2 ring-[#29B6F6]/40">
                {adminPhotoUrl ? (
                  <img
                    src={adminPhotoUrl}
                    alt={adminName}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[16px] leading-tight font-extrabold text-[#102A43] dark:text-white">
                  {adminName}
                </p>
                <p className="text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                  সময়মতো · {isBn ? 'অ্যাডমিন' : 'Admin'}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={toggleLanguage}
                aria-label={isBn ? 'ভাষা পরিবর্তন' : 'Switch language'}
                className="flex h-10 min-w-[40px] cursor-pointer items-center justify-center rounded-full border border-[#DCE6EF] bg-white px-2.5 text-[12px] font-bold text-[#1565C0] shadow-sm dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#7DD3FC]"
              >
                {isBn ? 'EN' : 'বাং'}
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isBn ? 'থিম পরিবর্তন' : 'Toggle theme'}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#DCE6EF] bg-white text-[#1565C0] shadow-sm dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#7DD3FC]"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleAdminLogout()}
                aria-label={isBn ? 'সাইন আউট' : 'Sign out'}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#DCE6EF] bg-white text-[#1565C0] shadow-sm dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#7DD3FC]"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[1fr_304px]">
            {/* LEFT / CENTER COLUMN */}
            <div className="min-w-0 space-y-5">
              {/* Desktop Greeting Header (matches Reference #1) */}
              <div className="hidden items-start justify-between gap-4 lg:flex">
                <div>
                  <h1 className="text-[30px] leading-[36px] font-extrabold tracking-tight text-[#102A43] dark:text-white">
                    {isBn ? `সুপ্রভাত, ${adminName}!` : `Good morning, ${adminName}!`}
                  </h1>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[14px] text-[#5B7186] dark:text-[#9FB3C8]">
                    <span>
                      {isBn
                        ? 'সময়মতো অ্যাডমিন ড্যাশবোর্ড — আজকের সারাংশ ও পাবলিক আপডেট'
                        : 'সময়মতো Admin Dashboard — today’s overview and public updates'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E88E5]/20 bg-[#E3F2FD] px-3 py-0.5 text-[12px] font-semibold text-[#1565C0] dark:border-[#29B6F6]/30 dark:bg-[#29B6F6]/15 dark:text-[#7DD3FC]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#1E88E5] dark:bg-[#29B6F6]" />
                      {isBn ? `আজ: ${todayFormatted}` : `Today: ${todayFormatted}`}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={isBn ? 'থিম পরিবর্তন' : 'Toggle theme'}
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#DCE6EF] bg-white text-[#1565C0] shadow-sm transition-transform hover:scale-105 hover:border-[#1E88E5] xl:hidden dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#7DD3FC]"
                  >
                    {theme === 'dark' ? (
                      <Sun className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Moon className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={toggleLanguage}
                    aria-label={isBn ? 'ভাষা পরিবর্তন' : 'Switch language'}
                    className="flex h-10 cursor-pointer items-center justify-center rounded-full border border-[#DCE6EF] bg-white px-3 text-[12px] font-bold text-[#1565C0] shadow-sm transition-transform hover:scale-105 hover:border-[#1E88E5] xl:hidden dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#7DD3FC]"
                  >
                    {isBn ? 'EN' : 'বাং'}
                  </button>
                  <button
                    type="button"
                    onClick={() => cycleRange(-1)}
                    aria-label={isBn ? 'পূর্বের সময়কাল' : 'Previous period'}
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#DCE6EF] bg-white text-[#102A43] shadow-sm transition-transform hover:scale-105 hover:border-[#1E88E5] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => cycleRange(1)}
                    aria-label={isBn ? 'পরবর্তী সময়কাল' : 'Next period'}
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#DCE6EF] bg-white text-[#102A43] shadow-sm transition-transform hover:scale-105 hover:border-[#1E88E5] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-white"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* ============================================================
               * TAB: OVERVIEW
               * ============================================================ */}
              {activeTab === 'overview' && (
                <div className="space-y-5">
                  {/* MOBILE ANALYTICS LAYOUT (matches Reference #2) */}
                  <div className="space-y-5 lg:hidden">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h1 className="text-[26px] leading-tight font-extrabold text-[#102A43] dark:text-white">
                          {isBn ? 'বিশ্লেষণ' : 'Analytics'}
                        </h1>
                        <p className="mt-0.5 text-[12px] font-medium text-[#5B7186] dark:text-[#9FB3C8]">
                          {isBn ? 'পাবলিক চাকরির উৎস সারাংশ' : 'Public job source overview'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => cycleRange(1)}
                        className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full border border-[#DCE6EF] bg-white px-3.5 text-[12px] font-semibold text-[#1565C0] shadow-sm dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#7DD3FC]"
                      >
                        <span>{rangeLabel(range)}</span>
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {/* Hero count + honest empty analytics card */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                          <p className="text-[36px] leading-none font-extrabold tracking-tight tabular-nums text-[#102A43] dark:text-white">
                            <AdminLocalizedCount value={totalSources} isBn={isBn} />
                          </p>
                          <p className="mt-1.5 text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                            {isBn
                              ? `${formatLocaleNumber(verifiedCount, true)}টি যাচাইকৃত · ${formatLocaleNumber(toVerifyCount, true)}টি বাকি`
                              : `${formatLocaleNumber(verifiedCount, false)} verified · ${formatLocaleNumber(toVerifyCount, false)} pending`}
                          </p>
                        </div>
                        <span className="inline-flex items-center rounded-full bg-[#E3F2FD] px-3 py-1 text-[12px] font-bold tabular-nums text-[#1565C0] dark:bg-[#29B6F6]/15 dark:text-[#7DD3FC]">
                          {toLocaleDigits(verifiedPct, isBn)}%
                        </span>
                      </div>

                      <div className="surface-card rounded-[26px] bg-gradient-to-br from-[#1E88E5] to-[#29B6F6] p-5 text-white">
                        <p className="text-[14px] font-bold">
                          {isBn ? 'ব্যবহারকারী বৃদ্ধি চার্ট' : 'User growth chart'}
                        </p>
                        <p className="mt-1 text-[12px] leading-relaxed text-white/90">
                          {isBn
                            ? 'সমষ্টিগত ব্যবহারকারী সংখ্যা এখনো সংযুক্ত হয়নি। কোনো ব্যক্তিগত তথ্য এখানে দেখানো হয় না।'
                            : 'Aggregate user metrics are not connected yet. Private user data is never displayed here.'}
                        </p>
                      </div>
                    </div>

                    {/* 2×2 Stat Grid */}
                    <div className="grid grid-cols-2 gap-3.5">
                      <TiltCard
                        onClick={() => setActiveTab('reports')}
                        maxTilt={5}
                        className="surface-card cursor-pointer border border-[#DCE6EF] bg-white p-4 active:scale-[0.98] dark:border-[#1B3350] dark:bg-[#0C1B2E]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[24px] leading-none font-extrabold tabular-nums text-[#102A43] dark:text-white">
                            <AdminLocalizedCount value={0} isBn={isBn} />
                          </p>
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E3F2FD] text-[#1565C0] dark:bg-[#29B6F6]/15 dark:text-[#7DD3FC]">
                            <Users className="h-4 w-4" aria-hidden="true" />
                          </span>
                        </div>
                        <p className="mt-2.5 text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                          {isBn ? 'আজ সক্রিয়' : 'Active Today'}
                        </p>
                      </TiltCard>

                      <TiltCard
                        onClick={() => setActiveTab('jobs')}
                        maxTilt={5}
                        className="surface-card cursor-pointer border border-[#DCE6EF] bg-white p-4 active:scale-[0.98] dark:border-[#1B3350] dark:bg-[#0C1B2E]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[24px] leading-none font-extrabold tabular-nums text-[#102A43] dark:text-white">
                            <AdminLocalizedCount value={verifiedCount} isBn={isBn} />
                          </p>
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E3F2FD] text-[#1565C0] dark:bg-[#29B6F6]/15 dark:text-[#7DD3FC]">
                            <Briefcase className="h-4 w-4" aria-hidden="true" />
                          </span>
                        </div>
                        <p className="mt-2.5 text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                          {isBn ? 'যাচাইকৃত লিংক' : 'Verified Links'}
                        </p>
                      </TiltCard>

                      <TiltCard
                        onClick={() => {
                          setJobFilter('to_verify');
                          setActiveTab('jobs');
                        }}
                        maxTilt={5}
                        className="surface-card cursor-pointer border border-[#DCE6EF] bg-white p-4 active:scale-[0.98] dark:border-[#1B3350] dark:bg-[#0C1B2E]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[24px] leading-none font-extrabold tabular-nums text-[#102A43] dark:text-white">
                            <AdminLocalizedCount value={toVerifyCount} isBn={isBn} />
                          </p>
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E3F2FD] text-[#1565C0] dark:bg-[#29B6F6]/15 dark:text-[#7DD3FC]">
                            <Clock className="h-4 w-4" aria-hidden="true" />
                          </span>
                        </div>
                        <p className="mt-2.5 text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                          {isBn ? 'যাচাই বাকি' : 'Pending Check'}
                        </p>
                      </TiltCard>

                      <TiltCard
                        onClick={() => setActiveTab('announcements')}
                        maxTilt={5}
                        className="surface-card cursor-pointer border border-[#DCE6EF] bg-white p-4 active:scale-[0.98] dark:border-[#1B3350] dark:bg-[#0C1B2E]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[24px] leading-none font-extrabold tabular-nums text-[#102A43] dark:text-white">
                            <AdminLocalizedCount
                              value={publishedAnnCount}
                              isBn={isBn}
                            />
                          </p>
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E3F2FD] text-[#1565C0] dark:bg-[#29B6F6]/15 dark:text-[#7DD3FC]">
                            <Link2 className="h-4 w-4" aria-hidden="true" />
                          </span>
                        </div>
                        <p className="mt-2.5 text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                          {isBn ? 'পাবলিক আপডেট' : 'Public Updates'}
                        </p>
                      </TiltCard>
                    </div>

                    {/* Overlapping Category Rings */}
                    <TiltCard
                      maxTilt={4}
                      className="surface-card border border-[#DCE6EF] bg-white p-5 dark:border-[#1B3350] dark:bg-[#0C1B2E]"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <h2 className="text-[16px] font-bold text-[#102A43] dark:text-white">
                          {isBn ? 'শীর্ষ চাকরির বিভাগ' : 'Top Categories'}
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveTab('jobs')}
                          className="text-[12px] font-bold text-[#1565C0] dark:text-[#29B6F6]"
                        >
                          {isBn ? 'সব দেখুন' : 'See all'}
                        </button>
                      </div>
                      <AdminCategoryRings items={categoryShares} isBn={isBn} />
                    </TiltCard>

                    {/* Top Regions honest empty state */}
                    <div className="surface-card border border-[#DCE6EF] bg-white p-5 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
                      <h2 className="text-[16px] font-bold text-[#102A43] dark:text-white">
                        {isBn ? 'বিভাগ অনুযায়ী ব্যবহার' : 'Top Regions'}
                      </h2>
                      <p className="mt-2 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                        {isBn
                          ? 'আঞ্চলিক সমষ্টিগত তথ্য এখনো সংযুক্ত হয়নি।'
                          : 'Regional aggregate statistics are not connected yet.'}
                      </p>
                    </div>
                  </div>

                  {/* DESKTOP 4 KPI STAT CARDS (matches Reference #1) */}
                  <div className="hidden grid-cols-2 gap-4 lg:grid xl:grid-cols-4">
                    {topKpis.map((kpi, idx) => {
                      const Icon = kpi.icon;
                      return (
                        <TiltCard
                          key={kpi.id}
                          maxTilt={5}
                          onClick={() => setActiveTab(kpi.targetTab)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setActiveTab(kpi.targetTab);
                            }
                          }}
                          className={`surface-card cursor-pointer border border-[#DCE6EF] bg-white p-5 hover:border-[#1E88E5]/50 active:scale-[0.98] dark:border-[#1B3350] dark:bg-[#0C1B2E] ${
                            idx % 2 === 1 ? 'wave-card-alt' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E3F2FD] to-[#B3E5FC] text-[#1565C0] dark:from-[#1E88E5]/25 dark:to-[#29B6F6]/20 dark:text-[#7DD3FC]">
                              <Icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                          </div>

                          <p className="mt-4 text-[30px] leading-none font-extrabold tracking-tight tabular-nums text-[#102A43] dark:text-white">
                            {loading && kpi.id === 'job-links-verified' ? (
                              '—'
                            ) : (
                              <AdminLocalizedCount value={kpi.value} isBn={isBn} />
                            )}
                          </p>
                          <p className="mt-1.5 text-[13px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                            {kpi.label}
                          </p>
                          <div className="mt-3">
                            <StripedProgressBar percent={kpi.pct} tone="brand" heightClass="h-2" />
                          </div>
                          <p className="mt-2.5 text-[12px] font-semibold text-[#1565C0] dark:text-[#7DD3FC]">
                            {kpi.delta}
                          </p>
                        </TiltCard>
                      );
                    })}
                  </div>

                  {/* DESKTOP MIDDLE ROW: Stacked Mini Wave Cards + Combined Growth Chart */}
                  <div className="hidden grid-cols-[210px_1fr] gap-4 lg:grid">
                    <div className="flex flex-col gap-4">
                      <TiltCard
                        maxTilt={5}
                        onClick={() => {
                          setJobFilter('to_verify');
                          setActiveTab('jobs');
                        }}
                        className="surface-card flex flex-1 cursor-pointer flex-col justify-between border border-[#DCE6EF] bg-white p-5 hover:border-[#1E88E5]/50 dark:border-[#1B3350] dark:bg-[#0C1B2E]"
                      >
                        <div>
                          <p className="text-[13px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                            {isBn ? 'যাচাই বাকি লিংক' : 'Links Pending Check'}
                          </p>
                          <div className="mt-2 flex items-baseline gap-2">
                            <span className="text-[28px] font-extrabold tabular-nums text-[#102A43] dark:text-white">
                              <AdminLocalizedCount value={toVerifyCount} isBn={isBn} />
                            </span>
                            <span className="rounded-full bg-[#E3F2FD] px-2 py-0.5 text-[11px] font-bold text-[#1565C0] dark:bg-[#29B6F6]/15 dark:text-[#7DD3FC]">
                              {toLocaleDigits(pendingPct, isBn)}%
                            </span>
                          </div>
                        </div>
                        <div className="mt-3">
                          <StripedProgressBar percent={pendingPct} tone="brand" heightClass="h-2" />
                        </div>
                      </TiltCard>

                      <TiltCard
                        maxTilt={5}
                        onClick={() => setActiveTab('announcements')}
                        className="surface-card wave-card-alt flex flex-1 cursor-pointer flex-col justify-between border border-[#DCE6EF] bg-white p-5 hover:border-[#1E88E5]/50 dark:border-[#1B3350] dark:bg-[#0C1B2E]"
                      >
                        <div>
                          <p className="text-[13px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                            {isBn ? 'প্রকাশিত ঘোষণা' : 'Published Updates'}
                          </p>
                          <div className="mt-2 flex items-baseline gap-2">
                            <span className="text-[28px] font-extrabold tabular-nums text-[#102A43] dark:text-white">
                              <AdminLocalizedCount
                                value={publishedAnnCount}
                                isBn={isBn}
                              />
                            </span>
                            <span className="rounded-full bg-[#E3F2FD] px-2 py-0.5 text-[11px] font-bold text-[#1565C0] dark:bg-[#29B6F6]/15 dark:text-[#7DD3FC]">
                              +{toLocaleDigits(publishedAnnCount, isBn)}
                            </span>
                          </div>
                        </div>
                        <div className="mt-3">
                          <StripedProgressBar percent={verifiedPct} tone="brand" heightClass="h-2" />
                        </div>
                      </TiltCard>
                    </div>

                    {/* User Growth Card — Honest empty state until aggregate analytics exist */}
                    <TiltCard
                      maxTilt={2}
                      glare={false}
                      className="surface-card flex flex-col justify-between border border-[#DCE6EF] bg-white p-6 dark:border-[#1B3350] dark:bg-[#0C1B2E]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex flex-wrap items-center gap-6">
                          <div>
                            <p className="text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                              {isBn ? 'ব্যবহারকারী বৃদ্ধি' : 'User Growth'}
                            </p>
                            <p className="mt-1 text-[26px] leading-none font-extrabold tabular-nums text-[#102A43] dark:text-white">
                              <AdminLocalizedCount value={0} isBn={isBn} />
                            </p>
                          </div>

                          <div>
                            <p className="text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                              {isBn ? 'সময়কাল' : 'Period'}
                            </p>
                            <select
                              aria-label={isBn ? 'সময়কাল নির্বাচন করুন' : 'Select period'}
                              value={range}
                              onChange={(e) => setRange(e.target.value as AdminRange)}
                              className="mt-1 cursor-pointer rounded-full border border-[#DCE6EF] bg-[#F4F7FA] px-3 py-1 text-[12px] font-semibold text-[#102A43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-white"
                            >
                              <option value="week">{isBn ? '১ সপ্তাহ' : '1 Week'}</option>
                              <option value="month">{isBn ? '১ মাস' : '1 Month'}</option>
                              <option value="year">{isBn ? '১ বছর' : '1 Year'}</option>
                            </select>
                          </div>

                          <div>
                            <p className="text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                              {isBn ? 'আসন্ন যাচাই' : 'Upcoming Checks'}
                            </p>
                            <p className="mt-1 text-[22px] leading-none font-extrabold tabular-nums text-[#102A43] dark:text-white">
                              <AdminLocalizedCount value={toVerifyCount} isBn={isBn} />
                            </p>
                          </div>
                        </div>

                        <Button
                          variant="lime"
                          size="sm"
                          onClick={() => setActiveTab('reports')}
                        >
                          <span>{isBn ? 'সব দেখুন' : 'View All'}</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>

                      <div className="mt-5 flex flex-1 flex-col items-center justify-center rounded-[22px] border border-dashed border-[#C5D6E6] bg-[#F4F7FA] px-6 py-10 text-center dark:border-[#1B3350] dark:bg-[#050D1A]">
                        <BarChart3 className="h-8 w-8 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
                        <p className="mt-3 text-[15px] font-bold text-[#102A43] dark:text-white">
                          {isBn ? 'এখনো কোনো সমষ্টিগত তথ্য নেই' : 'No aggregate user metrics yet'}
                        </p>
                        <p className="mt-1 max-w-md text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                          {isBn
                            ? 'ব্যক্তিগত ব্যবহারকারীর তথ্য গোপন রাখা হয়। সার্ভার-সাইড সমষ্টিগত কাউন্টার যুক্ত হলে এখানে বৃদ্ধির চার্ট দেখা যাবে।'
                            : 'Private user records are never exposed. Growth charts will appear here once server-side aggregate counters are enabled.'}
                        </p>
                      </div>
                    </TiltCard>
                  </div>

                  {/* PUBLIC CONTENT LIST ROWS (Job links + Announcements — zero private user data) */}
                  <div className="surface-card border border-[#DCE6EF] bg-white p-5 sm:p-6 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <h2 className="text-[17px] font-bold text-[#102A43] dark:text-white">
                        {isBn ? 'সাম্প্রতিক পাবলিক চাকরির উৎস' : 'Recent Public Job Links'}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('jobs')}
                        className="inline-flex cursor-pointer items-center gap-1 text-[13px] font-bold text-[#1565C0] hover:underline dark:text-[#29B6F6]"
                      >
                        <span>{isBn ? 'সব দেখুন' : 'See All'}</span>
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <ul className="divide-y divide-[#DCE6EF] dark:divide-[#1B3350]">
                      {recentPublicSources.map((src) => {
                        const isVerified = src.verificationStatus === 'verified';
                        return (
                          <li
                            key={src.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E3F2FD] text-[#1565C0] dark:bg-[#29B6F6]/15 dark:text-[#7DD3FC]">
                                <Briefcase className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-[14px] font-bold text-[#102A43] dark:text-white">
                                  {isBn ? src.nameBn || src.nameEn : src.nameEn}
                                </p>
                                <p className="truncate text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
                                  {src.officialUrl.replace(/^https?:\/\//, '')}
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2.5">
                              <span
                                className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                                  isVerified
                                    ? 'bg-[#E3F2FD] text-[#1565C0] dark:bg-[#29B6F6]/20 dark:text-[#7DD3FC]'
                                    : 'border border-[#DCE6EF] bg-[#F4F7FA] text-[#5B7186] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#9FB3C8]'
                                }`}
                              >
                                {isVerified
                                  ? isBn
                                    ? 'যাচাইকৃত'
                                    : 'Verified'
                                  : isBn
                                    ? 'যাচাই বাকি'
                                    : 'Pending'}
                              </span>
                              <a
                                href={src.officialUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={isBn ? 'অফিশিয়াল পোর্টাল খুলুন' : 'Open official portal'}
                                className="flex h-9 w-9 items-center justify-center rounded-full text-[#5B7186] transition-colors hover:bg-[#E3F2FD] hover:text-[#1565C0] dark:text-[#9FB3C8] dark:hover:bg-[#29B6F6]/15 dark:hover:text-[#7DD3FC]"
                              >
                                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                              </a>
                              <SourceActionButtons src={src} isBn={isBn} busy={sourceBusyId === src.id} onEdit={openEditSource} onToggleVerification={(x) => void handleToggleSourceVerification(x)} onDelete={setDeleteSourceTarget} />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              )}

              {/* ============================================================
               * TAB: JOB LINKS
               * ============================================================ */}
              {activeTab === 'jobs' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 className="text-[26px] font-extrabold text-[#102A43] dark:text-white">
                        {isBn ? 'পাবলিক চাকরির লিংক' : 'Public Job Links'}
                      </h1>
                      <p className="mt-0.5 text-[14px] text-[#5B7186] dark:text-[#9FB3C8]">
                        {isBn
                          ? `মোট ${formatLocaleNumber(totalSources, true)}টি উৎস · যাচাইকৃত ${formatLocaleNumber(verifiedCount, true)}টি · যাচাই বাকি ${formatLocaleNumber(toVerifyCount, true)}টি`
                          : `${formatLocaleNumber(totalSources, false)} sources · ${formatLocaleNumber(verifiedCount, false)} verified · ${formatLocaleNumber(toVerifyCount, false)} pending check`}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link to="/app/sources">
                        <Button variant="lime" size="sm">
                          <span>{isBn ? 'পূর্ণ তালিকা' : 'Manage Sources'}</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </Link>
                    </div>
                  </div>

                  {/* Filter + Search */}
                  <div className="surface-card flex flex-col gap-3 border border-[#DCE6EF] bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#1B3350] dark:bg-[#0C1B2E]">
                    <div className="relative flex-1">
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B7186]"
                        aria-hidden="true"
                      />
                      <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={isBn ? 'চাকরির পোর্টাল খুঁজুন...' : 'Search job portals...'}
                        aria-label={isBn ? 'চাকরির পোর্টাল খুঁজুন' : 'Search job portals'}
                        className="pl-10"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: isBn ? 'সব' : 'All' },
                          { id: 'verified', label: isBn ? 'যাচাইকৃত' : 'Verified' },
                          { id: 'to_verify', label: isBn ? 'বাকি' : 'Pending' },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setJobFilter(f.id)}
                          className={`min-h-[38px] cursor-pointer rounded-full px-3.5 text-[12px] font-bold transition-all ${
                            jobFilter === f.id
                              ? 'bg-brand-gradient text-white shadow-[0_4px_12px_-4px_rgba(30,136,229,0.55)]'
                              : 'border border-[#DCE6EF] bg-[#F4F7FA] text-[#5B7186] hover:text-[#102A43] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#9FB3C8] dark:hover:text-white'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sources list */}
                  <div className="surface-card border border-[#DCE6EF] bg-white p-5 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
                    {filteredSources.length === 0 ? (
                      <p className="py-8 text-center text-[14px] text-[#5B7186] dark:text-[#9FB3C8]">
                        {isBn ? 'কোনো লিংক পাওয়া যায়নি।' : 'No job links match your search.'}
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#DCE6EF] dark:divide-[#1B3350]">
                        {filteredSources.slice(0, 24).map((src) => {
                          const isVerified = src.verificationStatus === 'verified';
                          return (
                            <li
                              key={src.id}
                              className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[14px] font-bold text-[#102A43] dark:text-white">
                                  {isBn ? src.nameBn || src.nameEn : src.nameEn}
                                </p>
                                <p className="truncate text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
                                  {src.officialUrl}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                                    isVerified
                                      ? 'bg-[#E3F2FD] text-[#1565C0] dark:bg-[#29B6F6]/20 dark:text-[#7DD3FC]'
                                      : 'border border-[#DCE6EF] bg-[#F4F7FA] text-[#5B7186] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#9FB3C8]'
                                  }`}
                                >
                                  {isVerified
                                    ? isBn
                                      ? 'যাচাইকৃত'
                                      : 'Verified'
                                    : isBn
                                      ? 'যাচাই বাকি'
                                      : 'Pending'}
                                </span>
                                <a
                                  href={src.officialUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex h-9 items-center gap-1 rounded-full border border-[#DCE6EF] px-3 text-[12px] font-semibold text-[#1565C0] transition-colors hover:bg-[#E3F2FD] dark:border-[#1B3350] dark:text-[#7DD3FC] dark:hover:bg-[#29B6F6]/15"
                                >
                                  <span>{isBn ? 'খুলুন' : 'Open'}</span>
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                </a>
                                <SourceActionButtons src={src} isBn={isBn} busy={sourceBusyId === src.id} onEdit={openEditSource} onToggleVerification={(x) => void handleToggleSourceVerification(x)} onDelete={setDeleteSourceTarget} />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* ============================================================
               * TAB: ANNOUNCEMENTS
               * ============================================================ */}
              {activeTab === 'announcements' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-[26px] font-extrabold text-[#102A43] dark:text-white">
                      {isBn ? 'পাবলিক ঘোষণা' : 'Public Announcements'}
                    </h1>
                  </div>

                  {/* Create form */}
                  <form
                    onSubmit={(e) => void handleAddAnnouncement(e)}
                    className="surface-card space-y-3 border border-[#DCE6EF] bg-white p-5 dark:border-[#1B3350] dark:bg-[#0C1B2E]"
                  >
                    <h2 className="text-[16px] font-bold text-[#102A43] dark:text-white">
                      {isBn ? 'নতুন ঘোষণা লিখুন' : 'Post a new announcement'}
                    </h2>
                    <Input
                      value={newAnnTitle}
                      onChange={(e) => setNewAnnTitle(e.target.value)}
                      placeholder={isBn ? 'ঘোষণার শিরোনাম' : 'Announcement title'}
                      aria-label={isBn ? 'ঘোষণার শিরোনাম' : 'Announcement title'}
                      required
                    />
                    <Textarea
                      rows={2}
                      value={newAnnBody}
                      onChange={(e) => setNewAnnBody(e.target.value)}
                      placeholder={isBn ? 'সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)' : 'Short details (optional)'}
                      aria-label={isBn ? 'সংক্ষিপ্ত বিবরণ' : 'Short details'}
                    />
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <p className="text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
                        {isBn
                          ? 'ঘোষণাগুলো সরাসরি ফায়ারস্টোরে সংরক্ষিত হয়।'
                          : 'Announcements are saved directly to Firestore.'}
                      </p>
                      <Button type="submit" variant="lime" size="sm" disabled={annSaving}>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {annSaving
                            ? isBn
                              ? 'প্রকাশ হচ্ছে...'
                              : 'Publishing...'
                            : isBn
                              ? 'প্রকাশ করুন'
                              : 'Publish'}
                        </span>
                      </Button>
                    </div>
                  </form>

                  {/* Announcements list */}
                  <div className="space-y-3">
                    {annLoading ? (
                      <div className="surface-card border border-[#DCE6EF] bg-white p-6 text-center text-[14px] text-[#5B7186] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#9FB3C8]">
                        {isBn ? 'ঘোষণা লোড হচ্ছে...' : 'Loading announcements...'}
                      </div>
                    ) : announcements.length === 0 ? (
                      <div className="surface-card border border-[#DCE6EF] bg-white p-8 text-center dark:border-[#1B3350] dark:bg-[#0C1B2E]">
                        <Megaphone className="mx-auto h-7 w-7 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
                        <p className="mt-2.5 text-[15px] font-bold text-[#102A43] dark:text-white">
                          {isBn ? 'এখনো কোনো ঘোষণা নেই' : 'No announcements yet'}
                        </p>
                        <p className="mt-1 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                          {isBn
                            ? 'উপরের ফর্ম ব্যবহার করে প্রথম পাবলিক ঘোষণা প্রকাশ করুন।'
                            : 'Use the form above to publish your first public announcement.'}
                        </p>
                      </div>
                    ) : (
                      announcements.map((ann) => (
                        <TiltCard
                          key={ann.id}
                          maxTilt={2}
                          className="surface-card border border-[#DCE6EF] bg-white p-5 dark:border-[#1B3350] dark:bg-[#0C1B2E]"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <h3 className="text-[16px] font-bold text-[#102A43] dark:text-white">
                                {isBn ? ann.titleBn : ann.titleEn}
                              </h3>
                              <p className="mt-1 text-[13px] leading-relaxed text-[#5B7186] dark:text-[#9FB3C8]">
                                {isBn ? ann.bodyBn : ann.bodyEn}
                              </p>
                              <p className="mt-2 text-[12px] font-semibold text-[#1565C0] dark:text-[#7DD3FC]">
                                {formatAnnDate(ann)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleToggleAnnouncement(ann.id)}
                                className={`min-h-[34px] cursor-pointer rounded-full px-3 text-[12px] font-bold transition-colors ${
                                  ann.status === 'published'
                                    ? 'bg-brand-gradient text-white'
                                    : 'border border-[#DCE6EF] bg-[#F4F7FA] text-[#5B7186] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#9FB3C8]'
                                }`}
                              >
                                {ann.status === 'published'
                                  ? isBn
                                    ? 'প্রকাশিত'
                                    : 'Published'
                                  : isBn
                                    ? 'খসড়া'
                                    : 'Draft'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteAnnouncement(ann.id)}
                                aria-label={isBn ? 'ঘোষণা মুছুন' : 'Delete announcement'}
                                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#5B7186] hover:bg-[#E3F2FD] hover:text-[#1565C0] dark:text-[#9FB3C8] dark:hover:bg-[#29B6F6]/15 dark:hover:text-[#7DD3FC]"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </TiltCard>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* ============================================================
               * TAB: REPORTS (Aggregate Analytics only)
               * ============================================================ */}
              {activeTab === 'reports' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-[26px] font-extrabold text-[#102A43] dark:text-white">
                      {isBn ? 'সমষ্টিগত রিপোর্ট' : 'Aggregate Reports'}
                    </h1>
                    <div className="flex items-center gap-1.5 rounded-full border border-[#DCE6EF] bg-white p-1 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
                      {rangeOrder.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setRange(r)}
                          className={`min-h-[34px] cursor-pointer rounded-full px-3.5 text-[12px] font-bold transition-all ${
                            range === r
                              ? 'bg-brand-gradient text-white'
                              : 'text-[#5B7186] hover:text-[#102A43] dark:text-[#9FB3C8] dark:hover:text-white'
                          }`}
                        >
                          {rangeLabel(r)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="surface-card border border-[#DCE6EF] bg-white p-6 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
                    <div className="mb-4 flex items-center justify-between">
                      <div>
                        <h2 className="text-[18px] font-bold text-[#102A43] dark:text-white">
                          {isBn ? 'ব্যবহারকারী বৃদ্ধি ও সক্রিয়তা' : 'User Growth & Activity'}
                        </h2>
                        <p className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                          {isBn
                            ? 'শুধু সমষ্টিগত সংখ্যা — কোনো ব্যক্তিগত তথ্য নয়'
                            : 'Aggregate counts only — zero personal user data'}
                        </p>
                      </div>
                      <span className="text-[24px] font-extrabold tabular-nums text-[#1565C0] dark:text-[#29B6F6]">
                        <AdminLocalizedCount value={0} isBn={isBn} />
                      </span>
                    </div>
                    <div className="rounded-[22px] border border-dashed border-[#C5D6E6] bg-[#F4F7FA] px-6 py-10 text-center dark:border-[#1B3350] dark:bg-[#050D1A]">
                      <BarChart3 className="mx-auto h-8 w-8 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
                      <p className="mt-3 text-[14px] font-semibold text-[#102A43] dark:text-white">
                        {isBn
                          ? 'এখনো কোনো সমষ্টিগত রিপোর্ট তথ্য জমা হয়নি।'
                          : 'No aggregate user analytics recorded yet.'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div className="surface-card border border-[#DCE6EF] bg-white p-6 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
                      <div className="mb-3 flex items-center justify-between">
                        <h2 className="text-[17px] font-bold text-[#102A43] dark:text-white">
                          {isBn ? 'চাকরির বিভাগের অনুপাত' : 'Job Source Categories'}
                        </h2>
                      </div>
                      <AdminCategoryRings items={categoryShares} isBn={isBn} />
                    </div>

                    <div className="surface-card border border-[#DCE6EF] bg-white p-6 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
                      <h2 className="mb-3 text-[17px] font-bold text-[#102A43] dark:text-white">
                        {isBn ? 'বিভাগ অনুযায়ী সারাংশ' : 'Regional Breakdown'}
                      </h2>
                      <p className="text-[13px] leading-relaxed text-[#5B7186] dark:text-[#9FB3C8]">
                        {isBn
                          ? 'আঞ্চলিক সমষ্টিগত তথ্য এখনো সংযুক্ত হয়নি। ব্যক্তিগত অবস্থান বা প্রোফাইল তথ্য এখানে সংগ্রহ বা প্রদর্শন করা হয় না।'
                          : 'Regional aggregate statistics are not connected yet. Private location or profile data is never collected or displayed here.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================
               * TAB: SETTINGS
               * ============================================================ */}
              {activeTab === 'settings' && (
                <div className="space-y-5">
                  <h1 className="text-[26px] font-extrabold text-[#102A43] dark:text-white">
                    {isBn ? 'অ্যাডমিন সেটিংস' : 'Admin Settings'}
                  </h1>

                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div className="surface-card space-y-5 border border-[#DCE6EF] bg-white p-6 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
                      <h2 className="text-[18px] font-bold text-[#102A43] dark:text-white">
                        {isBn ? 'প্রদর্শন ও ভাষা' : 'Appearance & Language'}
                      </h2>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-[14px] font-semibold">
                          {isBn ? 'থিম মোড' : 'Theme mode'}
                        </span>
                        <Button variant="secondary" size="sm" onClick={toggleTheme}>
                          {theme === 'dark' ? (
                            <Sun className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Moon className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>
                            {theme === 'dark'
                              ? isBn
                                ? 'আলো মোড'
                                : 'Light mode'
                              : isBn
                                ? 'অন্ধকার মোড'
                                : 'Dark mode'}
                          </span>
                        </Button>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-[14px] font-semibold">
                          {isBn ? 'ভাষা' : 'Language'}
                        </span>
                        <Button variant="secondary" size="sm" onClick={toggleLanguage}>
                          <Globe className="h-4 w-4" aria-hidden="true" />
                          <span>{isBn ? 'ইংরেজি' : 'বাংলা'}</span>
                        </Button>
                      </div>
                    </div>

                    <div className="surface-card space-y-4 border border-[#DCE6EF] bg-white p-6 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
                      <div className="flex items-center gap-3">
                        <span className="bg-brand-gradient flex h-10 w-10 items-center justify-center rounded-full text-white">
                          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <h2 className="text-[18px] font-bold text-[#102A43] dark:text-white">
                          {isBn ? 'গোপনীয়তা সুরক্ষা' : 'Privacy Guarantee'}
                        </h2>
                      </div>
                      <p className="text-[14px] leading-relaxed text-[#5B7186] dark:text-[#9FB3C8]">
                        {isBn
                          ? 'এই অ্যাডমিন প্যানেলে কারও ব্যক্তিগত টাস্ক, নোট, খরচ, ইমেইল বা ডকুমেন্ট দেখানো হয় না। শুধু পাবলিক চাকরির উৎস ও সমষ্টিগত সংখ্যা রাখা হয়।'
                          : 'Private user tasks, notes, expenses, emails, and documents are never shown here. Only public job sources and aggregate counts are available.'}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Link to="/app">
                          <Button variant="lime" size="sm">
                            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                            <span>{isBn ? 'ড্যাশবোর্ডে ফিরুন' : 'Back to Dashboard'}</span>
                          </Button>
                        </Link>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleAdminLogout()}
                        >
                          <LogOut className="h-4 w-4" aria-hidden="true" />
                          <span>{isBn ? 'সাইন আউট' : 'Sign Out'}</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Privacy guarantee footer note */}
              <div className="surface-card flex items-start gap-3 border border-[#DCE6EF] bg-white px-5 py-4 text-[13px] text-[#5B7186] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#9FB3C8]">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#1565C0] dark:text-[#29B6F6]"
                  aria-hidden="true"
                />
                <p>
                  {isBn
                    ? 'ব্যক্তিগত টাস্ক, নোট, খরচ ও ডকুমেন্ট কখনোই অ্যাডমিন প্যানেলে দৃশ্যমান হয় না। এখানে শুধু পাবলিক চাকরির উৎস, ঘোষণা ও সমষ্টিগত সংখ্যা রাখা হয়।'
                    : 'Personal tasks, notes, expenses, and documents are never visible in the admin panel. Only public job sources, announcements, and aggregate counts appear here.'}
                </p>
              </div>
            </div>

            {/* ================================================================
             * RIGHT PANEL (Desktop Profile + Dark Blue Weekly Activity Card)
             * ================================================================ */}
            <aside className="hidden space-y-5 xl:flex xl:flex-col">
              {/* Top utility strip */}
              <div className="flex items-center justify-between gap-2 rounded-[26px] border border-[#DCE6EF] bg-white p-2.5 shadow-sm dark:border-[#1B3350] dark:bg-[#0C1B2E]">
                <button
                  type="button"
                  onClick={() => setActiveTab('jobs')}
                  aria-label={isBn ? 'চাকরির লিংক খুঁজুন' : 'Search job links'}
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#1565C0] transition-colors hover:bg-[#E3F2FD] dark:text-[#7DD3FC] dark:hover:bg-[#29B6F6]/15"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('announcements')}
                  aria-label={isBn ? 'ঘোষণা খুলুন' : 'Open announcements'}
                  className="relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#1565C0] transition-colors hover:bg-[#E3F2FD] dark:text-[#7DD3FC] dark:hover:bg-[#29B6F6]/15"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#29B6F6]" />
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isBn ? 'থিম পরিবর্তন' : 'Toggle theme'}
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#1565C0] transition-colors hover:bg-[#E3F2FD] dark:text-[#7DD3FC] dark:hover:bg-[#29B6F6]/15"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Moon className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={toggleLanguage}
                  aria-label={isBn ? 'ভাষা পরিবর্তন' : 'Switch language'}
                  className="flex h-10 cursor-pointer items-center justify-center rounded-full bg-[#E3F2FD] px-3 text-[12px] font-bold text-[#1565C0] transition-colors hover:bg-[#B3E5FC] dark:bg-[#29B6F6]/18 dark:text-[#7DD3FC]"
                >
                  {isBn ? 'EN' : 'বাং'}
                </button>
              </div>

              {/* Admin Profile Card */}
              <TiltCard
                maxTilt={4}
                className="surface-card border border-[#DCE6EF] bg-white p-6 text-center dark:border-[#1B3350] dark:bg-[#0C1B2E]"
              >
                <div className="relative mx-auto h-20 w-20">
                  <div className="bg-brand-gradient flex h-full w-full items-center justify-center rounded-full text-[26px] font-extrabold text-white shadow-[0_12px_24px_-8px_rgba(30,136,229,0.6)]">
                    {adminPhotoUrl ? (
                      <img
                        src={adminPhotoUrl}
                        alt={adminName}
                        className="h-full w-full rounded-full object-cover"
                      />
                    ) : (
                      initials
                    )}
                  </div>
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 right-1 h-4 w-4 rounded-full border-2 border-white bg-[#29B6F6] dark:border-[#0C1B2E]"
                  />
                </div>
                <h2 className="mt-3.5 text-[18px] font-extrabold text-[#102A43] dark:text-white">
                  {adminName}
                </h2>
                <p className="text-[12px] font-semibold text-[#1565C0] dark:text-[#7DD3FC]">
                  {isBn ? 'সময়মতো অ্যাডমিন' : 'সময়মতো Admin'}
                </p>

                <div className="mt-5 grid grid-cols-3 gap-2 border-t border-[#DCE6EF] pt-4 dark:border-[#1B3350]">
                  <div>
                    <p className="text-[17px] font-extrabold tabular-nums text-[#102A43] dark:text-white">
                      <AdminLocalizedCount value={totalSources} isBn={isBn} />
                    </p>
                    <p className="text-[11px] font-medium text-[#5B7186] dark:text-[#9FB3C8]">
                      {isBn ? 'উৎস' : 'Sources'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[17px] font-extrabold tabular-nums text-[#102A43] dark:text-white">
                      <AdminLocalizedCount value={verifiedCount} isBn={isBn} />
                    </p>
                    <p className="text-[11px] font-medium text-[#5B7186] dark:text-[#9FB3C8]">
                      {isBn ? 'যাচাইকৃত' : 'Verified'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[17px] font-extrabold tabular-nums text-[#102A43] dark:text-white">
                      <AdminLocalizedCount value={publishedAnnCount} isBn={isBn} />
                    </p>
                    <p className="text-[11px] font-medium text-[#5B7186] dark:text-[#9FB3C8]">
                      {isBn ? 'ঘোষণা' : 'Alerts'}
                    </p>
                  </div>
                </div>
              </TiltCard>

              {/* Rich Deep Blue Weekly Activity Panel (matches Reference #1 bottom-right) */}
              <TiltCard
                maxTilt={4}
                className="relative flex-1 overflow-hidden rounded-[32px] bg-gradient-to-b from-[#0D3B73] via-[#0B2852] to-[#081A33] p-6 text-white shadow-[0_24px_48px_-20px_rgba(11,40,82,0.75)]"
              >
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h2 className="text-[17px] font-extrabold text-white">
                    {isBn ? 'উৎস যাচাই অবস্থা' : 'Source Verification'}
                  </h2>
                </div>

                <AdminWeeklyArcGauge
                  verifiedPct={verifiedPct}
                  pendingPct={pendingPct}
                  isBn={isBn}
                />

                <div className="mt-5 grid grid-cols-2 gap-3 text-[12px]">
                  <div>
                    <p className="text-[#C7DEEE]">
                      {isBn ? 'যাচাইকৃত লিংক' : 'Verified Links'}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[14px] font-bold tabular-nums">
                      <span className="h-2 w-2 rounded-full bg-[#29B6F6]" />
                      {toLocaleDigits(verifiedPct, isBn)}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[#C7DEEE]">{isBn ? 'যাচাই বাকি' : 'Pending'}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[14px] font-bold tabular-nums">
                      <span className="h-2 w-2 rounded-full bg-[#7DD3FC]" />
                      {toLocaleDigits(pendingPct, isBn)}%
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/12 pt-4">
                  <div>
                    <p className="text-[11px] font-medium text-[#C7DEEE]">
                      {isBn ? 'মোট উৎস' : 'Total Sources'}
                    </p>
                    <p className="mt-0.5 text-[16px] font-extrabold tabular-nums">
                      <AdminLocalizedCount value={totalSources} isBn={isBn} />
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#C7DEEE]">
                      {isBn ? 'প্রকাশিত ঘোষণা' : 'Announcements'}
                    </p>
                    <p className="mt-0.5 text-[16px] font-extrabold tabular-nums">
                      <AdminLocalizedCount value={publishedAnnCount} isBn={isBn} />
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('jobs')}
                  className="bg-brand-gradient mt-5 flex min-h-[46px] w-full cursor-pointer items-center justify-between rounded-2xl px-4 text-left text-[13px] font-bold text-white shadow-[0_10px_24px_-8px_rgba(41,182,246,0.6)] transition-transform hover:brightness-105 active:scale-[0.98]"
                >
                  <span>{isBn ? 'চাকরির লিংক দেখুন' : 'Review Job Links'}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </TiltCard>
            </aside>
          </div>
        </main>
      </div>

      <SourceModals
        isBn={isBn}
        deleteTarget={deleteSourceTarget}
        deleteBusy={Boolean(deleteSourceTarget && sourceBusyId === deleteSourceTarget.id)}
        onCloseDelete={() => setDeleteSourceTarget(null)}
        onConfirmDelete={() => void handleDeleteSource()}
        editSource={editSource}
        editForm={editForm}
        setEditForm={setEditForm}
        editSaving={editSaving}
        onCloseEdit={() => setEditSource(null)}
        onSaveEdit={(e) => void handleSaveEditSource(e)}
      />

      {/* ================================================================
       * FLOATING MOBILE BOTTOM NAVIGATION (matches Reference #2)
       * ================================================================ */}
      <nav
        aria-label={isBn ? 'মোবাইল অ্যাডমিন মেনু' : 'Mobile admin navigation'}
        className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-32px)] max-w-[400px] -translate-x-1/2 items-center justify-between gap-1 rounded-[26px] border border-[#DCE6EF] bg-white/95 p-2 shadow-[0_16px_38px_-12px_rgba(16,42,67,0.28)] backdrop-blur-md lg:hidden dark:border-[#1B3350] dark:bg-[#0C1B2E]/95 dark:shadow-[0_16px_42px_-12px_rgba(0,0,0,0.75)]"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              className={`relative flex min-h-[46px] flex-1 cursor-pointer flex-col items-center justify-center rounded-[18px] transition-all duration-200 ${
                active
                  ? 'bg-brand-gradient -translate-y-0.5 text-white shadow-[0_8px_18px_-6px_rgba(30,136,229,0.65)]'
                  : 'text-[#5B7186] hover:text-[#1565C0] dark:text-[#9FB3C8] dark:hover:text-[#7DD3FC]'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              {item.id === 'announcements' && !active && (
                <span
                  aria-hidden="true"
                  className="absolute right-3 top-2 h-2 w-2 rounded-full bg-[#29B6F6]"
                />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
