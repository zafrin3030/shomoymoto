import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  AlarmClock,
  BellOff,
  Check,
  CheckSquare,
  Edit3,
  PenLine,
  Plus,
  Sparkles,
  ChevronDown,
  Minus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useAuth, usePreferences, useToast } from '../../app/providers';
import {
  ReminderOptionsSelector,
  formatReminderOffsetLabel,
  normalizeLeadMinutes,
  useAlarms,
} from '../../lib/alarms';
import {
  clearTaskCategory,
  createTask,
  listTasks,
  setGoogleCalendarConnectionState,
  setTaskStatus,
  softDeleteTask,
  updateTask,
} from '../../lib/firestoreApi';
import {
  authorizeGoogleCalendar,
  CalendarIntegrationError,
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  hasActiveCalendarToken,
  markGoogleCalendarEventCompleted,
  updateGoogleCalendarEvent,
} from '../../lib/googleCalendar';
import { GoogleCalendarConsentModal } from '../../components/ui/GoogleCalendarConsentModal';
import {
  formatDateTimeInZone,
  formatRelativeCountdown,
  fromDateTimeLocalInZone,
  toDateTimeLocalValue,
} from '../../lib/timezone';
import { FIELD_LIMITS, validateTaskInput } from '../../lib/validation';
import type { TaskPriority, TaskRecord, TaskStatus } from '../../types/models';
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
import { PageHeader, SegmentedTabs, SurfaceCard } from '../../components/ui/PageSystem';
import { AnimatedCheck } from '../../components/ui/Motion';
import { getDateKeyInZone } from '../../lib/timezone';
import {
  cleanTaskCategory,
  getUserTaskCategoryChips,
  normalizeTaskCategoryKey,
} from '../../lib/taskCategoryHelpers';

type StatusFilter = 'all' | 'today' | 'upcoming' | 'done';

export function TasksPage() {
  const { t, language, timezone } = usePreferences();
  const { account, refreshUserData } = useAuth();
  const { pushToast } = useToast();
  const {
    defaultReminderLeads,
    getAlarmsByPrefix,
    upsertAlarms,
    removeAlarmsByPrefix,
    toggleAlarmsByPrefix,
    primeAudio,
  } = useAlarms();

  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const [searchParams] = useSearchParams();
  const filterParam = searchParams.get('filter');

  const initialStatusFilter: StatusFilter =
    filterParam === 'done'
      ? 'done'
      : filterParam === 'today'
        ? 'today'
        : filterParam === 'upcoming' || filterParam === 'pending'
          ? 'upcoming'
          : 'all';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialStatusFilter);

  useEffect(() => {
    if (filterParam === 'done') setStatusFilter('done');
    else if (filterParam === 'today') setStatusFilter('today');
    else if (filterParam === 'upcoming' || filterParam === 'pending') setStatusFilter('upcoming');
  }, [filterParam]);

  const [selectedCategory, setSelectedCategory] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [sortBy, setSortBy] = useState<'due' | 'priority' | 'updated'>('due');

  const [modalOpen, setModalOpen] = useState(false);
  const [chooserOpen, setChooserOpen] = useState(false);
  const { openAi } = useOutletContext<{ openAi?: () => void }>() ?? {};
  const [editing, setEditing] = useState<TaskRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<TaskRecord | null>(null);
  const [completeTarget, setCompleteTarget] = useState<TaskRecord | null>(null);
  const [completing, setCompleting] = useState(false);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [removeCategoryTarget, setRemoveCategoryTarget] = useState<string | null>(null);
  const [removingCategory, setRemovingCategory] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Controlled form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('pending');
  const [dueAtStr, setDueAtStr] = useState('');
  const [startAtStr, setStartAtStr] = useState('');
  const [syncToGcal, setSyncToGcal] = useState(false);
  const [alarmEnabled, setAlarmEnabled] = useState(false);
  const [alarmLeads, setAlarmLeads] = useState<number[]>(() => defaultReminderLeads);

  // First-time / re-auth Google Calendar consent modal state
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentLoading, setConsentLoading] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<{
    dueDate: Date;
    startDate: Date | null;
  } | null>(null);

  const fetchInitial = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const page = await listTasks({ includeDeleted: false, pageSize: 25 });
      setTasks(page.items);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchInitial();
  }, [fetchInitial]);

  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await listTasks({ includeDeleted: false, pageSize: 25, cursor });
      setTasks((prev) => [...prev, ...page.items]);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load more tasks.', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const openCreateModal = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setCategory('');
    setPriority('medium');
    setStatus('pending');
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    setDueAtStr(toDateTimeLocalValue(tomorrow, timezone));
    setStartAtStr('');
    setSyncToGcal(Boolean(account?.googleCalendarConnected));
    setAlarmEnabled(false);
    setAlarmLeads(defaultReminderLeads);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (task: TaskRecord) => {
    setEditing(task);
    setTitle(task.title);
    setDescription(task.description);
    setCategory(task.category || '');
    setPriority(task.priority);
    setStatus(task.status);
    setDueAtStr(toDateTimeLocalValue(task.dueAt.toDate(), timezone));
    setStartAtStr(task.startAt ? toDateTimeLocalValue(task.startAt.toDate(), timezone) : '');
    setSyncToGcal(Boolean(task.googleCalendarEventId || task.googleCalendarSyncEnabled));
    const taskAlarms = getAlarmsByPrefix(`task:${task.id}`);
    setAlarmEnabled(taskAlarms.some((a) => a.enabled));
    setAlarmLeads(
      taskAlarms.length > 0
        ? normalizeLeadMinutes(taskAlarms.map((a) => a.leadMinutes))
        : defaultReminderLeads,
    );
    setFormError('');
    setModalOpen(true);
  };

  const commitTaskSave = async (
    dueDate: Date,
    startDate: Date | null,
    attemptCalendarSync: boolean,
  ) => {
    setSaving(true);
    setFormError('');
    let calendarEventId: string | null = editing?.googleCalendarEventId ?? null;
    let calendarEnabled = false;
    let calendarNote = '';

    if (attemptCalendarSync && hasActiveCalendarToken()) {
      const eventStart = startDate ?? new Date(dueDate.getTime() - 30 * 60 * 1000);
      try {
        if (calendarEventId) {
          await updateGoogleCalendarEvent(calendarEventId, {
            title,
            description,
            startAt: dueDate,
            endAt: new Date(dueDate.getTime() + 30 * 60 * 1000),
            timezone,
            enableReminders: status !== 'completed',
            leadMinutes: alarmLeads,
          });
          calendarEnabled = true;
        } else {
          calendarEventId = await createGoogleCalendarEvent({
            title,
            description,
            startAt: dueDate.getTime() > eventStart.getTime() ? dueDate : eventStart,
            endAt: new Date(dueDate.getTime() + 30 * 60 * 1000),
            timezone,
            enableReminders: status !== 'completed',
            leadMinutes: alarmLeads,
          });
          calendarEnabled = true;
        }
      } catch (calErr) {
        if (calErr instanceof CalendarIntegrationError && calErr.code === 'not_found') {
          try {
            calendarEventId = await createGoogleCalendarEvent({
              title,
              description,
              startAt: dueDate,
              endAt: new Date(dueDate.getTime() + 30 * 60 * 1000),
              timezone,
              enableReminders: status !== 'completed',
              leadMinutes: alarmLeads,
            });
            calendarEnabled = true;
          } catch {
            calendarEventId = null;
            calendarNote = ' (Google Calendar sync failed; saved with in-app reminders only.)';
          }
        } else {
          calendarNote = ' (Google Calendar sync failed; saved with in-app reminders only.)';
        }
      }
    } else if (!attemptCalendarSync && editing?.googleCalendarEventId && hasActiveCalendarToken()) {
      await deleteGoogleCalendarEvent(editing.googleCalendarEventId).catch(() => {});
      calendarEventId = null;
    } else if (attemptCalendarSync && !hasActiveCalendarToken()) {
      calendarNote = ' (Saved with in-app reminders only — Google Calendar reminder was not enabled.)';
    }

    try {
      if (editing) {
        await updateTask(editing.id, {
          title,
          description,
          category: cleanTaskCategory(category),
          priority,
          status,
          timezone,
          startAt: startDate,
          dueAt: dueDate,
          googleCalendarEventId: calendarEventId,
          googleCalendarSyncEnabled: calendarEnabled,
        });
        if (alarmEnabled && status !== 'completed' && alarmLeads.length > 0) {
          removeAlarmsByPrefix(`task:${editing.id}`);
          const sourceType: 'exam' | 'task' = /exam|পরীক্ষা/i.test(`${category} ${title}`) ? 'exam' : 'task';
          const nowMs = Date.now();
          const alarmRecords = alarmLeads.map((lead) => ({
            id: `task:${editing.id}:${lead}`,
            sourceType,
            title: title.trim(),
            targetAtMs: dueDate.getTime(),
            leadMinutes: lead,
            triggerAtMs: dueDate.getTime() - lead * 60_000,
            enabled: true,
            createdAtMs: nowMs,
          }));
          upsertAlarms(alarmRecords);
        } else {
          removeAlarmsByPrefix(`task:${editing.id}`);
        }
        pushToast(
          calendarEnabled
            ? 'Task & Google Calendar reminder updated.'
            : `Task updated.${calendarNote}`,
          calendarEnabled ? 'success' : 'info',
        );
      } else {
        const createdId = await createTask({
          title,
          description,
          category: cleanTaskCategory(category),
          priority,
          status,
          timezone,
          startAt: startDate,
          dueAt: dueDate,
          googleCalendarEventId: calendarEventId,
          googleCalendarSyncEnabled: calendarEnabled,
        });
        if (alarmEnabled && status !== 'completed' && createdId && alarmLeads.length > 0) {
          removeAlarmsByPrefix(`task:${createdId}`);
          const sourceType: 'exam' | 'task' = /exam|পরীক্ষা/i.test(`${category} ${title}`) ? 'exam' : 'task';
          const nowMs = Date.now();
          const alarmRecords = alarmLeads.map((lead) => ({
            id: `task:${createdId}:${lead}`,
            sourceType,
            title: title.trim(),
            targetAtMs: dueDate.getTime(),
            leadMinutes: lead,
            triggerAtMs: dueDate.getTime() - lead * 60_000,
            enabled: true,
            createdAtMs: nowMs,
          }));
          upsertAlarms(alarmRecords);
        }
        pushToast(
          calendarEnabled
            ? 'Task saved with Google Calendar reminder (popup + email).'
            : `Task saved.${calendarNote}`,
          calendarEnabled ? 'success' : 'info',
        );
      }
      setModalOpen(false);
      setPendingDraft(null);
      await fetchInitial();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save task.');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateTaskInput({
      title,
      description,
      category,
      dueAt: dueAtStr,
    });
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    const dueDate = fromDateTimeLocalInZone(dueAtStr, timezone);
    const startDate = startAtStr ? fromDateTimeLocalInZone(startAtStr, timezone) : null;
    if (startDate && startDate.getTime() > dueDate.getTime()) {
      setFormError('Start time cannot be after the due date.');
      return;
    }

    // Ask permission ONLY on first connect or when access token expired/revoked
    if (syncToGcal && !hasActiveCalendarToken()) {
      setPendingDraft({ dueDate, startDate });
      setConsentOpen(true);
      return;
    }

    await commitTaskSave(dueDate, startDate, syncToGcal);
  };

  const handleConsentAllow = async () => {
    if (!pendingDraft) return;
    setConsentLoading(true);
    try {
      await authorizeGoogleCalendar({ forceConsent: !account?.googleCalendarConnected });
      await setGoogleCalendarConnectionState(true);
      await refreshUserData();
      setConsentOpen(false);
      await commitTaskSave(pendingDraft.dueDate, pendingDraft.startDate, true);
    } catch (err) {
      setConsentOpen(false);
      pushToast(
        err instanceof Error
          ? `${err.message} Saved with in-app reminders only.`
          : 'Google Calendar permission declined. Saved with in-app reminders only.',
        'info',
      );
      await commitTaskSave(pendingDraft.dueDate, pendingDraft.startDate, false);
    } finally {
      setConsentLoading(false);
    }
  };

  const handleConsentDecline = async () => {
    setConsentOpen(false);
    if (pendingDraft) {
      await commitTaskSave(pendingDraft.dueDate, pendingDraft.startDate, false);
    }
  };

  const handleToggleComplete = (task: TaskRecord) => {
    if (task.status !== 'completed') { setCompleteTarget(task); return; }
    void doToggleComplete(task);
  };

  const doToggleComplete = async (task: TaskRecord) => {
    const nextStatus: TaskStatus = task.status === 'completed' ? 'pending' : 'completed';
    try {
      await setTaskStatus(task.id, task.title, nextStatus);
      if (nextStatus === 'completed') {
        removeAlarmsByPrefix(`task:${task.id}`);
        if (task.googleCalendarEventId && hasActiveCalendarToken()) {
          await markGoogleCalendarEventCompleted(task.googleCalendarEventId, task.title).catch(() => {});
        }
      }
      pushToast(nextStatus === 'completed' ? 'Task completed.' : 'Task reopened.', 'success');
      await fetchInitial();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleToggleRowAlarm = (task: TaskRecord) => {
    const prefix = `task:${task.id}`;
    const existingList = getAlarmsByPrefix(prefix);
    if (existingList.length > 0) {
      const anyEnabled = existingList.some((a) => a.enabled);
      toggleAlarmsByPrefix(prefix);
      pushToast(
        anyEnabled
          ? isBn
            ? 'টাস্কের অ্যালার্ম বন্ধ করা হয়েছে।'
            : 'Task alarm paused.'
          : isBn
            ? 'টাস্কের অ্যালার্ম চালু হয়েছে।'
            : 'Task alarm enabled.',
        'info',
      );
      return;
    }
    const targetMs = task.dueAt.toMillis();
    const leads = defaultReminderLeads.length > 0 ? defaultReminderLeads : [30];
    upsertAlarms(
      leads.map((lead) => ({
        id: `${prefix}:${lead}`,
        sourceType: 'task' as const,
        title: task.title,
        targetAtMs: targetMs,
        leadMinutes: lead,
        triggerAtMs: targetMs - lead * 60_000,
        enabled: true,
        createdAtMs: Date.now(),
      })),
    );
    const summary = leads.map((l) => formatReminderOffsetLabel(l, isBn)).join(', ');
    pushToast(
      isBn
        ? `টাস্কের জন্য অ্যালার্ম চালু হয়েছে (${summary})।`
        : `Alarm set (${summary}).`,
      'success',
    );
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    let clearedRemote = false;
    try {
      if (deleteTarget.googleCalendarEventId && hasActiveCalendarToken()) {
        try {
          await deleteGoogleCalendarEvent(deleteTarget.googleCalendarEventId);
          clearedRemote = true;
        } catch (calErr) {
          if (calErr instanceof CalendarIntegrationError && calErr.code === 'not_found') {
            clearedRemote = true;
          }
        }
      }
      await softDeleteTask(deleteTarget.id, deleteTarget.title, clearedRemote);
      removeAlarmsByPrefix(`task:${deleteTarget.id}`);
      pushToast(
        deleteTarget.googleCalendarEventId && !clearedRemote
          ? 'Task moved to recycle bin. Reconnect Google Calendar in Settings to delete its calendar event.'
          : 'Task moved to recycle bin.',
        'info',
      );
      setDeleteTarget(null);
      await fetchInitial();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleRemoveCategory = async () => {
    if (!removeCategoryTarget) return;
    const key = normalizeTaskCategoryKey(removeCategoryTarget);
    const affected = tasks.filter((task) => normalizeTaskCategoryKey(task.category) === key);
    setRemovingCategory(true);
    try {
      await Promise.all(affected.map((task) => clearTaskCategory(task.id)));
      if (normalizeTaskCategoryKey(selectedCategory) === key) setSelectedCategory('');
      setRemoveCategoryTarget(null);
      pushToast(language === 'bn' ? 'ক্যাটাগরি সরানো হয়েছে।' : 'Category removed.', 'success');
      await fetchInitial();
    } catch {
      pushToast(language === 'bn' ? 'ক্যাটাগরি সরানো যায়নি। আবার চেষ্টা করুন।' : 'Could not remove the category. Please try again.', 'error');
    } finally { setRemovingCategory(false); }
  };

  const userCategoryChips = useMemo(() => getUserTaskCategoryChips(tasks, 12), [tasks]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const catFilterKey = normalizeTaskCategoryKey(selectedCategory);
    const priorityRank: Record<TaskPriority, number> = {
      urgent: 4,
      high: 3,
      medium: 2,
      low: 1,
    };

    const todayKey = getDateKeyInZone(new Date(), timezone);

    return tasks
      .filter((task) => {
        const taskDayKey = getDateKeyInZone(task.dueAt.toDate(), timezone);
        if (statusFilter === 'done' && task.status !== 'completed') return false;
        if (statusFilter === 'today' && (task.status === 'completed' || taskDayKey !== todayKey)) {
          return false;
        }
        if (statusFilter === 'upcoming' && (task.status === 'completed' || taskDayKey <= todayKey)) {
          return false;
        }
        if (catFilterKey && normalizeTaskCategoryKey(task.category) !== catFilterKey) {
          return false;
        }
        if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
        if (
          q &&
          !task.title.toLowerCase().includes(q) &&
          !task.category.toLowerCase().includes(q) &&
          !task.description.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') return priorityRank[b.priority] - priorityRank[a.priority];
        if (sortBy === 'updated') return (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0);
        return a.dueAt.toMillis() - b.dueAt.toMillis();
      });
  }, [tasks, search, statusFilter, selectedCategory, priorityFilter, sortBy, timezone]);

  const now = new Date();
  const isBn = language === 'bn';

  const statusTabs: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: isBn ? 'সব' : 'All' },
    { id: 'today', label: isBn ? 'আজ' : 'Today' },
    { id: 'upcoming', label: isBn ? 'আসন্ন' : 'Upcoming' },
    { id: 'done', label: isBn ? 'সম্পন্ন' : 'Done' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.tasks.title}
        subtitle={t.tasks.subtitle}
        action={
          <Button variant="lime" onClick={() => setChooserOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.tasks.createBtn}
          </Button>
        }
      />

      {/* Primary Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <SegmentedTabs
          value={statusFilter}
          onChange={setStatusFilter}
          options={statusTabs}
          ariaLabel="Filter tasks"
        />

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
            className="w-auto min-w-[140px]"
          >
            <option value="all">{t.tasks.allPriorities}</option>
            <option value="urgent">{t.tasks.urgent}</option>
            <option value="high">{t.tasks.high}</option>
            <option value="medium">{t.tasks.medium}</option>
            <option value="low">{t.tasks.low}</option>
          </Select>
          <Select
            aria-label="Sort tasks"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'due' | 'priority' | 'updated')}
            className="w-auto min-w-[140px]"
          >
            <option value="due">Sort: Due date</option>
            <option value="priority">Sort: Priority</option>
            <option value="updated">Sort: Updated</option>
          </Select>
        </div>
      </div>

      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t.tasks.searchPlaceholder}
      />

      {userCategoryChips.length > 0 && (
        <div className="relative inline-block" aria-label={isBn ? 'ক্যাটাগরি ফিল্টার' : 'Category filter'}>
          <button type="button" onClick={() => setCategoryMenuOpen((v) => !v)} aria-haspopup="listbox" aria-expanded={categoryMenuOpen}
            className="flex min-h-[44px] items-center gap-2 rounded-full border border-[#DCE6EF] bg-[#FFFFFF] px-4 text-[14px] font-semibold text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]">
            {selectedCategory || (isBn ? 'সব ক্যাটাগরি' : 'All categories')}
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </button>
          {categoryMenuOpen && (
            <div role="listbox" className="absolute left-0 z-30 mt-2 min-w-[240px] rounded-[20px] border border-[#DCE6EF] bg-[#FFFFFF] p-2 shadow-lg dark:border-[#1B3350] dark:bg-[#0C1B2E]">
              <button type="button" role="option" aria-selected={!selectedCategory}
                onClick={() => { setSelectedCategory(''); setCategoryMenuOpen(false); }}
                className="flex w-full items-center rounded-full px-3.5 py-2.5 text-left text-[14px] font-semibold hover:bg-[#1E88E5]/8 dark:hover:bg-white/10">
                {isBn ? 'সব ক্যাটাগরি' : 'All categories'}
              </button>
              {userCategoryChips.map((chip) => (
                <div key={normalizeTaskCategoryKey(chip)} className="flex items-center gap-1">
                  <button type="button" role="option" aria-selected={normalizeTaskCategoryKey(selectedCategory) === normalizeTaskCategoryKey(chip)}
                    onClick={() => { setSelectedCategory(chip); setCategoryMenuOpen(false); }}
                    className="flex-1 rounded-full px-3.5 py-2.5 text-left text-[14px] font-semibold hover:bg-[#1E88E5]/8 dark:hover:bg-white/10">
                    {chip}
                  </button>
                  <button type="button" aria-label={isBn ? `${chip} ক্যাটাগরি সরান` : `Remove ${chip} category`}
                    title={isBn ? 'ক্যাটাগরি সরান' : 'Remove category'}
                    onClick={() => { setCategoryMenuOpen(false); setRemoveCategoryTarget(chip); }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#5B7186] hover:bg-red-50 hover:text-red-600 dark:text-[#9FB3C8] dark:hover:bg-white/10">
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-[28px] border border-[#DCE6EF] bg-[#FFFFFF] px-6 py-4 text-[16px] text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]">
          {error}
        </div>
      )}

      {/* Task List */}
      {loading ? (
        <SkeletonRows count={5} />
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title={t.tasks.emptyTitle}
          description={t.tasks.emptyDesc}
          action={
            <Button variant="lime" size="sm" onClick={() => setChooserOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t.tasks.createBtn}
            </Button>
          }
        />
      ) : (
        <SurfaceCard padding="p-0">
          <ul className="divide-y divide-[#DCE6EF] dark:divide-[#1B3350]">
            {filteredTasks.map((task, idx) => {
              const dueDate = task.dueAt.toDate();
              const isCompleted = task.status === 'completed';
              return (
                <li
                  key={task.id}
                  style={{ animationDelay: `${Math.min(idx, 10) * 45}ms` }}
                  className="sm-rise-in flex min-h-[64px] flex-col justify-between gap-4 px-6 py-4 transition-opacity duration-200 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <button
                      type="button"
                      onClick={() => void handleToggleComplete(task)}
                      aria-label={isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`}
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all duration-200 active:scale-90 ${
                        isCompleted
                          ? 'scale-105 border-[#C5D6E6] bg-brand-gradient text-[#FFFFFF] dark:border-[#29B6F6]'
                          : 'border-[#C5D6E6] text-transparent hover:border-[#1E88E5] dark:border-white/25 dark:hover:border-[#29B6F6]'
                      }`}
                    >
                      <AnimatedCheck checked={isCompleted} />
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`break-words text-[16px] leading-snug font-semibold transition-opacity duration-200 ${
                          isCompleted ? 'line-through opacity-55' : ''
                        }`}
                      >
                        {task.title}
                      </p>
                      {(task.category?.trim() || task.googleCalendarEventId) && (
                        <p className="mt-1 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                          {task.category?.trim()}
                          {task.category?.trim() && task.googleCalendarEventId ? ' · ' : ''}
                          {task.googleCalendarEventId && (
                            <span className="font-semibold text-[#0F7A46] dark:text-[#32D583]">
                              Google Calendar
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-2 pl-10 sm:w-auto sm:shrink-0 sm:justify-end sm:pl-0">
                    <span className="rounded-full border border-[#DCE6EF] px-4 py-1 text-[13px] font-semibold capitalize text-[#334E68] dark:border-[#1B3350] dark:text-white/80">
                      {task.priority}
                    </span>
                    <span
                      className={`whitespace-nowrap text-[13px] font-semibold tabular-nums ${
                        isCompleted
                          ? 'text-[#0F7A46] dark:text-[#32D583]'
                          : 'text-[#5B7186] dark:text-[#9FB3C8]'
                      }`}
                      title={formatDateTimeInZone(dueDate, timezone, language)}
                    >
                      {isCompleted
                        ? t.tasks.completed
                        : formatRelativeCountdown(dueDate, now, language)}
                    </span>

                    <div className="ml-auto flex shrink-0 items-center gap-1">
                      {!isCompleted && (() => {
                        const rowAlarms = getAlarmsByPrefix(`task:${task.id}`);
                        const hasOnAlarm = rowAlarms.some((a) => a.enabled);
                        return (
                          <button
                            type="button"
                            onClick={() => handleToggleRowAlarm(task)}
                            title={hasOnAlarm ? (isBn ? 'অ্যালার্ম বন্ধ করুন' : 'Turn off alarm') : (isBn ? 'অ্যালার্ম চালু করুন' : 'Turn on alarm')}
                            aria-label={hasOnAlarm ? `Turn off alarm for ${task.title}` : `Turn on alarm for ${task.title}`}
                            className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                              hasOnAlarm
                                ? 'bg-[#1E88E5]/15 text-[#1E88E5] dark:bg-[#29B6F6]/20 dark:text-[#29B6F6]'
                                : 'text-[#5B7186] hover:bg-[#1E88E5]/6 hover:text-[#102A43] dark:text-[#9FB3C8] dark:hover:bg-white/10 dark:hover:text-[#FFFFFF]'
                            }`}
                          >
                            {hasOnAlarm ? (
                              <AlarmClock className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <BellOff className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => void handleToggleComplete(task)}
                        title={isCompleted ? t.tasks.reopen : t.tasks.complete}
                        aria-label={isCompleted ? t.tasks.reopen : t.tasks.complete}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-[#5B7186] hover:bg-[#1E88E5]/6 hover:text-[#102A43] dark:text-[#9FB3C8] dark:hover:bg-white/10 dark:hover:text-[#FFFFFF]"
                      >
                        {isCompleted ? (
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(task)}
                        title={t.common.edit}
                        aria-label={`Edit ${task.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-[#5B7186] hover:bg-[#1E88E5]/6 hover:text-[#102A43] dark:text-[#9FB3C8] dark:hover:bg-white/10 dark:hover:text-[#FFFFFF]"
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(task)}
                        title={t.common.delete}
                        aria-label={`Delete ${task.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-[#5B7186] hover:bg-[#1E88E5]/6 hover:text-[#102A43] dark:text-[#9FB3C8] dark:hover:bg-white/10 dark:hover:text-[#FFFFFF]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {hasMore && (
            <div className="border-t border-[#DCE6EF] p-4 text-center dark:border-[#1B3350]">
              <Button variant="secondary" size="sm" onClick={() => void loadMore()} disabled={loadingMore}>
                {loadingMore ? t.common.loading : t.tasks.loadMore}
              </Button>
            </div>
          )}
        </SurfaceCard>
      )}

      <Modal
        open={chooserOpen}
        onClose={() => setChooserOpen(false)}
        title={language === 'bn' ? 'কীভাবে কাজ যোগ করবেন?' : 'How would you like to add this task?'}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => { setChooserOpen(false); openCreateModal(); }} className="rounded-[24px] border border-[#DCE6EF] bg-[#FFFFFF] p-5 text-left transition hover:border-[#1E88E5]/50 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
            <PenLine className="mb-3 h-7 w-7 text-[#1E88E5]" />
            <span className="block text-[17px] font-bold">{language === 'bn' ? 'নিজে যোগ করুন' : 'Add manually'}</span>
            <span className="mt-1 block text-sm opacity-70">{language === 'bn' ? 'নিজে সব তথ্য লিখে কাজ তৈরি করুন।' : 'Fill in the task details yourself.'}</span>
          </button>
          <button type="button" onClick={() => { setChooserOpen(false); openAi?.(); }} className="rounded-[24px] border border-transparent bg-brand-gradient p-5 text-left text-white transition hover:opacity-95">
            <Sparkles className="mb-3 h-7 w-7" />
            <span className="block text-[17px] font-bold">{language === 'bn' ? 'সহপাঠী AI দিয়ে' : 'Use Shohopathi AI'}</span>
            <span className="mt-1 block text-sm text-white/85">{language === 'bn' ? 'সহপাঠীকে বলুন, সে কাজটি তৈরি করে দেবে।' : 'Tell Shohopathi and it will prepare the task for you.'}</span>
          </button>
        </div>
      </Modal>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t.tasks.editTitle : t.tasks.newTitle}
        description={
          language === 'bn'
            ? `সময় ও তারিখ আপনার টাইমজোন (${timezone}) অনুযায়ী সংরক্ষিত হবে।`
            : `Dates and times follow your timezone (${timezone}).`
        }
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <Field label="Title *" htmlFor="task-title">
            <Input
              id="task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={FIELD_LIMITS.TASK_TITLE_MAX}
              required
            />
          </Field>

          <Field label="Description" htmlFor="task-desc">
            <Textarea
              id="task-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={FIELD_LIMITS.TASK_DESC_MAX}
            />
          </Field>

          <Field
            label={
              isBn
                ? 'ক্যাটাগরি (ঐচ্ছিক)'
                : 'Category (optional)'
            }
            htmlFor="task-cat"
            hint={
              isBn
                ? 'আপনার পছন্দমতো ক্যাটাগরি লিখুন।'
                : 'Enter category name.'
            }
          >
            <Input
              id="task-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              maxLength={FIELD_LIMITS.CATEGORY_MAX}
              placeholder={
                isBn
                  ? 'যেমন: পড়াশোনা, চাকরি, প্রজেক্ট'
                  : 'e.g. Study, Career, Project'
              }
            />
            {userCategoryChips.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {userCategoryChips.slice(0, 8).map((chip) => (
                  <button
                    key={normalizeTaskCategoryKey(chip)}
                    type="button"
                    onClick={() => setCategory(chip)}
                    className={`rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors ${
                      normalizeTaskCategoryKey(category) === normalizeTaskCategoryKey(chip)
                        ? 'border-transparent bg-brand-gradient text-[#FFFFFF]'
                        : 'border-[#DCE6EF] bg-[#F4F7FA] text-[#334E68] hover:border-[#1E88E5]/40 dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-white/85'
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Priority" htmlFor="task-priority">
              <Select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
              >
                <option value="low">{t.tasks.low}</option>
                <option value="medium">{t.tasks.medium}</option>
                <option value="high">{t.tasks.high}</option>
                <option value="urgent">{t.tasks.urgent}</option>
              </Select>
            </Field>
            <Field label="Status" htmlFor="task-status">
              <Select
                id="task-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
              >
                <option value="pending">{t.tasks.pending}</option>
                <option value="in_progress">{t.tasks.inProgress}</option>
                <option value="completed">{t.tasks.completed}</option>
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Start (optional)" htmlFor="task-start">
              <Input
                id="task-start"
                type="datetime-local"
                value={startAtStr}
                onChange={(e) => setStartAtStr(e.target.value)}
              />
            </Field>
            <Field label={`Due date (${timezone}) *`} htmlFor="task-due">
              <Input
                id="task-due"
                type="datetime-local"
                value={dueAtStr}
                onChange={(e) => setDueAtStr(e.target.value)}
                required
              />
            </Field>
          </div>

          {/* Loud Alarm Option */}
          <div className="rounded-[28px] border border-[#DCE6EF] p-4 dark:border-[#1B3350]">
            <div className="flex flex-col gap-3">
              <label className="flex items-start gap-2.5 text-[13px] font-semibold">
                <input
                  type="checkbox"
                  checked={alarmEnabled}
                  onChange={(e) => {
                    if (e.target.checked) {
                      primeAudio();
                      if (alarmLeads.length === 0) setAlarmLeads(defaultReminderLeads);
                    }
                    setAlarmEnabled(e.target.checked);
                  }}
                  className="mt-0.5 h-4 w-4 rounded accent-[#1E88E5]"
                />
                <span className="inline-flex items-center gap-1.5">
                  <AlarmClock className="h-4 w-4 shrink-0 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
                  {isBn
                    ? 'জোরে অ্যালার্ম চালু করুন (শব্দ + ভাইব্রেশন)'
                    : 'Turn on loud alarm (sound + vibration)'}
                </span>
              </label>

              {alarmEnabled && (
                <div className="w-full pl-0 sm:pl-6">
                  <ReminderOptionsSelector
                    selectedMinutes={alarmLeads}
                    onChange={setAlarmLeads}
                    isBn={isBn}
                  />
                </div>
              )}
            </div>
            <p className="mt-2 pl-6 text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
              {isBn
                ? 'অ্যাপ খোলা বা ইনস্টল থাকলে পুরো স্ক্রিন অ্যালার্ম বাজবে (ফোন সাইলেন্ট থাকলে শব্দ নাও বাজতে পারে)।'
                : 'Rings a full-screen alert while open or installed (silent mode may mute sound).'}
            </p>
          </div>

          <div className="rounded-[28px] border border-[#DCE6EF] p-4 dark:border-[#1B3350]">
            <label className="flex items-start gap-2.5 text-[13px] font-semibold">
              <input
                type="checkbox"
                checked={syncToGcal}
                onChange={(e) => setSyncToGcal(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#1E88E5]"
              />
              <span>
                {language === 'bn'
                  ? 'Google Calendar রিমাইন্ডার যুক্ত করুন (পপআপ + ইমেইল)'
                  : 'Add Google Calendar reminder (popup + email)'}
              </span>
            </label>
            <p className="mt-2 pl-6 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
              {language === 'bn'
                ? 'ব্রাউজার বন্ধ থাকলে Google Calendar অ্যাপ/ইমেইল সতর্কবার্তা পাঠাবে (সর্বোচ্চ ৫টি রিমাইন্ডার: ৪৮ঘ, ৬ঘ, ৩ঘ ও ৩০মি আগে)।'
                : 'Delivered by Google Calendar app & email even when browser is closed (max 5 reminders: 48h popup/email, 6h, 3h, 30m before).'}
              {editing?.googleCalendarEventId && (
                <>
                  {' '}
                  {language === 'bn'
                    ? 'সংরক্ষণে সংযুক্ত Google Calendar ইভেন্টও হালনাগাদ হবে।'
                    : 'Saving updates the linked Google Calendar event.'}
                </>
              )}
            </p>
          </div>

          {formError && (
            <p role="alert" className="rounded-full border border-[#DCE6EF] px-4 py-2 text-[13px] font-semibold text-[#102A43] dark:border-[#1B3350] dark:text-[#29B6F6]">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              {t.tasks.cancel}
            </Button>
            <Button type="submit" variant="lime" disabled={saving}>
              {saving ? t.common.loading : t.tasks.save}
            </Button>
          </div>
        </form>
      </Modal>

      <GoogleCalendarConsentModal
        open={consentOpen}
        onClose={() => void handleConsentDecline()}
        onAllow={() => void handleConsentAllow()}
        onDecline={() => void handleConsentDecline()}
        isReauth={Boolean(account?.googleCalendarConnected)}
        loading={consentLoading}
      />

      <ConfirmModal
        open={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        onConfirm={() => {
          if (!completeTarget) return;
          setCompleting(true);
          void doToggleComplete(completeTarget).finally(() => { setCompleting(false); setCompleteTarget(null); });
        }}
        title={isBn ? 'আপনি কি নিশ্চিত?' : 'Are you sure?'}
        description={isBn ? `"${completeTarget?.title ?? ''}" কাজটি সম্পন্ন হিসেবে চিহ্নিত করবেন?` : `Mark "${completeTarget?.title ?? ''}" as completed?`}
        confirmLabel={isBn ? 'হ্যাঁ' : 'Yes'}
        cancelLabel={isBn ? 'না' : 'No'}
        loading={completing}
        tone="primary"
      />
      <ConfirmModal
        open={Boolean(removeCategoryTarget)}
        onClose={() => setRemoveCategoryTarget(null)}
        onConfirm={() => void handleRemoveCategory()}
        title={isBn ? 'আপনি কি নিশ্চিত?' : 'Are you sure?'}
        description={isBn ? `"${removeCategoryTarget ?? ''}" ক্যাটাগরি আপনার সব কাজ থেকে সরানো হবে। কাজগুলো থাকবে।` : `Remove the "${removeCategoryTarget ?? ''}" category from all your tasks? The tasks will stay.`}
        confirmLabel={isBn ? 'হ্যাঁ, সরান' : 'Yes, remove'}
        cancelLabel={isBn ? 'না' : 'No'}
        loading={removingCategory}
      />
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title={t.tasks.deleteConfirmTitle}
        description={
          deleteTarget?.googleCalendarEventId
            ? `${t.tasks.deleteConfirmDesc} This will also delete the linked event from your Google Calendar.`
            : t.tasks.deleteConfirmDesc
        }
        confirmLabel={t.tasks.confirmDelete}
        cancelLabel={t.tasks.cancel}
        loading={deleting}
      />
    </div>
  );
}
