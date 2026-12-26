import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlarmClock, BellOff, ChevronLeft, ChevronRight, Edit3, MapPin, Plus, Trash2 } from 'lucide-react';
import { useAuth, usePreferences, useToast } from '../../app/providers';
import {
  ReminderOptionsSelector,
  cleanOptionalRoom,
  formatReminderOffsetLabel,
  normalizeLeadMinutes,
  useAlarms,
} from '../../lib/alarms';
import {
  createEvent,
  listEvents,
  listTasks,
  setGoogleCalendarConnectionState,
  softDeleteEvent,
  updateEvent,
} from '../../lib/firestoreApi';
import {
  authorizeGoogleCalendar,
  CalendarIntegrationError,
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  hasActiveCalendarToken,
  updateGoogleCalendarEvent,
} from '../../lib/googleCalendar';
import { GoogleCalendarConsentModal } from '../../components/ui/GoogleCalendarConsentModal';
import {
  formatTimeInZone,
  fromDateTimeLocalInZone,
  getDateKeyInZone,
  toDateTimeLocalValue,
} from '../../lib/timezone';
import { FIELD_LIMITS, validateEventInput } from '../../lib/validation';
import type { CalendarEventRecord, TaskRecord } from '../../types/models';
import {
  Button,
  ConfirmModal,
  Field,
  Input,
  Modal,
  Select,
  SkeletonRows,
  Textarea,
} from '../../components/ui/Primitives';
import { PageHeader, SegmentedTabs, SurfaceCard } from '../../components/ui/PageSystem';

type CalendarView = 'month' | 'week' | 'day';

interface CombinedItem {
  id: string;
  kind: 'event' | 'task';
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  location?: string;
  category: string;
  rawEvent?: CalendarEventRecord;
  rawTask?: TaskRecord;
}

export function CalendarPage() {
  const { t, language, timezone } = usePreferences();
  const isBn = language === 'bn';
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

  const [view, setView] = useState<CalendarView>('month');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [slideDir, setSlideDir] = useState<'left' | 'right'>('right');
  const [selectedKey, setSelectedKey] = useState(() => getDateKeyInZone(new Date(), timezone));

  const [events, setEvents] = useState<CalendarEventRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEventRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CalendarEventRecord | null>(null);
  const [detailItem, setDetailItem] = useState<CombinedItem | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState('Schedule');
  const [startStr, setStartStr] = useState('');
  const [endStr, setEndStr] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [syncToGcal, setSyncToGcal] = useState(false);
  const [alarmEnabled, setAlarmEnabled] = useState(false);
  const [alarmLeads, setAlarmLeads] = useState<number[]>(() => defaultReminderLeads);

  const [consentOpen, setConsentOpen] = useState(false);
  const [consentLoading, setConsentLoading] = useState(false);
  const [pendingRange, setPendingRange] = useState<{ startAt: Date; endAt: Date } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [evList, taskPage] = await Promise.all([
        listEvents(false),
        listTasks({ includeDeleted: false, pageSize: 100 }),
      ]);
      setEvents(evList);
      setTasks(taskPage.items);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load calendar.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const itemsByDay = useMemo(() => {
    const map = new Map<string, CombinedItem[]>();
    const pushItem = (dateKey: string, item: CombinedItem) => {
      const list = map.get(dateKey) ?? [];
      list.push(item);
      map.set(dateKey, list);
    };

    for (const ev of events) {
      const s = ev.startAt.toDate();
      const e = ev.endAt.toDate();
      pushItem(getDateKeyInZone(s, timezone), {
        id: ev.id,
        kind: 'event',
        title: ev.title,
        start: s,
        end: e,
        allDay: ev.allDay,
        location: ev.location,
        category: ev.category,
        rawEvent: ev,
      });
    }

    for (const tk of tasks) {
      const d = tk.dueAt.toDate();
      pushItem(getDateKeyInZone(d, timezone), {
        id: `task-${tk.id}`,
        kind: 'task',
        title: tk.title,
        start: d,
        end: d,
        category: tk.category,
        rawTask: tk,
      });
    }

    for (const [k, list] of map.entries()) {
      list.sort((a, b) => a.start.getTime() - b.start.getTime());
      map.set(k, list);
    }
    return map;
  }, [events, tasks, timezone]);

  const openCreateModal = (dayKey?: string) => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setLocation('');
    setCategory('Schedule');
    setAllDay(false);
    const base = dayKey ? fromDateTimeLocalInZone(`${dayKey}T10:00`, timezone) : new Date(Date.now() + 3600 * 1000);
    const end = new Date(base.getTime() + 60 * 60 * 1000);
    setStartStr(toDateTimeLocalValue(base, timezone));
    setEndStr(toDateTimeLocalValue(end, timezone));
    setSyncToGcal(Boolean(account?.googleCalendarConnected));
    setAlarmEnabled(false);
    setAlarmLeads(defaultReminderLeads);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (ev: CalendarEventRecord) => {
    setEditing(ev);
    setTitle(ev.title);
    setDescription(ev.description);
    setLocation(ev.location);
    setCategory(ev.category);
    setAllDay(ev.allDay);
    setStartStr(toDateTimeLocalValue(ev.startAt.toDate(), timezone));
    setEndStr(toDateTimeLocalValue(ev.endAt.toDate(), timezone));
    setSyncToGcal(Boolean(ev.googleCalendarEventId || ev.googleCalendarSyncEnabled));
    const eventAlarms = getAlarmsByPrefix(`event:${ev.id}`);
    setAlarmEnabled(eventAlarms.some((a) => a.enabled));
    setAlarmLeads(
      eventAlarms.length > 0
        ? normalizeLeadMinutes(eventAlarms.map((a) => a.leadMinutes))
        : defaultReminderLeads,
    );
    setFormError('');
    setModalOpen(true);
  };

  const commitEventSave = async (startAt: Date, endAt: Date, attemptSync: boolean) => {
    setSaving(true);
    let calendarEventId: string | null = editing?.googleCalendarEventId ?? null;
    let calendarEnabled = false;
    let note = '';

    if (attemptSync && hasActiveCalendarToken()) {
      try {
        if (calendarEventId) {
          await updateGoogleCalendarEvent(calendarEventId, {
            title,
            description,
            location,
            startAt,
            endAt,
            allDay,
            timezone,
            enableReminders: true,
            leadMinutes: alarmLeads,
          });
          calendarEnabled = true;
        } else {
          calendarEventId = await createGoogleCalendarEvent({
            title,
            description,
            location,
            startAt,
            endAt,
            allDay,
            timezone,
            enableReminders: true,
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
              location,
              startAt,
              endAt,
              allDay,
              timezone,
              enableReminders: true,
              leadMinutes: alarmLeads,
            });
            calendarEnabled = true;
          } catch {
            calendarEventId = null;
            note = ' (Google Calendar sync failed; saved in সময়মতো only.)';
          }
        } else {
          note = ' (Google Calendar sync failed; saved in সময়মতো only.)';
        }
      }
    } else if (!attemptSync && editing?.googleCalendarEventId && hasActiveCalendarToken()) {
      await deleteGoogleCalendarEvent(editing.googleCalendarEventId).catch(() => {});
      calendarEventId = null;
    } else if (attemptSync && !hasActiveCalendarToken()) {
      note = ' (Saved in সময়মতো only — Google Calendar reminder was not enabled.)';
    }

    try {
      if (editing) {
        await updateEvent(editing.id, {
          title,
          description,
          location,
          category,
          timezone,
          startAt,
          endAt,
          allDay,
          googleCalendarEventId: calendarEventId,
          googleCalendarSyncEnabled: calendarEnabled,
        });
        if (alarmEnabled && alarmLeads.length > 0) {
          removeAlarmsByPrefix(`event:${editing.id}`);
          const sourceType = /exam|পরীক্ষা/i.test(`${category} ${title}`) ? 'exam' : 'event';
          upsertAlarms(
            alarmLeads.map((lead) => ({
              id: `event:${editing.id}:${lead}`,
              sourceType,
              title: title.trim(),
              room: cleanOptionalRoom(location),
              targetAtMs: startAt.getTime(),
              leadMinutes: lead,
              triggerAtMs: startAt.getTime() - lead * 60_000,
              enabled: true,
              createdAtMs: Date.now(),
            })),
          );
        } else {
          removeAlarmsByPrefix(`event:${editing.id}`);
        }
        pushToast(
          calendarEnabled ? 'Event & Google Calendar updated.' : `Event updated.${note}`,
          calendarEnabled ? 'success' : 'info',
        );
      } else {
        const createdId = await createEvent({
          title,
          description,
          location,
          category,
          timezone,
          startAt,
          endAt,
          allDay,
          googleCalendarEventId: calendarEventId,
          googleCalendarSyncEnabled: calendarEnabled,
        });
        if (alarmEnabled && createdId && alarmLeads.length > 0) {
          removeAlarmsByPrefix(`event:${createdId}`);
          const sourceType = /exam|পরীক্ষা/i.test(`${category} ${title}`) ? 'exam' : 'event';
          upsertAlarms(
            alarmLeads.map((lead) => ({
              id: `event:${createdId}:${lead}`,
              sourceType,
              title: title.trim(),
              room: cleanOptionalRoom(location),
              targetAtMs: startAt.getTime(),
              leadMinutes: lead,
              triggerAtMs: startAt.getTime() - lead * 60_000,
              enabled: true,
              createdAtMs: Date.now(),
            })),
          );
        }
        pushToast(
          calendarEnabled
            ? 'Event saved with Google Calendar reminder.'
            : `Event created.${note}`,
          calendarEnabled ? 'success' : 'info',
        );
      }
      setModalOpen(false);
      setPendingRange(null);
      await loadData();
    } catch (saveErr) {
      setFormError(saveErr instanceof Error ? saveErr.message : 'Failed to save event.');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateEventInput({
      title,
      description,
      location,
      category,
      startAt: startStr,
      endAt: endStr,
    });
    if (err) {
      setFormError(err);
      return;
    }
    const startAt = fromDateTimeLocalInZone(startStr, timezone);
    const endAt = fromDateTimeLocalInZone(endStr, timezone);
    if (endAt.getTime() < startAt.getTime()) {
      setFormError('End time cannot be earlier than start time.');
      return;
    }
    if (syncToGcal && !hasActiveCalendarToken()) {
      setPendingRange({ startAt, endAt });
      setConsentOpen(true);
      return;
    }
    await commitEventSave(startAt, endAt, syncToGcal);
  };

  const handleConsentAllow = async () => {
    if (!pendingRange) return;
    setConsentLoading(true);
    try {
      await authorizeGoogleCalendar({ forceConsent: !account?.googleCalendarConnected });
      await setGoogleCalendarConnectionState(true);
      await refreshUserData();
      setConsentOpen(false);
      await commitEventSave(pendingRange.startAt, pendingRange.endAt, true);
    } catch (err) {
      setConsentOpen(false);
      pushToast(
        err instanceof Error
          ? `${err.message} Saved in সময়মতো only.`
          : 'Google Calendar permission declined. Saved in সময়মতো only.',
        'info',
      );
      await commitEventSave(pendingRange.startAt, pendingRange.endAt, false);
    } finally {
      setConsentLoading(false);
    }
  };

  const handleConsentDecline = async () => {
    setConsentOpen(false);
    if (pendingRange) {
      await commitEventSave(pendingRange.startAt, pendingRange.endAt, false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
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
      await softDeleteEvent(deleteTarget.id, deleteTarget.title, clearedRemote);
      removeAlarmsByPrefix(`event:${deleteTarget.id}`);
      pushToast(
        deleteTarget.googleCalendarEventId && !clearedRemote
          ? 'Event moved to bin. Reconnect Google Calendar in Settings to remove its remote copy.'
          : 'Event moved to recycle bin.',
        'info',
      );
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleToggleEventAlarm = (ev: CalendarEventRecord) => {
    const prefix = `event:${ev.id}`;
    const existingList = getAlarmsByPrefix(prefix);
    if (existingList.length > 0) {
      const anyEnabled = existingList.some((a) => a.enabled);
      toggleAlarmsByPrefix(prefix);
      pushToast(
        anyEnabled
          ? isBn
            ? 'ইভেন্টের অ্যালার্ম বন্ধ হয়েছে।'
            : 'Event alarm paused.'
          : isBn
            ? 'ইভেন্টের অ্যালার্ম চালু হয়েছে।'
            : 'Event alarm enabled.',
        'info',
      );
      return;
    }
    const startMs = ev.startAt.toMillis();
    const leads = defaultReminderLeads.length > 0 ? defaultReminderLeads : [30];
    const sourceType = /exam|পরীক্ষা/i.test(`${ev.category} ${ev.title}`) ? 'exam' : 'event';
    upsertAlarms(
      leads.map((lead) => ({
        id: `${prefix}:${lead}`,
        sourceType,
        title: ev.title,
        room: cleanOptionalRoom(ev.location),
        targetAtMs: startMs,
        leadMinutes: lead,
        triggerAtMs: startMs - lead * 60_000,
        enabled: true,
        createdAtMs: Date.now(),
      })),
    );
    const summary = leads.map((l) => formatReminderOffsetLabel(l, isBn)).join(', ');
    pushToast(
      isBn
        ? `ইভেন্টের জন্য অ্যালার্ম চালু হয়েছে (${summary})।`
        : `Alarm set (${summary}).`,
      'success',
    );
  };

  const shiftCursor = (dir: -1 | 1) => {
    setSlideDir(dir > 0 ? 'right' : 'left');
    const d = new Date(cursorDate);
    if (view === 'month') d.setMonth(d.getMonth() + dir);
    else if (view === 'week') d.setDate(d.getDate() + dir * 7);
    else d.setDate(d.getDate() + dir);
    setCursorDate(d);
    setSelectedKey(getDateKeyInZone(d, timezone));
  };

  const todayKey = getDateKeyInZone(new Date(), timezone);

  // Build month grid (always 6 weeks / 42 cells starting Sunday)
  const monthGrid = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const cells: Date[] = [];
    for (let i = 0; i < 42; i += 1) {
      cells.push(new Date(year, month, 1 - startOffset + i, 12, 0, 0));
    }
    return cells;
  }, [cursorDate]);

  const weekDays = useMemo(() => {
    const start = new Date(cursorDate);
    start.setDate(start.getDate() - start.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursorDate]);

  const headerLabel = new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-US', {
    month: 'long',
    year: 'numeric',
    ...(view === 'day' ? { day: 'numeric', weekday: 'short' } : {}),
  }).format(cursorDate);

  const selectedItems = itemsByDay.get(selectedKey) ?? [];
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.calendar.title}
        subtitle={`${t.calendar.subtitle} (${timezone})`}
        action={
          <Button variant="lime" onClick={() => openCreateModal(selectedKey)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.calendar.addEvent}
          </Button>
        }
      />

      {/* Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftCursor(-1)}
            aria-label="Previous period"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DCE6EF] hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:hover:bg-white/10"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setCursorDate(now);
              setSelectedKey(getDateKeyInZone(now, timezone));
            }}
            className="min-h-[40px] rounded-full border border-[#DCE6EF] px-4 py-2 text-[13px] font-semibold hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:hover:bg-white/10"
          >
            {t.calendar.today}
          </button>
          <button
            type="button"
            onClick={() => shiftCursor(1)}
            aria-label="Next period"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DCE6EF] hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:hover:bg-white/10"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <h2 className="ml-2 text-[18px] leading-[24px] font-semibold">{headerLabel}</h2>
        </div>

        <SegmentedTabs
          value={view}
          onChange={setView}
          ariaLabel="Calendar view"
          options={[
            { id: 'month', label: t.calendar.month },
            { id: 'week', label: t.calendar.week },
            { id: 'day', label: t.calendar.day },
          ]}
        />
      </div>

      {loading ? (
        <SkeletonRows count={5} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_1fr]">
          <div>
            {view === 'month' && (
              <SurfaceCard padding="p-6" className="overflow-hidden">
                <div className="grid grid-cols-7 gap-2 text-center text-[13px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                  {dayNames.map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>
                <div
                  key={`${cursorDate.getFullYear()}-${cursorDate.getMonth()}`}
                  className={`${
                    slideDir === 'right' ? 'sm-month-slide-right' : 'sm-month-slide-left'
                  } mt-4 grid grid-cols-7 gap-2`}
                >
                  {monthGrid.map((cell, idx) => {
                    const key = getDateKeyInZone(cell, timezone);
                    const inMonth = cell.getMonth() === cursorDate.getMonth();
                    const isToday = key === todayKey;
                    const isSelected = key === selectedKey;
                    const dayItems = itemsByDay.get(key) ?? [];
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedKey(key)}
                        style={{
                          transition:
                            'transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1), background-color 180ms ease',
                        }}
                        className={`relative flex min-h-[56px] flex-col items-center justify-center rounded-full text-[16px] font-semibold tabular-nums active:scale-90 sm:min-h-[64px] ${
                          isToday
                            ? 'sm-pop-in border border-[#DCE6EF] bg-brand-gradient text-[#FFFFFF] dark:border-transparent'
                            : isSelected
                              ? 'scale-105 border border-[#1E88E5] text-[#102A43] dark:border-white dark:text-[#FFFFFF]'
                              : 'text-[#102A43] hover:bg-[#1E88E5]/8 dark:text-[#FFFFFF] dark:hover:bg-white/10'
                        } ${!inMonth ? 'opacity-40' : ''}`}
                      >
                        <span>{cell.getDate()}</span>
                        {dayItems.length > 0 && (
                          <span
                            aria-hidden="true"
                            className={`sm-dot-pulse mt-1 h-1.5 w-1.5 rounded-full ${
                              isToday ? 'bg-[#FFFFFF]' : 'bg-[#1E88E5] dark:bg-[#29B6F6]'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </SurfaceCard>
            )}

            {view === 'week' && (
              <SurfaceCard padding="p-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-7">
                  {weekDays.map((day) => {
                    const key = getDateKeyInZone(day, timezone);
                    const list = itemsByDay.get(key) ?? [];
                    const isToday = key === todayKey;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedKey(key)}
                        className={`flex min-h-[120px] flex-col items-start rounded-[28px] border p-4 text-left transition-colors ${
                          selectedKey === key
                            ? 'border-[#1E88E5] dark:border-[#29B6F6]'
                            : 'border-[#DCE6EF] dark:border-[#1B3350]'
                        }`}
                      >
                        <span className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                          {dayNames[day.getDay()]}
                        </span>
                        <span
                          className={`mt-2 inline-flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums ${
                            isToday ? 'bg-brand-gradient text-[#FFFFFF]' : ''
                          }`}
                        >
                          {day.getDate()}
                        </span>
                        <span className="mt-2 text-[13px] font-semibold text-[#0F7A46] dark:text-[#32D583]">
                          {list.length} {list.length === 1 ? 'item' : 'items'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </SurfaceCard>
            )}

            {view === 'day' && (
              <SurfaceCard padding="p-6">
                <h3 className="text-[18px] leading-[24px] font-semibold">{selectedKey}</h3>
                {(itemsByDay.get(selectedKey) ?? []).length === 0 ? (
                  <p className="mt-4 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                    {t.calendar.noEvents}
                  </p>
                ) : (
                  <ul className="mt-4 divide-y divide-[#DCE6EF] dark:divide-[#1B3350]">
                    {(itemsByDay.get(selectedKey) ?? []).map((it) => (
                      <li
                        key={it.id}
                        className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"
                      >
                        <div>
                          <p className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                            {it.kind === 'event' ? 'Event' : 'Task'}
                            {it.category?.trim() ? ` · ${it.category.trim()}` : ''}
                          </p>
                          <p className="mt-1 text-[16px] font-semibold">{it.title}</p>
                          {cleanOptionalRoom(it.location) && (
                            <p className="mt-1 flex items-center gap-1 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                              {cleanOptionalRoom(it.location)}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[#5B7186] dark:text-[#9FB3C8]">
                          {it.allDay
                            ? t.calendar.allDay
                            : formatTimeInZone(it.start, timezone, language)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </SurfaceCard>
            )}
          </div>

          {/* Selected Day Details Panel */}
          <SurfaceCard padding="p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[13px] tabular-nums text-[#5B7186] dark:text-[#9FB3C8]">
                  {selectedKey}
                </p>
                <h3 className="mt-1 text-[18px] leading-[24px] font-semibold">Agenda</h3>
              </div>
              <Button variant="secondary" size="sm" onClick={() => openCreateModal(selectedKey)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add
              </Button>
            </div>

            <div className="mt-6">
              {selectedItems.length === 0 ? (
                <p className="rounded-[28px] border border-dashed border-[#DCE6EF] px-4 py-8 text-center text-[13px] text-[#5B7186] dark:border-[#1B3350] dark:text-[#9FB3C8]">
                  {t.calendar.noEvents}
                </p>
              ) : (
                <ul className="divide-y divide-[#DCE6EF] dark:divide-[#1B3350]">
                  {selectedItems.map((item) => (
                    <li key={item.id} className="py-4 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <button type="button" onClick={() => setDetailItem(item)} className="min-w-0 flex-1 text-left">
                          <p className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                            {item.kind === 'event' ? 'Event' : 'Task'} ·{' '}
                            {item.allDay
                              ? t.calendar.allDay
                              : formatTimeInZone(item.start, timezone, language)}
                          </p>
                          <p className="mt-1 break-words text-[16px] leading-snug font-semibold">{item.title}</p>
                          {cleanOptionalRoom(item.location) && (
                            <p className="mt-1 break-words text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                              {cleanOptionalRoom(item.location)}
                            </p>
                          )}
                        </button>
                        {item.rawEvent && (
                          <div className="flex shrink-0 items-center gap-1">
                            {(() => {
                              const evAlarms = getAlarmsByPrefix(`event:${item.rawEvent!.id}`);
                              const hasOn = evAlarms.some((a) => a.enabled);
                              return (
                                <button
                                  type="button"
                                  onClick={() => handleToggleEventAlarm(item.rawEvent!)}
                                  title={hasOn ? (isBn ? 'অ্যালার্ম বন্ধ' : 'Turn off alarm') : (isBn ? 'অ্যালার্ম চালু' : 'Turn on alarm')}
                                  aria-label={hasOn ? 'Turn off event alarm' : 'Turn on event alarm'}
                                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                                    hasOn
                                      ? 'bg-[#1E88E5]/15 text-[#1E88E5] dark:bg-[#29B6F6]/20 dark:text-[#29B6F6]'
                                      : 'text-[#5B7186] hover:bg-[#1E88E5]/6 dark:text-[#9FB3C8] dark:hover:bg-white/10'
                                  }`}
                                >
                                  {hasOn ? (
                                    <AlarmClock className="h-4 w-4" aria-hidden="true" />
                                  ) : (
                                    <BellOff className="h-4 w-4" aria-hidden="true" />
                                  )}
                                </button>
                              );
                            })()}
                            <button
                              type="button"
                              onClick={() => openEditModal(item.rawEvent!)}
                              aria-label="Edit event"
                              className="flex h-9 w-9 items-center justify-center rounded-full text-[#5B7186] hover:bg-[#1E88E5]/6 dark:text-[#9FB3C8] dark:hover:bg-white/10"
                            >
                              <Edit3 className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item.rawEvent!)}
                              aria-label="Delete event"
                              className="flex h-9 w-9 items-center justify-center rounded-full text-[#5B7186] hover:bg-[#1E88E5]/6 dark:text-[#9FB3C8] dark:hover:bg-white/10"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* Create / Edit Event Modal */}
      <Modal open={!!detailItem} onClose={() => setDetailItem(null)} title={detailItem?.kind === 'task' ? (isBn ? 'কাজের বিবরণ' : 'Task details') : (isBn ? 'ইভেন্টের বিবরণ' : 'Event details')}>
        {detailItem && (
          <div className="space-y-4">
            <p className="break-words text-[20px] font-bold leading-snug">{detailItem.title}</p>
            <div className="space-y-2 text-[15px]">
              <p><strong>{isBn ? 'তারিখ ও সময়:' : 'Date & time:'}</strong> {selectedKey} · {detailItem.allDay ? t.calendar.allDay : formatTimeInZone(detailItem.start, timezone, language)}</p>
              {detailItem.category && <p><strong>{isBn ? 'ধরন:' : 'Category:'}</strong> {detailItem.category}</p>}
              {cleanOptionalRoom(detailItem.location) && <p className="break-words"><strong>{isBn ? 'জায়গা:' : 'Location:'}</strong> {cleanOptionalRoom(detailItem.location)}</p>}
              {detailItem.rawEvent?.description && <p className="whitespace-pre-wrap break-words">{detailItem.rawEvent.description}</p>}
              {detailItem.rawTask?.description && <p className="whitespace-pre-wrap break-words">{detailItem.rawTask.description}</p>}
            </div>
            <Button onClick={() => setDetailItem(null)}>{isBn ? 'বন্ধ করুন' : 'Close'}</Button>
          </div>
        )}
      </Modal>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t.calendar.editEvent : t.calendar.addEvent}
        description={`Times are interpreted in ${timezone}.`}
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <Field label="Title *" htmlFor="ev-title">
            <Input
              id="ev-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={FIELD_LIMITS.EVENT_TITLE_MAX}
              required
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label={isBn ? 'রুম / স্থান (ঐচ্ছিক)' : `${t.calendar.location} / Room (optional)`}
              htmlFor="ev-loc"
            >
              <Input
                id="ev-loc"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={FIELD_LIMITS.EVENT_LOCATION_MAX}
                placeholder={isBn ? 'খালি রাখতে পারেন' : 'Optional — leave blank'}
              />
            </Field>
            <Field label="Category" htmlFor="ev-cat">
              <Select id="ev-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="Schedule">Schedule</option>
                <option value="Class">Class</option>
                <option value="Exam">Exam</option>
                <option value="Interview">Interview</option>
                <option value="Personal">Personal</option>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={`${t.calendar.startAt} *`} htmlFor="ev-start">
              <Input
                id="ev-start"
                type="datetime-local"
                value={startStr}
                onChange={(e) => setStartStr(e.target.value)}
                required
              />
            </Field>
            <Field label={`${t.calendar.endAt} *`} htmlFor="ev-end">
              <Input
                id="ev-end"
                type="datetime-local"
                value={endStr}
                onChange={(e) => setEndStr(e.target.value)}
                required
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={allDay}
              onChange={(e) => setAllDay(e.target.checked)}
              className="h-4 w-4 rounded accent-[#1E88E5]"
            />
            {t.calendar.allDay}
          </label>
          <Field label="Notes" htmlFor="ev-desc">
            <Textarea
              id="ev-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={FIELD_LIMITS.EVENT_DESC_MAX}
            />
          </Field>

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
                ? 'ব্রাউজার বন্ধ থাকলে Google Calendar অ্যাপ ও ইমেইল সতর্কবার্তা পাঠাবে (সর্বোচ্চ ৫টি রিমাইন্ডার)।'
                : 'Delivered by Google Calendar app & email even when browser is closed (max 5 reminders per event).'}
            </p>
          </div>

          {formError && (
            <p role="alert" className="rounded-full border border-[#DCE6EF] px-4 py-2 text-[13px] font-semibold text-[#102A43] dark:border-[#1B3350] dark:text-[#29B6F6]">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="lime" disabled={saving}>
              {saving ? t.common.loading : t.common.save}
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
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title={t.calendar.deleteConfirmTitle}
        description={
          deleteTarget?.googleCalendarEventId
            ? `${t.calendar.deleteConfirmDesc} This will also delete the linked event from your Google Calendar.`
            : t.calendar.deleteConfirmDesc
        }
        confirmLabel={t.tasks.confirmDelete}
        cancelLabel={t.common.cancel}
      />
    </div>
  );
}
