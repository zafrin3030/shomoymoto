import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Check, Clock } from 'lucide-react';
import { usePreferences, useToast } from '../../app/providers';
import {
  listNotifications,
  listTasks,
  markNotificationRead,
  snoozeNotification,
} from '../../lib/firestoreApi';
import { computeReminderSchedule } from '../../lib/reminders';
import { formatDateTimeInZone } from '../../lib/timezone';
import type { NotificationRecord, TaskRecord } from '../../types/models';
import { Button, EmptyState, SkeletonRows } from '../../components/ui/Primitives';
import { PwaSettingsCard } from '../../components/pwa/PwaInstallExperience';
import { AlarmSettingsCard } from '../../lib/alarms';

export function NotificationsPage() {
  const { t, language, timezone } = usePreferences();
  const { pushToast } = useToast();

  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [notifs, taskPage] = await Promise.all([
        listNotifications(),
        listTasks({ includeDeleted: false, pageSize: 50 }),
      ]);
      setNotifications(notifs);
      setTasks(taskPage.items);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not load reminders.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Deterministic preview of SRS §4.18 reminder schedule for active tasks
  const scheduledPreview = useMemo(() => {
    const nowMs = Date.now();
    return tasks
      .filter((task) => task.status !== 'completed' && !task.isDeleted && task.dueAt.toMillis() > nowMs)
      .flatMap((task) => {
        const created = task.createdAt?.toDate?.() ?? new Date();
        const slots = computeReminderSchedule({
          itemId: task.id,
          createdAt: created,
          dueAt: task.dueAt.toDate(),
          timezone,
          status: task.status,
          isDeleted: task.isDeleted,
          maxSlots: 4,
        }).filter((slot) => slot.triggerAt.getTime() > nowMs);
        return slots.slice(0, 2).map((slot) => ({
          ...slot,
          taskTitle: task.title,
          dueAt: task.dueAt.toDate(),
        }));
      })
      .sort((a, b) => a.triggerAt.getTime() - b.triggerAt.getTime())
      .slice(0, 12);
  }, [tasks, timezone]);

  const handleToggleRead = async (n: NotificationRecord) => {
    try {
      await markNotificationRead(n.id, !n.read);
      setNotifications((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, read: !n.read } : item)),
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleSnooze = async (n: NotificationRecord) => {
    const until = new Date(Date.now() + 60 * 60 * 1000);
    try {
      await snoozeNotification(n.id, until);
      pushToast('Snoozed for 1 hour.', 'success');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Snooze failed.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[28px] leading-[36px] font-extrabold tracking-tight">{t.nav.notifications}</h1>
        <p className="mt-2 text-[16px] leading-[1.55] text-[#5B7186] dark:text-[#9FB3C8]">
          {language === 'bn'
            ? `আপনার ইন-অ্যাপ সতর্কবার্তা ও আসন্ন রিমাইন্ডার সূচি (${timezone})।`
            : `Your recent alerts and upcoming reminder schedule (${timezone}).`}
        </p>
      </div>

      <PwaSettingsCard />
      <AlarmSettingsCard />

      <section className="space-y-4">
        <h2 className="text-[18px] font-semibold tracking-tight">
          {language === 'bn' ? 'সাম্প্রতিক অ্যালার্ট' : 'Delivered alerts'}
        </h2>
        {loading ? (
          <SkeletonRows count={3} />
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={language === 'bn' ? 'এখনো কোনো অ্যালার্ট আসেনি' : 'No delivered notifications yet'}
            description={
              language === 'bn'
                ? 'অ্যাপ খোলা থাকলে ইন-অ্যাপ রিমাইন্ডার এখানে দেখা যাবে। Google Calendar সংযুক্ত থাকলে ব্রাউজার বন্ধ থাকলেও পপআপ ও ইমেইল অ্যালার্ট পাবেন।'
                : 'In-app reminders appear here whenever you open সময়মতো. Connect Google Calendar to also receive popup and email reminders when your browser is closed.'
            }
          />
        ) : (
          <ul className="surface-card divide-y divide-[#DCE6EF] overflow-hidden border border-[#DCE6EF] bg-[#FFFFFF] dark:divide-[#1B3350] dark:border-[#1B3350] dark:bg-[#0C1B2E]">
            {notifications.map((n) => (
              <li
                key={n.id}
                className={`flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center ${
                  n.read ? 'opacity-65' : ''
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold">{n.title}</p>
                  <p className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-400">{n.body}</p>
                  <p className="mt-1 font-mono text-xs tabular-nums text-neutral-500">
                    {n.createdAt?.toDate ? formatDateTimeInZone(n.createdAt.toDate(), timezone, language) : ''}
                    {n.snoozedUntil?.toDate
                      ? ` · Snoozed until ${formatDateTimeInZone(n.snoozedUntil.toDate(), timezone, language)}`
                      : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => void handleSnooze(n)}>
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Snooze 1h
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void handleToggleRead(n)}>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    {n.read ? 'Unread' : 'Mark read'}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-[18px] font-semibold tracking-tight">
            {language === 'bn' ? 'আসন্ন রিমাইন্ডার সূচি' : 'Upcoming reminder schedule'}
          </h2>
          <p className="mt-2 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
            {language === 'bn'
              ? 'ডেডলাইনের ৪৮ ঘণ্টা আগে, প্রতি ৬ ঘণ্টায় এবং ডেডলাইনের দিনে প্রতি ৩ ঘণ্টায় সতর্কবার্তা।'
              : '48h before deadline, every 6h leading up, and every 3h on deadline day.'}
          </p>
        </div>
        {scheduledPreview.length === 0 ? (
          <div className="surface-card border border-[#DCE6EF] bg-[#FFFFFF] p-6 text-[13px] text-[#5B7186] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#9FB3C8]">
            {language === 'bn'
              ? 'সক্রিয় টাস্কের জন্য কোনো আসন্ন রিমাইন্ডার নেই। ভবিষ্যৎ ডেডলাইনসহ নতুন টাস্ক যোগ করুন।'
              : 'No upcoming reminder slots for active tasks. Add a task with a future deadline to see its plan.'}
          </div>
        ) : (
          <div className="surface-card overflow-x-auto border border-[#DCE6EF] bg-[#FFFFFF] dark:border-[#1B3350] dark:bg-[#0C1B2E]">
            <table className="w-full min-w-[480px] text-left text-[13px]">
              <thead className="border-b border-[#DCE6EF] text-[#5B7186] dark:border-[#1B3350] dark:text-[#9FB3C8]">
                <tr>
                  <th className="px-6 py-4 font-semibold">{language === 'bn' ? 'টাস্ক' : 'Task'}</th>
                  <th className="px-6 py-4 font-semibold">{language === 'bn' ? 'ধরন' : 'Cadence'}</th>
                  <th className="px-6 py-4 font-semibold">
                    {language === 'bn' ? `সময় (${timezone})` : `Scheduled alert (${timezone})`}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE6EF] dark:divide-[#1B3350]">
                {scheduledPreview.map((slot) => (
                  <tr key={slot.idempotencyKey}>
                    <td className="px-6 py-4 font-semibold">{slot.taskTitle}</td>
                    <td className="px-6 py-4 capitalize text-[#5B7186] dark:text-[#9FB3C8]">
                      {slot.cadence.replace(/_/g, ' ')}
                    </td>
                    <td className="px-6 py-4 tabular-nums">
                      {formatDateTimeInZone(slot.triggerAt, timezone, language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
