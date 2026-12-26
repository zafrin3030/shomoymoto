import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Building2,
  ExternalLink,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { useAuth, usePreferences, useToast } from '../../app/providers';
import { CURATED_BD_JOB_SOURCES } from '../../data/bdJobSources';
import {
  createAdminCircular,
  listApprovedCirculars,
  listBookmarks,
  listJobSources,
  toggleCircularBookmark,
} from '../../lib/firestoreApi';
import { mergeCuratedAndFirestoreSources } from '../../lib/jobSourceFilters';
import { formatDateInZone, fromDateTimeLocalInZone, toDateTimeLocalValue } from '../../lib/timezone';
import { FIELD_LIMITS, isValidHttpsUrl } from '../../lib/validation';
import type {
  CircularStatus,
  JobCircularRecord,
  JobSourceRecord,
  JobType,
} from '../../types/models';
import { LandingHeader, SiteFooter } from '../../components/layout/TopNavLayout';
import {
  Button,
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
import { FloatingAiButton } from '../../components/ai/AiAssistant';

const JOB_TYPES: JobType[] = [
  'government',
  'private',
  'bank',
  'ngo',
  'academic',
  'internship',
  'remote',
  'other',
];

export function CircularsView({ embedded = false }: { embedded?: boolean }) {
  const { t, language, timezone } = usePreferences();
  const { user, emailVerified, isAdmin } = useAuth();
  const { pushToast } = useToast();

  const [circulars, setCirculars] = useState<JobCircularRecord[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | JobType>('all');

  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [title, setTitle] = useState('');
  const [organization, setOrganization] = useState('');
  const [category, setCategory] = useState('Engineering');
  const [jobType, setJobType] = useState<JobType>('private');
  const [location, setLocation] = useState('Dhaka');
  const [summary, setSummary] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [status, setStatus] = useState<CircularStatus>('pending');
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [availableSources, setAvailableSources] = useState<JobSourceRecord[]>(CURATED_BD_JOB_SOURCES);
  const [deadlineStr, setDeadlineStr] = useState(() =>
    toDateTimeLocalValue(new Date(Date.now() + 14 * 86400_000), timezone),
  );

  useEffect(() => {
    if (!isAdmin || !adminModalOpen) return;
    let active = true;
    listJobSources({ includeDisabled: false })
      .then((remote) => {
        if (!active) return;
        const merged = mergeCuratedAndFirestoreSources(CURATED_BD_JOB_SOURCES, remote)
          .filter((s) => s.enabled)
          .sort((a, b) => a.nameEn.localeCompare(b.nameEn));
        setAvailableSources(merged);
      })
      .catch(() => {
        // Keep curated baseline if remote fetch fails
      });
    return () => {
      active = false;
    };
  }, [isAdmin, adminModalOpen]);

  const handlePickSource = (sourceId: string) => {
    setSelectedSourceId(sourceId);
    const found = availableSources.find((s) => s.id === sourceId);
    if (!found) return;
    setSourceName(found.nameEn);
    setSourceUrl(found.circularUrl || found.officialUrl);
    if (!organization.trim()) setOrganization(found.nameEn);
    if (found.category === 'banks') setJobType('bank');
    else if (found.category === 'universities') setJobType('academic');
    else setJobType('government');
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listApprovedCirculars({ jobType: typeFilter, max: 60 });
      setCirculars(list);
      if (user && emailVerified) {
        const bms = await listBookmarks();
        setSavedIds(new Set(bms.map((b) => b.circularId)));
      } else {
        setSavedIds(new Set());
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load circulars.', 'error');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, user, emailVerified, pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return circulars;
    return circulars.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.organization.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q),
    );
  }, [circulars, search]);

  const handleBookmark = async (circular: JobCircularRecord) => {
    if (!user || !emailVerified) {
      pushToast('Sign in with a verified account to bookmark circulars.', 'info');
      return;
    }
    const isSaved = savedIds.has(circular.id);
    try {
      const next = await toggleCircularBookmark(circular, isSaved);
      setSavedIds((prev) => {
        const copy = new Set(prev);
        if (next) copy.add(circular.id);
        else copy.delete(circular.id);
        return copy;
      });
      pushToast(next ? 'Circular saved.' : 'Bookmark removed.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update bookmark.', 'error');
    }
  };

  const handleCreateCircular = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!title.trim() || !organization.trim() || !sourceName.trim()) {
      setFormError('Title, organization, and source name are required.');
      return;
    }
    if (!isValidHttpsUrl(sourceUrl, false)) {
      setFormError('Source URL must be a valid https:// URL.');
      return;
    }
    setSaving(true);
    try {
      await createAdminCircular({
        title,
        organization,
        category,
        jobType,
        location,
        summary,
        sourceName,
        sourceUrl,
        status,
        deadlineAt: fromDateTimeLocalInZone(deadlineStr, timezone),
      });
      pushToast('Job circular saved.', 'success');
      setAdminModalOpen(false);
      setTitle('');
      setOrganization('');
      setSummary('');
      setSourceName('');
      setSourceUrl('');
      setSelectedSourceId('');
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Permission denied or invalid fields.');
    } finally {
      setSaving(false);
    }
  };

  const content = (
    <div className="space-y-6">
      <PageHeader
        title={t.circulars.title}
        subtitle={t.circulars.subtitle}
        action={
          isAdmin ? (
            <Button variant="lime" onClick={() => setAdminModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t.circulars.addCircular}
            </Button>
          ) : (
            <Link to={embedded ? '/app/sources' : '/sources'}>
              <Button variant="secondary">
                <Building2 className="h-4 w-4" aria-hidden="true" />
                {t.circulars.browseSources}
              </Button>
            </Link>
          )
        }
      />

      {/* Filters */}
      <div className="flex flex-col gap-4 sm:flex-row">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.circulars.searchPlaceholder}
          className="flex-1"
        />
        <Select
          aria-label="Filter by job type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | JobType)}
          className="sm:w-52"
        >
          <option value="all">{t.circulars.allTypes}</option>
          {JOB_TYPES.map((jt) => (
            <option key={jt} value={jt}>
              {jt.charAt(0).toUpperCase() + jt.slice(1)}
            </option>
          ))}
        </Select>
      </div>

      {loading ? (
        <SkeletonRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title={t.circulars.emptyTitle}
          description={t.circulars.emptyDesc}
        />
      ) : (
        <SurfaceCard padding="p-0">
          <ul className="divide-y divide-[#DCE6EF] dark:divide-[#1B3350]">
            {filtered.map((c) => {
              const isSaved = savedIds.has(c.id);
              return (
                <li
                  key={c.id}
                  className="flex flex-col justify-between gap-4 px-6 py-6 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                      {c.organization} · {c.jobType}
                      {c.location ? ` · ${c.location}` : ''} ·{' '}
                      {formatDateInZone(c.deadlineAt.toDate(), timezone, language)}
                    </p>
                    <h2 className="mt-1 text-[18px] leading-[24px] font-semibold">{c.title}</h2>
                    {c.summary && (
                      <p className="mt-2 line-clamp-2 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                        {c.summary}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleBookmark(c)}
                      aria-label={isSaved ? t.circulars.bookmarked : t.circulars.bookmark}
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
                    <a
                      href={c.sourceUrl}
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
        </SurfaceCard>
      )}

      <div className="surface-card flex items-start gap-4 border border-[#DCE6EF] bg-[#FFFFFF] p-6 text-[13px] leading-[18px] text-[#5B7186] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#9FB3C8]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#0F7A46] dark:text-[#32D583]" aria-hidden="true" />
        <p>
          {language === 'bn'
            ? 'সকল সার্কুলার সরাসরি মূল অফিশিয়াল ওয়েবসাইটে খোলে। আবেদনের আগে অফিশিয়াল বিজ্ঞপ্তিটি ভালোভাবে পড়ে নিন।'
            : 'Every circular links straight to its official portal. Always review the original notice before applying.'}
        </p>
      </div>

      {/* Admin-only Create Circular Modal */}
      {isAdmin && (
        <Modal
          open={adminModalOpen}
          onClose={() => setAdminModalOpen(false)}
          title={t.circulars.adminPanelTitle}
          description="Only entries with status Approved appear publicly."
        >
          <form onSubmit={(e) => void handleCreateCircular(e)} className="space-y-4">
            <Field
              label="Select from verified/curated source (optional)"
              htmlFor="circ-pick-src"
              hint="Auto-fills source name, URL, organization, and job type."
            >
              <Select
                id="circ-pick-src"
                value={selectedSourceId}
                onChange={(e) => handlePickSource(e.target.value)}
              >
                <option value="">— Choose a source or enter manually —</option>
                {availableSources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nameEn}
                    {s.verificationStatus === 'to_verify' ? ' (to verify)' : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Job title *" htmlFor="circ-title">
              <Input
                id="circ-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={FIELD_LIMITS.CIRCULAR_TITLE_MAX}
                required
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Organization *" htmlFor="circ-org">
                <Input
                  id="circ-org"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  maxLength={FIELD_LIMITS.CIRCULAR_ORG_MAX}
                  required
                />
              </Field>
              <Field label="Category" htmlFor="circ-cat">
                <Input
                  id="circ-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  maxLength={FIELD_LIMITS.CIRCULAR_CATEGORY_MAX}
                />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Type" htmlFor="circ-type">
                <Select
                  id="circ-type"
                  value={jobType}
                  onChange={(e) => setJobType(e.target.value as JobType)}
                >
                  {JOB_TYPES.map((jt) => (
                    <option key={jt} value={jt}>
                      {jt}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Status" htmlFor="circ-status">
                <Select
                  id="circ-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CircularStatus)}
                >
                  <option value="pending">pending</option>
                  <option value="approved">approved</option>
                  <option value="rejected">rejected</option>
                  <option value="expired">expired</option>
                  <option value="archived">archived</option>
                </Select>
              </Field>
              <Field label="Location" htmlFor="circ-loc">
                <Input
                  id="circ-loc"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  maxLength={FIELD_LIMITS.CIRCULAR_LOCATION_MAX}
                />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Source name *" htmlFor="circ-src-name">
                <Input
                  id="circ-src-name"
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  maxLength={FIELD_LIMITS.CIRCULAR_SOURCE_NAME_MAX}
                  required
                />
              </Field>
              <Field label="Source URL (https://) *" htmlFor="circ-src-url">
                <Input
                  id="circ-src-url"
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://..."
                  required
                />
              </Field>
            </div>
            <Field label={`Deadline (${timezone}) *`} htmlFor="circ-deadline">
              <Input
                id="circ-deadline"
                type="datetime-local"
                value={deadlineStr}
                onChange={(e) => setDeadlineStr(e.target.value)}
                required
              />
            </Field>
            <Field label="Summary" htmlFor="circ-summary">
              <Textarea
                id="circ-summary"
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                maxLength={FIELD_LIMITS.CIRCULAR_SUMMARY_MAX}
              />
            </Field>
            {formError && (
              <p role="alert" className="rounded-full border border-[#DCE6EF] px-4 py-2 text-[13px] font-semibold text-[#102A43] dark:border-[#1B3350] dark:text-[#29B6F6]">
                {formError}
              </p>
            )}
            <div className="flex justify-end gap-2.5">
              <Button variant="secondary" onClick={() => setAdminModalOpen(false)}>
                {t.common.cancel}
              </Button>
              <Button type="submit" variant="lime" disabled={saving}>
                {saving ? t.common.loading : t.common.save}
              </Button>
            </div>
          </form>
        </Modal>
      )}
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
