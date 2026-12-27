import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BellPlus,
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  Database,
  ExternalLink,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import { useAuth, usePreferences, useToast } from '../../app/providers';
import {
  BD_DIVISIONS,
  CURATED_BD_JOB_SOURCES,
  EDUCATION_LEVELS,
  JOB_SOURCE_CATEGORIES,
  JOB_SOURCE_TYPES,
} from '../../data/bdJobSources';
import {
  createTask,
  deleteAdminJobSource,
  linkTaskCalendarEvent,
  listJobSources,
  listSourceBookmarks,
  seedCuratedJobSources,
  setAdminJobSourceVerification,
  setGoogleCalendarConnectionState,
  toggleSourceBookmark,
  upsertAdminJobSource,
} from '../../lib/firestoreApi';
import {
  authorizeGoogleCalendar,
  CalendarIntegrationError,
  createGoogleCalendarEvent,
  hasActiveCalendarToken,
} from '../../lib/googleCalendar';
import {
  countSourcesByCategory,
  filterAndSortJobSources,
  type JobSourceSort,
  type JobSourceStatusFilter,
  mergeCuratedAndFirestoreSources,
} from '../../lib/jobSourceFilters';
import { fromDateTimeLocalInZone, toDateTimeLocalValue } from '../../lib/timezone';
import { isValidHttpsUrl } from '../../lib/validation';
import type {
  BdDivision,
  EducationRelevance,
  JobSourceCategory,
  JobSourceRecord,
  JobSourceType,
  SourceVerificationStatus,
} from '../../types/models';
import { LandingHeader, SiteFooter } from '../../components/layout/TopNavLayout';
import { GoogleCalendarConsentModal } from '../../components/ui/GoogleCalendarConsentModal';
import {
  Button,
  ConfirmModal,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  SkeletonRows,
  Textarea,
} from '../../components/ui/Primitives';
import { PageHeader, SurfaceCard } from '../../components/ui/PageSystem';
import { BackButton } from '../../components/ui/BackButton';
import { Pagination, PAGE_SIZE } from '../../components/ui/Pagination';
import { FloatingAiButton } from '../../components/ai/AiAssistant';

const DEFAULT_EDIT_FORM = {
  id: '',
  nameEn: '',
  nameBn: '',
  category: 'ministries' as JobSourceCategory,
  orgType: 'ministry' as JobSourceType,
  officialUrl: '',
  circularUrl: '',
  division: 'National' as BdDivision,
  district: '',
  educationLevel: 'any' as EducationRelevance,
  verificationStatus: 'to_verify' as SourceVerificationStatus,
  enabled: true,
  notes: '',
  lastCheckedAt: new Date().toISOString().slice(0, 10),
};

export function JobSourcesView({ embedded = false }: { embedded?: boolean }) {
  const { t, language, timezone } = usePreferences();
  const { user, emailVerified, isAdmin, account, refreshUserData } = useAuth();
  const { pushToast } = useToast();

  const [remoteSources, setRemoteSources] = useState<JobSourceRecord[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  // Filters
  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState<'all' | JobSourceCategory>('all');
  const [orgType, setOrgType] = useState<'all' | JobSourceType>('all');
  const [division, setDivision] = useState<'all' | BdDivision>('all');
  const [educationLevel, setEducationLevel] = useState<'all' | EducationRelevance>('all');
  const [statusFilter, setStatusFilter] = useState<JobSourceStatusFilter>('all');
  const [sortBy, setSortBy] = useState<JobSourceSort>('az');
  const [page, setPage] = useState(1);

  // Admin add/edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<JobSourceRecord | null>(null);
  const [adminBusyId, setAdminBusyId] = useState('');
  const [form, setForm] = useState(DEFAULT_EDIT_FORM);

  // Reminder modal (creates real Shomoymoto task + optional Google Calendar sync)
  const [reminderSource, setReminderSource] = useState<JobSourceRecord | null>(null);
  const [reminderDateStr, setReminderDateStr] = useState(() =>
    toDateTimeLocalValue(new Date(Date.now() + 2 * 86400_000), timezone),
  );
  const [reminderSyncCal, setReminderSyncCal] = useState(false);
  const [reminderNotes, setReminderNotes] = useState('');
  const [reminderSaving, setReminderSaving] = useState(false);

  // Google Calendar consent modal
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentIsReauth, setConsentIsReauth] = useState(false);
  const [consentLoading, setConsentLoading] = useState(false);
  const [pendingCalendarTask, setPendingCalendarTask] = useState<{
    taskId: string;
    title: string;
    description: string;
    dueAt: Date;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [remote, bookmarks] = await Promise.all([
        listJobSources({ includeDisabled: isAdmin }).catch(() => [] as JobSourceRecord[]),
        user && emailVerified ? listSourceBookmarks().catch(() => []) : Promise.resolve([]),
      ]);
      setRemoteSources(remote);
      setSavedIds(new Set(bookmarks.map((b) => b.sourceId)));
    } finally {
      setLoading(false);
    }
  }, [isAdmin, user, emailVerified]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const allSources = useMemo(
    () => mergeCuratedAndFirestoreSources(CURATED_BD_JOB_SOURCES, remoteSources).filter((src) => src.enabled && (isAdmin || src.verificationStatus === 'verified')),
    [remoteSources, isAdmin],
  );

  const categoryCounts = useMemo(
    () => countSourcesByCategory(allSources.filter((s) => s.enabled || isAdmin)),
    [allSources, isAdmin],
  );

  const verifiedCount = useMemo(
    () => allSources.filter((s) => s.enabled && s.verificationStatus === 'verified').length,
    [allSources],
  );

  const toVerifyCount = useMemo(
    () => allSources.filter((s) => s.enabled && s.verificationStatus === 'to_verify').length,
    [allSources],
  );

  const filtered = useMemo(
    () =>
      filterAndSortJobSources(allSources, {
        keyword,
        category,
        orgType,
        division,
        educationLevel,
        statusFilter,
        sortBy,
        includeDisabled: isAdmin,
        savedIds,
      }),
    [
      allSources,
      keyword,
      category,
      orgType,
      division,
      educationLevel,
      statusFilter,
      sortBy,
      isAdmin,
      savedIds,
    ],
  );

  useEffect(() => { setPage(1); }, [keyword, category, orgType, division, educationLevel, statusFilter, sortBy]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const hasActiveFilters =
    Boolean(keyword.trim()) ||
    category !== 'all' ||
    orgType !== 'all' ||
    division !== 'all' ||
    educationLevel !== 'all' ||
    statusFilter !== 'all' ||
    sortBy !== 'az';

  const clearFilters = () => {
    setKeyword('');
    setCategory('all');
    setOrgType('all');
    setDivision('all');
    setEducationLevel('all');
    setStatusFilter('all');
    setSortBy('az');
  };

  const categoryLabel = useCallback(
    (id: JobSourceCategory) => {
      const found = JOB_SOURCE_CATEGORIES.find((c) => c.id === id);
      if (!found) return id;
      return language === 'bn' ? found.labelBn : found.labelEn;
    },
    [language],
  );

  const orgTypeLabel = useCallback(
    (id: JobSourceType) => {
      const found = JOB_SOURCE_TYPES.find((c) => c.id === id);
      if (!found) return id;
      return language === 'bn' ? found.labelBn : found.labelEn;
    },
    [language],
  );

  const educationLabel = useCallback(
    (id: EducationRelevance) => {
      const found = EDUCATION_LEVELS.find((c) => c.id === id);
      if (!found) return id;
      return language === 'bn' ? found.labelBn : found.labelEn;
    },
    [language],
  );

  const handleToggleSave = async (source: JobSourceRecord) => {
    if (!user || !emailVerified) {
      pushToast(
        language === 'bn'
          ? 'উৎস সংরক্ষণ করতে যাচাইকৃত অ্যাকাউন্টে সাইন ইন করুন।'
          : 'Sign in with a verified account to save official sources.',
        'info',
      );
      return;
    }
    const isCurrentlySaved = savedIds.has(source.id);
    try {
      const next = await toggleSourceBookmark(source, isCurrentlySaved);
      setSavedIds((prev) => {
        const copy = new Set(prev);
        if (next) copy.add(source.id);
        else copy.delete(source.id);
        return copy;
      });
      pushToast(
        next
          ? language === 'bn'
            ? 'উৎস সংরক্ষিত হয়েছে।'
            : 'Source saved to your workspace.'
          : language === 'bn'
            ? 'সংরক্ষণ সরানো হয়েছে।'
            : 'Removed from saved sources.',
        'success',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update bookmark.', 'error');
    }
  };

  const openReminderModal = (source: JobSourceRecord) => {
    if (!user || !emailVerified) {
      pushToast(
        language === 'bn'
          ? 'রিমাইন্ডার সেট করতে যাচাইকৃত অ্যাকাউন্টে সাইন ইন করুন।'
          : 'Sign in with a verified account to set a reminder.',
        'info',
      );
      return;
    }
    setReminderSource(source);
    setReminderDateStr(toDateTimeLocalValue(new Date(Date.now() + 2 * 86400_000), timezone));
    setReminderSyncCal(Boolean(account?.googleCalendarConnected));
    setReminderNotes('');
  };

  const pushReminderToCalendar = async (params: {
    taskId: string;
    title: string;
    description: string;
    dueAt: Date;
  }) => {
    const startAt = params.dueAt;
    const endAt = new Date(params.dueAt.getTime() + 30 * 60_000);
    const eventId = await createGoogleCalendarEvent({
      title: params.title,
      description: params.description,
      startAt,
      endAt,
      timezone,
      enableReminders: true,
    });
    await linkTaskCalendarEvent(params.taskId, eventId, true);
  };

  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reminderSource) return;
    setReminderSaving(true);
    try {
      const dueAt = fromDateTimeLocalInZone(reminderDateStr, timezone);
      const taskTitle =
        language === 'bn'
          ? `চাকরির উৎস চেক: ${reminderSource.nameBn}`
          : `Check job circulars: ${reminderSource.nameEn}`;
      const desc = [
        `Official site: ${reminderSource.officialUrl}`,
        reminderSource.circularUrl && reminderSource.circularUrl !== reminderSource.officialUrl
          ? `Notices/Jobs: ${reminderSource.circularUrl}`
          : '',
        reminderNotes.trim(),
      ]
        .filter(Boolean)
        .join('\n');

      const taskId = await createTask({
        title: taskTitle.slice(0, 160),
        description: desc,
        category: 'Job Search',
        priority: 'medium',
        status: 'pending',
        timezone,
        dueAt,
        googleCalendarSyncEnabled: reminderSyncCal,
      });

      if (reminderSyncCal) {
        if (hasActiveCalendarToken()) {
          try {
            await pushReminderToCalendar({ taskId, title: taskTitle, description: desc, dueAt });
            pushToast(
              language === 'bn'
                ? 'টাস্ক ও Google Calendar রিমাইন্ডার তৈরি হয়েছে।'
                : 'Reminder task created and synced to Google Calendar.',
              'success',
            );
          } catch (calErr) {
            if (calErr instanceof CalendarIntegrationError && calErr.code === 'needs_reauth') {
              setPendingCalendarTask({ taskId, title: taskTitle, description: desc, dueAt });
              setConsentIsReauth(Boolean(account?.googleCalendarConnected));
              setConsentOpen(true);
            } else {
              pushToast(
                calErr instanceof Error
                  ? `Task saved, but Calendar sync failed: ${calErr.message}`
                  : 'Task saved, but Calendar sync failed.',
                'error',
              );
            }
          }
        } else {
          setPendingCalendarTask({ taskId, title: taskTitle, description: desc, dueAt });
          setConsentIsReauth(Boolean(account?.googleCalendarConnected));
          setConsentOpen(true);
        }
      } else {
        pushToast(
          language === 'bn'
            ? 'উৎস চেক করার টাস্ক তৈরি হয়েছে।'
            : 'Reminder task created in your Tasks.',
          'success',
        );
      }

      setReminderSource(null);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create reminder task.', 'error');
    } finally {
      setReminderSaving(false);
    }
  };

  const handleAllowCalendarConsent = async () => {
    if (!pendingCalendarTask) {
      setConsentOpen(false);
      return;
    }
    setConsentLoading(true);
    try {
      await authorizeGoogleCalendar({ forceConsent: false });
      await setGoogleCalendarConnectionState(true);
      await refreshUserData();
      await pushReminderToCalendar(pendingCalendarTask);
      pushToast(
        language === 'bn'
          ? 'Google Calendar রিমাইন্ডার যুক্ত হয়েছে।'
          : 'Google Calendar reminder synced.',
        'success',
      );
      setPendingCalendarTask(null);
      setConsentOpen(false);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Google Calendar authorization failed.', 'error');
    } finally {
      setConsentLoading(false);
    }
  };

  const handleDeclineCalendarConsent = () => {
    pushToast(
      language === 'bn'
        ? 'টাস্কটি শুধু ইন-অ্যাপ রিমাইন্ডারসহ সংরক্ষিত আছে।'
        : 'Task saved with in-app reminders only.',
      'info',
    );
    setPendingCalendarTask(null);
    setConsentOpen(false);
  };

  const openAddSourceModal = () => {
    setEditError('');
    setForm({
      ...DEFAULT_EDIT_FORM,
      lastCheckedAt: new Date().toISOString().slice(0, 10),
    });
    setEditOpen(true);
  };

  const openEditSourceModal = (source: JobSourceRecord) => {
    setEditError('');
    setForm({
      id: source.id,
      nameEn: source.nameEn,
      nameBn: source.nameBn,
      category: source.category,
      orgType: source.orgType,
      officialUrl: source.officialUrl,
      circularUrl: source.circularUrl || '',
      division: source.division,
      district: source.district || '',
      educationLevel: source.educationLevel,
      verificationStatus: source.verificationStatus,
      enabled: source.enabled,
      notes: source.notes || '',
      lastCheckedAt: source.lastCheckedAt || new Date().toISOString().slice(0, 10),
    });
    setEditOpen(true);
  };

  const handleSaveSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError('');
    if (!form.nameEn.trim() || !form.nameBn.trim()) {
      setEditError('Both English and Bengali names are required.');
      return;
    }
    if (!isValidHttpsUrl(form.officialUrl, false)) {
      setEditError('Official URL must start with https://');
      return;
    }
    if (form.circularUrl.trim() && !isValidHttpsUrl(form.circularUrl, false)) {
      setEditError('Circular/Notices URL must start with https://');
      return;
    }
    setEditSaving(true);
    try {
      await upsertAdminJobSource({
        id: form.id || undefined,
        nameEn: form.nameEn,
        nameBn: form.nameBn,
        category: form.category,
        orgType: form.orgType,
        officialUrl: form.officialUrl,
        circularUrl: form.circularUrl.trim() || undefined,
        division: form.division,
        district: form.district.trim() || undefined,
        educationLevel: form.educationLevel,
        verificationStatus: form.verificationStatus,
        enabled: form.enabled,
        notes: form.notes.trim() || undefined,
        lastCheckedAt: form.lastCheckedAt,
      });
      pushToast('Job source saved.', 'success');
      setEditOpen(false);
      await loadData();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to save job source.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleToggleVerification = async (source: JobSourceRecord) => {
    const next = source.verificationStatus === 'verified' ? 'to_verify' : 'verified';
    setAdminBusyId(source.id);
    try {
      await setAdminJobSourceVerification(source, next);
      pushToast(
        next === 'verified'
          ? language === 'bn' ? 'উৎসটি যাচাইকৃত করা হয়েছে।' : 'Source marked as verified.'
          : language === 'bn' ? 'উৎসটি যাচাই বাকি করা হয়েছে।' : 'Source moved back to pending.',
        'success',
      );
      await loadData();
    } catch {
      pushToast(language === 'bn' ? 'আপডেট করা যায়নি। আবার চেষ্টা করুন।' : 'Could not update. Please try again.', 'error');
    } finally {
      setAdminBusyId('');
    }
  };

  const handleDeleteSource = async () => {
    if (!deleteTarget) return;
    setAdminBusyId(deleteTarget.id);
    try {
      const isCurated = CURATED_BD_JOB_SOURCES.some((c) => c.id === deleteTarget.id);
      await deleteAdminJobSource(deleteTarget, isCurated);
      pushToast(language === 'bn' ? 'উৎসটি মুছে ফেলা হয়েছে।' : 'Source deleted.', 'success');
      setDeleteTarget(null);
      await loadData();
    } catch {
      pushToast(language === 'bn' ? 'মুছে ফেলা যায়নি। আবার চেষ্টা করুন।' : 'Could not delete. Please try again.', 'error');
    } finally {
      setAdminBusyId('');
    }
  };

  const handleSeedCurated = async () => {
    setSeeding(true);
    try {
      const result = await seedCuratedJobSources(CURATED_BD_JOB_SOURCES);
      pushToast(
        `Saved ${result.created} sources (${result.skipped} already existed).`,
        'success',
      );
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not seed job sources.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const content = (
    <div className="space-y-6">
      <PageHeader
        title={t.sources.title}
        subtitle={`${allSources.filter((s) => s.enabled || isAdmin).length} ${language === 'bn' ? 'অফিশিয়াল উৎস' : 'official sources'} · ${verifiedCount} ${t.sources.verifiedBadge}`}
        action={
          isAdmin ? (
            <Button variant="lime" onClick={openAddSourceModal}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t.sources.addSource}
            </Button>
          ) : null
        }
      />

      {isAdmin && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleSeedCurated()}
            disabled={seeding}
          >
            <Database className="h-4 w-4" aria-hidden="true" />
            {seeding ? t.sources.seeding : t.sources.seedBtn}
          </Button>
        </div>
      )}

      {/* Search + Filter Pills */}
      <SurfaceCard padding="p-6">
        <div className="space-y-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B7186] dark:text-[#9FB3C8]"
              aria-hidden="true"
            />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={t.sources.searchPlaceholder}
              aria-label={t.sources.searchPlaceholder}
              className="pl-12"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => setCategory(e.target.value as 'all' | JobSourceCategory)}
            >
              <option value="all">
                {t.sources.allCategories} ({allSources.filter((s) => s.enabled || isAdmin).length})
              </option>
              {JOB_SOURCE_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {language === 'bn' ? cat.labelBn : cat.labelEn} ({categoryCounts[cat.id] || 0})
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by organization type"
              value={orgType}
              onChange={(e) => setOrgType(e.target.value as 'all' | JobSourceType)}
            >
              <option value="all">{t.sources.allTypes}</option>
              {JOB_SOURCE_TYPES.map((ot) => (
                <option key={ot.id} value={ot.id}>
                  {language === 'bn' ? ot.labelBn : ot.labelEn}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by division"
              value={division}
              onChange={(e) => setDivision(e.target.value as 'all' | BdDivision)}
            >
              <option value="all">{t.sources.allDivisions}</option>
              {BD_DIVISIONS.map((div) => (
                <option key={div} value={div}>
                  {div}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by education relevance"
              value={educationLevel}
              onChange={(e) => setEducationLevel(e.target.value as 'all' | EducationRelevance)}
            >
              <option value="all">{t.sources.allEducation}</option>
              {EDUCATION_LEVELS.map((lvl) => (
                <option key={lvl.id} value={lvl.id}>
                  {language === 'bn' ? lvl.labelBn : lvl.labelEn}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by verification or saved status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as JobSourceStatusFilter)}
            >
              <option value="all">{t.sources.statusAll}</option>
              <option value="verified">{t.sources.statusVerified}</option>
              <option value="to_verify">{t.sources.statusToVerify}</option>
              <option value="saved">
                {t.sources.statusSaved} ({savedIds.size})
              </option>
            </Select>

            <Select
              aria-label="Sort job sources"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as JobSourceSort)}
            >
              <option value="az">{t.sources.sortAz}</option>
              <option value="za">{t.sources.sortZa}</option>
              <option value="recently_checked">{t.sources.sortChecked}</option>
              <option value="category">{t.sources.sortCategory}</option>
            </Select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 text-[13px]">
            <p className="font-semibold tabular-nums text-[#5B7186] dark:text-[#9FB3C8]">
              {filtered.length} {t.sources.resultsCount}
              {toVerifyCount > 0 ? ` · ${toVerifyCount} ${t.sources.toVerifyBadge}` : ''}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-2 font-semibold text-[#1565C0] hover:underline dark:text-[#29B6F6]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                {t.sources.clearFilters}
              </button>
            )}
          </div>
        </div>
      </SurfaceCard>

      {/* Results List Rows */}
      {loading ? (
        <SkeletonRows count={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={t.sources.emptyTitle}
          description={t.sources.emptyDesc}
          action={
            hasActiveFilters ? (
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                {t.sources.clearFilters}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
        <ul className="space-y-3">
            {paged.map((source) => {
              const isSaved = savedIds.has(source.id);
              const isVerified = source.verificationStatus === 'verified';
              const primaryName = language === 'bn' ? source.nameBn : source.nameEn;
              const showCircularLink =
                Boolean(source.circularUrl) && source.circularUrl !== source.officialUrl;

              return (
                <li
                  key={source.id}
                  className={`surface-card flex flex-col justify-between gap-4 border border-[#DCE6EF] bg-[#FFFFFF] px-5 py-4 dark:border-[#1B3350] dark:bg-[#0C1B2E] sm:flex-row sm:items-center ${
                    source.enabled ? '' : 'opacity-60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-[16px] font-semibold">{primaryName}</p>
                      <span
                        className={`inline-flex items-center gap-1 text-[13px] font-semibold ${
                          isVerified
                            ? 'text-[#0F7A46] dark:text-[#32D583]'
                            : 'text-[#5B7186] dark:text-[#9FB3C8]'
                        }`}
                      >
                        {isVerified ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0F7A46] dark:text-[#32D583]" aria-hidden="true" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        {isVerified ? t.sources.verifiedBadge : t.sources.toVerifyBadge}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                      {categoryLabel(source.category)} · {orgTypeLabel(source.orgType)} ·{' '}
                      {source.district ? `${source.district}, ${source.division}` : source.division} ·{' '}
                      {educationLabel(source.educationLevel)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleSave(source)}
                      aria-label={isSaved ? t.sources.saved : t.sources.save}
                      title={isSaved ? t.sources.saved : t.sources.save}
                      className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                        isSaved
                          ? 'border-transparent bg-brand-gradient text-[#FFFFFF]'
                          : 'border-[#DCE6EF] text-[#102A43] hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:text-[#FFFFFF] dark:hover:bg-white/10'
                      }`}
                    >
                      {isSaved ? (
                        <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Bookmark className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openReminderModal(source)}
                      aria-label={t.sources.setReminder}
                      title={t.sources.setReminder}
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DCE6EF] text-[#102A43] hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:text-[#FFFFFF] dark:hover:bg-white/10"
                    >
                      <BellPlus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => openEditSourceModal(source)}
                        aria-label={t.sources.editSource}
                        title={t.sources.editSource}
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DCE6EF] text-[#102A43] hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:text-[#FFFFFF] dark:hover:bg-white/10"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={adminBusyId === source.id}
                        onClick={() => void handleToggleVerification(source)}
                        aria-label={isVerified ? (language === 'bn' ? 'যাচাই বাতিল করুন' : 'Unverify') : (language === 'bn' ? 'যাচাই করুন' : 'Verify')}
                        title={isVerified ? (language === 'bn' ? 'যাচাই বাতিল করুন' : 'Unverify') : (language === 'bn' ? 'যাচাই করুন' : 'Verify')}
                        className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#DCE6EF] px-3.5 text-[13px] font-semibold text-[#102A43] hover:bg-[#1E88E5]/6 disabled:opacity-50 dark:border-[#1B3350] dark:text-[#FFFFFF] dark:hover:bg-white/10"
                      >
                        {isVerified ? <ShieldOff className="h-4 w-4" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
                        {isVerified ? (language === 'bn' ? 'বাতিল' : 'Unverify') : (language === 'bn' ? 'যাচাই করুন' : 'Verify')}
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={adminBusyId === source.id}
                        onClick={() => setDeleteTarget(source)}
                        aria-label={language === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
                        title={language === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DCE6EF] text-[#C62828] hover:bg-[#E53935]/8 disabled:opacity-50 dark:border-[#1B3350] dark:text-[#EF9A9A]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    {showCircularLink && (
                      <a
                        href={source.circularUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-[#DCE6EF] px-4 py-2 text-[13px] font-semibold hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:hover:bg-white/10"
                      >
                        {t.sources.visitCirculars}
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                    <a
                      href={source.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#DCE6EF] px-4 py-2 text-[13px] font-semibold transition-colors hover:border-[#1E88E5] hover:bg-[#1E88E5] hover:text-[#FFFFFF] dark:border-[#1B3350] dark:hover:border-[#29B6F6] dark:hover:bg-[#29B6F6] dark:hover:text-[#050D1A]"
                    >
                      {language === 'bn' ? 'অফিশিয়াল সাইটে আবেদন' : 'Apply on official site'}
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </li>
              );
            })}
        </ul>
        <Pagination page={safePage} totalItems={filtered.length} onPageChange={setPage} language={language} />
        </>
      )}

      <div className="surface-card flex items-start gap-4 border border-[#DCE6EF] bg-[#FFFFFF] p-6 text-[13px] leading-[18px] text-[#5B7186] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#9FB3C8]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#0F7A46] dark:text-[#32D583]" aria-hidden="true" />
        <p>{t.sources.policyNote}</p>
      </div>

      {/* Set Reminder Modal */}
      <Modal
        open={Boolean(reminderSource)}
        onClose={() => setReminderSource(null)}
        title={t.sources.reminderTitle}
        description={t.sources.reminderDesc}
        maxWidth="max-w-md"
      >
        {reminderSource && (
          <form onSubmit={(e) => void handleSaveReminder(e)} className="space-y-4">
            <div className="rounded-2xl bg-neutral-100 p-3.5 text-xs dark:bg-[#050D1A]">
              <p className="font-bold text-[#102A43] dark:text-white">
                {language === 'bn' ? reminderSource.nameBn : reminderSource.nameEn}
              </p>
              <p className="mt-0.5 break-all text-neutral-500">{reminderSource.officialUrl}</p>
            </div>

            <Field label={`When to check (${timezone}) *`} htmlFor="src-rem-date">
              <Input
                id="src-rem-date"
                type="datetime-local"
                value={reminderDateStr}
                onChange={(e) => setReminderDateStr(e.target.value)}
                required
              />
            </Field>

            <Field label="Optional notes" htmlFor="src-rem-notes">
              <Textarea
                id="src-rem-notes"
                rows={2}
                value={reminderNotes}
                onChange={(e) => setReminderNotes(e.target.value)}
                placeholder={
                  language === 'bn'
                    ? 'যেমন: নতুন ৯ম গ্রেড বিজ্ঞপ্তি দেখুন'
                    : 'e.g., Check latest officer recruitment notices'
                }
              />
            </Field>

            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-neutral-700 dark:text-neutral-300">
              <input
                type="checkbox"
                checked={reminderSyncCal}
                onChange={(e) => setReminderSyncCal(e.target.checked)}
                className="h-4 w-4 accent-[#1E88E5] dark:accent-[#29B6F6]"
              />
              {language === 'bn'
                ? 'Google Calendar রিমাইন্ডারও যোগ করুন'
                : 'Also add reminder to Google Calendar'}
            </label>

            <div className="flex justify-end gap-2.5 pt-2">
              <Button variant="secondary" onClick={() => setReminderSource(null)}>
                {t.common.cancel}
              </Button>
              <Button type="submit" variant="lime" disabled={reminderSaving}>
                {reminderSaving ? t.common.loading : t.sources.setReminder}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Google Calendar Consent Modal */}
      <GoogleCalendarConsentModal
        open={consentOpen}
        onClose={handleDeclineCalendarConsent}
        onAllow={() => void handleAllowCalendarConsent()}
        onDecline={handleDeclineCalendarConsent}
        isReauth={consentIsReauth}
        loading={consentLoading}
      />

      {/* Admin Add / Edit Source Modal */}
      {isAdmin && (
        <Modal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          title={form.id ? 'Edit job source' : 'Add government job source'}
          description="Add or update an official job source listing."
          maxWidth="max-w-xl"
        >
          <form onSubmit={(e) => void handleSaveSource(e)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="English name *" htmlFor="src-en">
                <Input
                  id="src-en"
                  value={form.nameEn}
                  onChange={(e) => setForm((f) => ({ ...f, nameEn: e.target.value }))}
                  maxLength={200}
                  required
                />
              </Field>
              <Field label="Bengali name (বাংলা) *" htmlFor="src-bn">
                <Input
                  id="src-bn"
                  value={form.nameBn}
                  onChange={(e) => setForm((f) => ({ ...f, nameBn: e.target.value }))}
                  maxLength={200}
                  required
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Category *" htmlFor="src-cat">
                <Select
                  id="src-cat"
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, category: e.target.value as JobSourceCategory }))
                  }
                >
                  {JOB_SOURCE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.labelEn}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Organization type *" htmlFor="src-type">
                <Select
                  id="src-type"
                  value={form.orgType}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, orgType: e.target.value as JobSourceType }))
                  }
                >
                  {JOB_SOURCE_TYPES.map((ot) => (
                    <option key={ot.id} value={ot.id}>
                      {ot.labelEn}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Official website URL (https://) *" htmlFor="src-url">
                <Input
                  id="src-url"
                  type="url"
                  value={form.officialUrl}
                  onChange={(e) => setForm((f) => ({ ...f, officialUrl: e.target.value }))}
                  placeholder="https://..."
                  required
                />
              </Field>
              <Field label="Circular/notice URL (optional)" htmlFor="src-circ-url">
                <Input
                  id="src-circ-url"
                  type="url"
                  value={form.circularUrl}
                  onChange={(e) => setForm((f) => ({ ...f, circularUrl: e.target.value }))}
                  placeholder="https://..."
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Division" htmlFor="src-div">
                <Select
                  id="src-div"
                  value={form.division}
                  onChange={(e) => setForm((f) => ({ ...f, division: e.target.value as BdDivision }))}
                >
                  {BD_DIVISIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="District (optional)" htmlFor="src-dist">
                <Input
                  id="src-dist"
                  value={form.district}
                  onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))}
                  maxLength={80}
                />
              </Field>
              <Field label="Education relevance" htmlFor="src-edu">
                <Select
                  id="src-edu"
                  value={form.educationLevel}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      educationLevel: e.target.value as EducationRelevance,
                    }))
                  }
                >
                  {EDUCATION_LEVELS.map((lvl) => (
                    <option key={lvl.id} value={lvl.id}>
                      {lvl.labelEn}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Verification status" htmlFor="src-status">
                <Select
                  id="src-status"
                  value={form.verificationStatus}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      verificationStatus: e.target.value as SourceVerificationStatus,
                    }))
                  }
                >
                  <option value="verified">verified</option>
                  <option value="to_verify">to_verify</option>
                </Select>
              </Field>
              <Field label="Last checked (YYYY-MM-DD)" htmlFor="src-checked">
                <Input
                  id="src-checked"
                  type="date"
                  value={form.lastCheckedAt}
                  onChange={(e) => setForm((f) => ({ ...f, lastCheckedAt: e.target.value }))}
                  required
                />
              </Field>
              <div className="flex items-end pb-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={form.enabled}
                    onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
                    className="h-4 w-4 accent-[#1E88E5] dark:accent-[#29B6F6]"
                  />
                  Enabled publicly
                </label>
              </div>
            </div>

            <Field label="Notes (optional)" htmlFor="src-notes">
              <Textarea
                id="src-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                maxLength={500}
              />
            </Field>

            {editError && (
              <p
                role="alert"
                className="rounded-full border border-[#DCE6EF] px-4 py-2 text-[13px] font-semibold text-[#102A43] dark:border-[#1B3350] dark:text-[#29B6F6]"
              >
                {editError}
              </p>
            )}

            <div className="flex justify-end gap-2.5">
              <Button variant="secondary" onClick={() => setEditOpen(false)}>
                {t.common.cancel}
              </Button>
              <Button type="submit" variant="lime" disabled={editSaving}>
                {editSaving ? t.common.loading : t.common.save}
              </Button>
            </div>
          </form>
        </Modal>
      )}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteSource()}
        title={language === 'bn' ? 'উৎসটি মুছে ফেলবেন?' : 'Delete this source?'}
        description={deleteTarget ? `${language === 'bn' ? deleteTarget.nameBn || deleteTarget.nameEn : deleteTarget.nameEn} — ${language === 'bn' ? 'এটি তালিকা থেকে সরিয়ে ফেলা হবে।' : 'It will be removed from the list.'}` : ''}
        confirmLabel={language === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
        cancelLabel={t.common.cancel}
        loading={Boolean(deleteTarget && adminBusyId === deleteTarget.id)}
      />
    </div>
  );

  if (embedded) return content;

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#102A43] dark:bg-[#050D1A] dark:text-[#FFFFFF]">
      <LandingHeader />
      <main className="mx-auto max-w-[1200px] px-6 py-8 lg:px-10">
        <div className="mb-5">
          <BackButton fallbackTo="/" />
        </div>
        {content}
      </main>
      <SiteFooter />
      <FloatingAiButton mode="public" />
    </div>
  );
}
