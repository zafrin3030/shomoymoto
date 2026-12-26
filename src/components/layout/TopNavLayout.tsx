import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import {
  AlarmClock,
  Bell,
  Briefcase,
  CalendarDays,
  CheckSquare,
  FileText,
  FolderOpen,
  Globe,
  LayoutGrid,
  LogOut,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth, usePreferences, useToast } from '../../app/providers';
import { auth } from '../../lib/firebase';
import { listApprovedCirculars, listEvents, listTasks } from '../../lib/firestoreApi';
import { readLocalMedia, subscribeLocalMediaChanges } from '../../lib/localMedia';
import { getPrivatePhotoUrl } from '../../lib/photoUpload';
import type { CalendarEventRecord, JobCircularRecord, TaskRecord } from '../../types/models';
import { BrandMark, Button, Input, Modal } from '../ui/Primitives';
import { BackButton } from '../ui/BackButton';
import { DesktopWaveNav, MobileWaveNav, type WaveNavItem } from './WaveNav';
import { FloatingAiButton } from '../ai/AiAssistant';
import { PwaInstallButton } from '../pwa/PwaInstallExperience';

export function LandingHeader() {
  const { t, language, toggleLanguage, theme, toggleTheme } = usePreferences();
  const { user, emailVerified } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-[#DCE6EF] bg-[#FFFFFF]/95 backdrop-blur-md dark:border-[#1B3350] dark:bg-[#050D1A]/95">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-6 lg:px-10">
        <Link to="/" className="shrink-0 text-[#102A43] dark:text-[#FFFFFF]">
          <BrandMark label={t.brand} />
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 text-[13px] font-semibold text-[#5B7186] dark:text-[#9FB3C8] md:flex"
        >
          <a
            href="/#features"
            className="whitespace-nowrap hover:text-[#102A43] dark:hover:text-[#FFFFFF]"
          >
            {t.nav.features}
          </a>
          <Link
            to="/sources"
            className="whitespace-nowrap hover:text-[#102A43] dark:hover:text-[#FFFFFF]"
          >
            {language === 'bn' ? 'চাকরি' : 'Jobs'}
          </Link>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <PwaInstallButton compact alwaysShowGuide />
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label="Switch language"
            className="sm-nav-item hidden h-10 items-center justify-center rounded-full border border-[#DCE6EF] px-4 text-[13px] font-semibold text-[#102A43] hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:text-[#FFFFFF] dark:hover:bg-white/10 sm:inline-flex"
          >
            <span key={language} className="sm-icon-flip inline-block">
              {language === 'en' ? 'বাং' : 'EN'}
            </span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="sm-nav-item flex h-10 w-10 items-center justify-center rounded-full border border-[#DCE6EF] text-[#102A43] hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:text-[#FFFFFF] dark:hover:bg-white/10"
          >
            <span key={theme} className="sm-icon-flip inline-flex">
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
          </button>
          {user && emailVerified ? (
            <Link to="/app">
              <Button variant="lime" size="sm">
                {t.nav.openApp}
              </Button>
            </Link>
          ) : (
            <Link to="/login">
              <Button variant="secondary" size="sm">
                {t.nav.signIn}
              </Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const { t, theme, toggleTheme, language, toggleLanguage } = usePreferences();
  return (
    <footer className="border-t border-[#DCE6EF] bg-[#FFFFFF] dark:border-[#1B3350] dark:bg-[#050D1A]">
      <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-4 px-6 py-8 text-[13px] text-[#5B7186] dark:text-[#9FB3C8] sm:flex-row sm:items-center lg:px-10">
        <p>{t.landing.footerNote}</p>
        <div className="flex flex-wrap items-center gap-4">
          <Link to="/sources" className="hover:text-[#102A43] dark:hover:text-[#FFFFFF]">
            {language === 'bn' ? 'চাকরির উৎস' : 'Job sources'}
          </Link>
          <Link to="/circulars" className="hover:text-[#102A43] dark:hover:text-[#FFFFFF]">
            {t.nav.circulars}
          </Link>
          <button
            type="button"
            onClick={toggleLanguage}
            className="inline-flex items-center gap-2 font-semibold text-[#102A43] dark:text-[#FFFFFF]"
          >
            <Globe className="h-4 w-4" aria-hidden="true" />
            {language === 'en' ? 'বাং' : 'EN'}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 font-semibold text-[#102A43] dark:text-[#FFFFFF]"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-4 w-4" aria-hidden="true" /> Light
              </>
            ) : (
              <>
                <Moon className="h-4 w-4" aria-hidden="true" /> Dark
              </>
            )}
          </button>
        </div>
      </div>
    </footer>
  );
}

export function DashboardShell() {
  const { t, theme, toggleTheme, language, toggleLanguage } = usePreferences();
  const { user, account, isAdmin } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [moreOpen, setMoreOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<{
    tasks: TaskRecord[];
    events: CalendarEventRecord[];
    circulars: JobCircularRecord[];
  }>({ tasks: [], events: [], circulars: [] });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    let active = true;
    const run = async () => {
      setSearchLoading(true);
      try {
        const [taskPage, eventList, circularList] = await Promise.all([
          listTasks({ includeDeleted: false, pageSize: 50 }),
          listEvents(false),
          listApprovedCirculars({ max: 30 }),
        ]);
        if (!active) return;
        setSearchResults({
          tasks: taskPage.items,
          events: eventList,
          circulars: circularList,
        });
      } catch {
        // Silently degrade inside modal
      } finally {
        if (active) setSearchLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [searchOpen]);

  const [localPhotoUrl, setLocalPhotoUrl] = useState<string | null>(
    () => readLocalMedia(user?.uid, 'profile_photo')?.dataUrl ?? null,
  );

  useEffect(() => {
    const syncLocalPhoto = () => {
      setLocalPhotoUrl(readLocalMedia(user?.uid, 'profile_photo')?.dataUrl ?? null);
    };
    syncLocalPhoto();
    return subscribeLocalMediaChanges(syncLocalPhoto);
  }, [user?.uid]);

  useEffect(() => {
    let active = true;
    const key = account?.profilePhotoObjectKey;
    if (!key || readLocalMedia(user?.uid, 'profile_photo')) return;
    void getPrivatePhotoUrl(key).then((signed) => {
      if (active && signed) setLocalPhotoUrl(signed);
    });
    return () => {
      active = false;
    };
  }, [account?.profilePhotoObjectKey, user?.uid]);

  const handleLogout = async () => {
    await signOut(auth).catch(() => {});
    pushToast(language === 'bn' ? 'সাইন আউট সম্পন্ন।' : 'Signed out safely.', 'info');
    navigate('/', { replace: true });
  };

  // Primary nav with concise mobile labels so nothing truncates on 360px+ phones
  const primaryNav: WaveNavItem[] = [
    {
      to: '/app',
      label: language === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard',
      mobileLabel: language === 'bn' ? 'হোম' : 'Home',
      icon: LayoutGrid,
      end: true,
    },
    {
      to: '/app/tasks',
      label: language === 'bn' ? 'টাস্ক' : 'Tasks',
      mobileLabel: language === 'bn' ? 'টাস্ক' : 'Tasks',
      icon: CheckSquare,
      end: false,
    },
    {
      to: '/app/calendar',
      label: language === 'bn' ? 'ক্যালেন্ডার' : 'Calendar',
      mobileLabel: language === 'bn' ? 'তারিখ' : 'Cal',
      icon: CalendarDays,
      end: false,
    },
    {
      to: '/app/sources',
      label: language === 'bn' ? 'চাকরি' : 'Jobs',
      mobileLabel: language === 'bn' ? 'চাকরি' : 'Jobs',
      icon: Briefcase,
      end: false,
    },
  ];

  const moreLabel = language === 'bn' ? 'আরও' : 'More';

  const moreItems = [
    { to: '/app/expenses', label: language === 'bn' ? 'খরচ' : 'Expenses', icon: Wallet },
    { to: '/app/alarms', label: language === 'bn' ? 'অ্যালার্ম' : 'Alarms', icon: AlarmClock },
    { to: '/app/circulars', label: t.nav.circulars, icon: FileText },
    { to: '/app/documents', label: t.nav.documents, icon: FolderOpen },
    { to: '/app/notifications', label: t.nav.notifications, icon: Bell },
    { to: '/app/settings', label: t.nav.settings, icon: Settings },
    ...(isAdmin
      ? [{ to: '/app/admin', label: language === 'bn' ? 'অ্যাডমিন' : 'Admin', icon: ShieldCheck }]
      : []),
  ];

  const q = searchTerm.trim().toLowerCase();
  const matchedTasks = q
    ? searchResults.tasks.filter(
        (item) =>
          item.title.toLowerCase().includes(q) || item.category.toLowerCase().includes(q),
      )
    : searchResults.tasks.slice(0, 4);
  const matchedEvents = q
    ? searchResults.events.filter(
        (item) =>
          item.title.toLowerCase().includes(q) || item.location.toLowerCase().includes(q),
      )
    : searchResults.events.slice(0, 3);
  const matchedCirculars = q
    ? searchResults.circulars.filter(
        (item) =>
          item.title.toLowerCase().includes(q) || item.organization.toLowerCase().includes(q),
      )
    : searchResults.circulars.slice(0, 3);

  const initials = (account?.displayName || user?.displayName || user?.email || 'S')
    .slice(0, 1)
    .toUpperCase();

  const shortName = (account?.displayName || user?.displayName || user?.email || 'Account')
    .split(/[\s@]/)[0]
    .slice(0, 12);

  return (
    <div className="min-h-screen bg-[#F4F7FA] pb-24 text-[#102A43] dark:bg-[#050D1A] dark:text-[#FFFFFF] md:pb-0">
      {/* Top Bar: Logo left · Centre pill nav (Dashboard, Tasks, Calendar, Jobs, More) · Right search, EN/বাং, theme, profile pill */}
      <header className="sticky top-0 z-40 border-b border-[#DCE6EF] bg-[#FFFFFF]/95 backdrop-blur-md dark:border-[#1B3350] dark:bg-[#050D1A]/95">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-6 lg:px-10">
          <Link to="/app" className="shrink-0 text-[#102A43] dark:text-[#FFFFFF]">
            <BrandMark label={t.brand} />
          </Link>

          {/* Desktop Centre Organic Wave Pill Navigation */}
          <DesktopWaveNav
            items={primaryNav}
            moreLabel={moreLabel}
            moreOpen={moreOpen}
            onToggleMore={() => setMoreOpen((v) => !v)}
            moreContent={
              moreOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setMoreOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="sm-modal-spring surface-card absolute right-0 top-12 z-50 w-56 border border-[#DCE6EF] bg-[#FFFFFF] p-4 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
                    <div className="flex flex-col gap-2">
                      {moreItems.map((mod) => {
                        const Icon = mod.icon;
                        return (
                          <NavLink
                            key={mod.to}
                            to={mod.to}
                            onClick={() => setMoreOpen(false)}
                            className={({ isActive }) =>
                              `flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold ${
                                isActive
                                  ? 'bg-brand-gradient text-[#FFFFFF]'
                                  : 'text-[#102A43] hover:bg-[#1E88E5]/6 dark:text-[#FFFFFF] dark:hover:bg-white/10'
                              }`
                            }
                          >
                            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{mod.label}</span>
                          </NavLink>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => {
                          setMoreOpen(false);
                          setAiOpen(true);
                        }}
                        className="flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold text-[#102A43] hover:bg-[#1E88E5]/10 dark:text-[#FFFFFF] dark:hover:bg-[#29B6F6]/16"
                      >
                        <Sparkles className="h-4 w-4 shrink-0 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
                        <span>{language === 'bn' ? 'সহপাঠী' : 'সহপাঠী (Shohopathi)'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMoreOpen(false);
                          void handleLogout();
                        }}
                        className="mt-2 flex items-center gap-2 border-t border-[#DCE6EF] px-4 pt-4 text-[13px] font-semibold text-[#5B7186] hover:text-[#102A43] dark:border-[#1B3350] dark:text-[#9FB3C8] dark:hover:text-[#FFFFFF]"
                      >
                        <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {t.nav.signOut}
                      </button>
                    </div>
                  </div>
                </>
              ) : null
            }
          />

          {/* Right Controls: Install, Search, EN/বাং, Theme, Profile Pill */}
          <div className="flex items-center gap-2 shrink-0">
            <PwaInstallButton compact />
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={t.nav.search}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DCE6EF] text-[#102A43] hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:text-[#FFFFFF] dark:hover:bg-white/10"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label="Switch language"
              className="sm-nav-item hidden h-10 items-center justify-center rounded-full border border-[#DCE6EF] px-4 text-[13px] font-semibold text-[#102A43] hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:text-[#FFFFFF] dark:hover:bg-white/10 sm:inline-flex"
            >
              <span key={language} className="sm-icon-flip inline-block">
                {language === 'en' ? 'বাং' : 'EN'}
              </span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="sm-nav-item hidden h-10 w-10 items-center justify-center rounded-full border border-[#DCE6EF] text-[#102A43] hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:text-[#FFFFFF] dark:hover:bg-white/10 sm:flex"
            >
              <span key={theme} className="sm-icon-flip inline-flex">
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
            </button>
            <Link
              to="/app/settings"
              title={account?.displayName || user?.email || 'Profile'}
              className="flex h-10 items-center gap-2 rounded-full border border-[#DCE6EF] bg-[#FFFFFF] pl-1 pr-4 text-[13px] font-semibold text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-gradient text-[13px] font-extrabold text-[#FFFFFF]">
                {localPhotoUrl || account?.photoUrl ? (
                  <img
                    src={localPhotoUrl || account?.photoUrl || ''}
                    alt={account?.displayName || shortName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials
                )}
              </span>
              <span className="hidden max-w-[84px] truncate sm:inline">{shortName}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Container: max 1200px, 24px mobile / 40px desktop */}
      <main className="mx-auto max-w-[1200px] px-6 py-8 lg:px-10">
        {location.pathname !== '/app' && location.pathname !== '/app/' && (
          <div className="mb-5">
            <BackButton fallbackTo="/app" />
          </div>
        )}
        <div key={location.pathname} className="sm-rise-in">
          <Outlet context={{ openAi: () => setAiOpen(true) }} />
        </div>
      </main>

      {/* Mobile Floating Wave Bottom Pill Nav */}
      <MobileWaveNav
        items={primaryNav}
        moreLabel={moreLabel}
        moreOpen={moreOpen}
        onToggleMore={() => setMoreOpen((v) => !v)}
      />

      {/* Mobile More Sheet */}
      {moreOpen && (
        <div
          className="sm-backdrop-fade fixed inset-0 z-50 flex items-end bg-black/60 p-4 backdrop-blur-[2px] md:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoreOpen(false);
          }}
        >
          <div className="sm-sheet-up surface-card flex max-h-[85dvh] w-full flex-col overflow-hidden border border-[#DCE6EF] bg-[#FFFFFF] p-5 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
            <div className="flex shrink-0 items-center justify-between pb-3">
              <h2 className="text-[18px] font-semibold">{language === 'bn' ? 'আরও পেজ' : 'More'}</h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DCE6EF] dark:border-[#1B3350]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="mt-1 grid grid-cols-2 gap-2">
              {moreItems.map((mod) => {
                const Icon = mod.icon;
                return (
                  <NavLink
                    key={mod.to}
                    to={mod.to}
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-2 rounded-full border border-[#DCE6EF] px-4 py-3 text-[13px] font-semibold dark:border-[#1B3350]"
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{mod.label}</span>
                  </NavLink>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setAiOpen(true);
                }}
                className="col-span-2 flex items-center justify-center gap-2 rounded-full border border-transparent bg-brand-gradient px-4 py-3 text-[13px] font-bold text-[#FFFFFF]"
              >
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{language === 'bn' ? 'সহপাঠী' : 'সহপাঠী (Shohopathi)'}</span>
              </button>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE6EF] pt-4 dark:border-[#1B3350]">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={toggleLanguage}>
                  {language === 'en' ? 'বাং' : 'EN'}
                </Button>
                <Button variant="secondary" size="sm" onClick={toggleTheme}>
                  {theme === 'dark' ? 'Light' : 'Dark'}
                </Button>
                <PwaInstallButton variant="secondary" alwaysShowGuide />
              </div>
              <Button variant="ghost" size="sm" onClick={() => void handleLogout()}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {t.nav.signOut}
              </Button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Global Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title={t.nav.search}
        description={
          language === 'bn'
            ? 'আপনার টাস্ক, ইভেন্ট এবং অনুমোদিত পাবলিক সার্কুলার খুঁজুন।'
            : 'Search your private tasks, events, and approved public job circulars.'
        }
      >
        <Input
          autoFocus
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder={t.tasks.searchPlaceholder}
        />
        <div className="mt-6 space-y-6 text-[16px]">
          {searchLoading ? (
            <p className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">{t.common.loading}</p>
          ) : (
            <>
              <div>
                <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                  <CheckSquare className="h-4 w-4" aria-hidden="true" />
                  {t.nav.tasks}
                </p>
                {matchedTasks.length === 0 ? (
                  <p className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">—</p>
                ) : (
                  <ul className="space-y-2">
                    {matchedTasks.map((task) => (
                      <li key={task.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            navigate('/app/tasks');
                          }}
                          className="flex w-full items-center justify-between rounded-full px-4 py-2 text-left text-[16px] hover:bg-[#1E88E5]/6 dark:hover:bg-white/10"
                        >
                          <span className="truncate font-semibold">{task.title}</span>
                          {task.category && (
                            <span className="ml-4 shrink-0 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                              {task.category}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                  <CalendarDays className="h-4 w-4" aria-hidden="true" />
                  {t.nav.calendar}
                </p>
                {matchedEvents.length === 0 ? (
                  <p className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">—</p>
                ) : (
                  <ul className="space-y-2">
                    {matchedEvents.map((ev) => (
                      <li key={ev.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            navigate('/app/calendar');
                          }}
                          className="flex w-full items-center justify-between rounded-full px-4 py-2 text-left text-[16px] hover:bg-[#1E88E5]/6 dark:hover:bg-white/10"
                        >
                          <span className="truncate font-semibold">{ev.title}</span>
                          <span className="ml-4 shrink-0 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                            {ev.location || ev.category}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                  <Briefcase className="h-4 w-4" aria-hidden="true" />
                  {t.nav.circulars}
                </p>
                {matchedCirculars.length === 0 ? (
                  <p className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                    {t.circulars.emptyTitle}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {matchedCirculars.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            navigate('/app/circulars');
                          }}
                          className="flex w-full items-center justify-between rounded-full px-4 py-2 text-left text-[16px] hover:bg-[#1E88E5]/6 dark:hover:bg-white/10"
                        >
                          <span className="truncate font-semibold">{c.title}</span>
                          <span className="ml-4 shrink-0 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                            {c.organization}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      </Modal>
      {/* Floating lime AI button above mobile bottom nav */}
      <FloatingAiButton externalOpen={aiOpen} onExternalOpenChange={setAiOpen} />
    </div>
  );
}
