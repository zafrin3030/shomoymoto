import React, { useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ArrowRight, CheckSquare, Plus } from 'lucide-react';
import { useAuth, usePreferences, useToast } from '../../app/providers';
import { listEvents, listExpenses, listTasks, setTaskStatus } from '../../lib/firestoreApi';
import {
  formatDateTimeInZone,
  formatRelativeCountdown,
  formatTimeInZone,
  getDateKeyInZone,
  getTimeOfDayGreetingKey,
} from '../../lib/timezone';
import type { CalendarEventRecord, ExpenseRecord, TaskRecord } from '../../types/models';
import { Button, ConfirmModal, EmptyState, SkeletonRows } from '../../components/ui/Primitives';
import {
  MiniCalendarCard,
  PageHeader,
  StatTile,
  SurfaceCard,
  TodayRingCard,
  WeeklyBarChart,
  type SimpleWeekBar,
} from '../../components/ui/PageSystem';
import {
  AnimatedCheck,
  AnimatedLineChartCard,
  CategoryBubbleCluster,
  type BubbleItem,
  type LineChartSeries,
} from '../../components/ui/Motion';
import { DashboardAiCard } from '../../components/ai/AiAssistant';
import { MobilePlanableDashboard } from '../../components/dashboard/MobilePlanableDashboard';
import { cleanTaskCategory } from '../../lib/taskCategoryHelpers';
import { AnnouncementBell } from '../../components/announcements/AnnouncementBell';

export function DashboardPage() {
  const { t, language, timezone } = usePreferences();
  const { account, user } = useAuth();
  const { pushToast } = useToast();
  const outletCtx = useOutletContext<{ openAi?: () => void } | null>();
  const isBn = language === 'bn';

  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [events, setEvents] = useState<CalendarEventRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date());

  const [calYear, setCalYear] = useState(() => new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth());
  const [selectedDay, setSelectedDay] = useState(() => new Date().getDate());
  const [completeTarget, setCompleteTarget] = useState<TaskRecord | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [taskPage, eventList, expenseList] = await Promise.all([
          listTasks({ includeDeleted: false, pageSize: 100 }),
          listEvents(false),
          listExpenses(200).catch(() => [] as ExpenseRecord[]),
        ]);
        if (!active) return;
        setTasks(taskPage.items);
        setEvents(eventList);
        setExpenses(expenseList);
      } catch (err) {
        if (active) setError(isBn ? 'তথ্য লোড করা যায়নি। আবার চেষ্টা করুন।' : 'Could not load your data. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const todayKey = useMemo(() => getDateKeyInZone(now, timezone), [now, timezone]);

  const monthExpenseBdt = useMemo(() => {
    const monthPrefix = `${todayKey.slice(0, 7)}-`;
    return expenses.reduce((sum, item) => {
      if (item.date.startsWith(monthPrefix) && Number.isFinite(item.amountBdt)) {
        return sum + item.amountBdt;
      }
      return sum;
    }, 0);
  }, [expenses, todayKey]);

  const { todayTasks, doneTodayCount, upcomingDeadlines, totalDoneCount } = useMemo(() => {
    const todayList = tasks
      .filter((task) => {
        if (!task.dueAt) return false;
        return getDateKeyInZone(task.dueAt.toDate(), timezone) === todayKey;
      })
      .sort((a, b) => {
        if (a.status === 'completed' && b.status !== 'completed') return 1;
        if (a.status !== 'completed' && b.status === 'completed') return -1;
        return (a.dueAt?.toMillis?.() ?? 0) - (b.dueAt?.toMillis?.() ?? 0);
      });

    const completedToday = tasks.filter((task) => {
      if (task.status !== 'completed') return false;
      const doneDate = task.completedAt?.toDate?.() ?? task.dueAt?.toDate?.();
      return doneDate ? getDateKeyInZone(doneDate, timezone) === todayKey : false;
    }).length;

    const upcoming = tasks
      .filter((task) => task.status !== 'completed')
      .sort((a, b) => (a.dueAt?.toMillis?.() ?? 0) - (b.dueAt?.toMillis?.() ?? 0))
      .slice(0, 5);

    const allDone = tasks.filter((task) => task.status === 'completed').length;

    return {
      todayTasks: todayList,
      doneTodayCount: completedToday,
      upcomingDeadlines: upcoming,
      totalDoneCount: allDone,
    };
  }, [tasks, timezone, todayKey]);

  const mainChecklist = todayTasks.length > 0 ? todayTasks : upcomingDeadlines;
  const ringDone =
    todayTasks.length > 0
      ? todayTasks.filter((tItem) => tItem.status === 'completed').length
      : totalDoneCount;
  const ringTotal = todayTasks.length > 0 ? todayTasks.length : tasks.length;

  const dotDays = useMemo(() => {
    const set = new Set<number>();
    for (const tk of tasks) {
      if (tk.status === 'completed' || !tk.dueAt) continue;
      const d = tk.dueAt.toDate();
      if (d.getFullYear() === calYear && d.getMonth() === calMonth) set.add(d.getDate());
    }
    for (const ev of events) {
      if (!ev.startAt) continue;
      const d = ev.startAt.toDate();
      if (d.getFullYear() === calYear && d.getMonth() === calMonth) set.add(d.getDate());
    }
    return set;
  }, [tasks, events, calYear, calMonth]);

  const weeklyBars: SimpleWeekBar[] = useMemo(() => {
    const dayMs = 24 * 60 * 60 * 1000;
    const bars: SimpleWeekBar[] = [];
    for (let i = 0; i < 7; i += 1) {
      const day = new Date(now.getTime() + i * dayMs);
      const key = getDateKeyInZone(day, timezone);
      const label = new Intl.DateTimeFormat(isBn ? 'bn-BD' : 'en-US', {
        timeZone: timezone,
        weekday: 'short',
      }).format(day);
      const count =
        tasks.filter(
          (tk) => tk.dueAt && getDateKeyInZone(tk.dueAt.toDate(), timezone) === key,
        ).length +
        events.filter(
          (ev) => ev.startAt && getDateKeyInZone(ev.startAt.toDate(), timezone) === key,
        ).length;
      bars.push({ label, count, highlight: key === todayKey });
    }
    return bars;
  }, [tasks, events, now, timezone, isBn, todayKey]);

  const lineSeries: LineChartSeries[] = useMemo(() => {
    const dayMs = 24 * 60 * 60 * 1000;
    const weekPoints = weeklyBars.map((b) => ({ label: b.label, value: b.count }));
    const weekTotal = weeklyBars.reduce((s, b) => s + b.count, 0);

    const completedRatio = tasks.length > 0 ? Math.round((totalDoneCount / tasks.length) * 100) : 0;

    const todayPoints = [
      { label: '09', value: 0 },
      { label: '12', value: Math.max(0, Math.round(doneTodayCount * 0.4)) },
      { label: '15', value: Math.max(0, Math.round(doneTodayCount * 0.7)) },
      { label: '18', value: doneTodayCount },
      { label: '21', value: todayTasks.length },
    ];

    const monthPoints = [3, 2, 1, 0].map((w) => {
      const start = now.getTime() - (w + 1) * 7 * dayMs;
      const end = now.getTime() - w * 7 * dayMs;
      const val =
        tasks.filter((tk) => {
          const ms = tk.dueAt?.toMillis?.() ?? 0;
          return ms >= start && ms < end;
        }).length +
        events.filter((ev) => {
          const ms = ev.startAt?.toMillis?.() ?? 0;
          return ms >= start && ms < end;
        }).length;
      return { label: `W${4 - w}`, value: val };
    });

    return [
      {
        id: 'week',
        label: isBn ? 'সপ্তাহ' : 'Week',
        total: weekTotal,
        delta: `${completedRatio}% ${isBn ? 'সম্পন্ন' : 'done'}`,
        points: weekPoints,
      },
      {
        id: 'today',
        label: isBn ? 'আজ' : 'Today',
        total: todayTasks.length,
        delta: `${doneTodayCount} ${isBn ? 'শেষ' : 'completed'}`,
        points: todayPoints,
      },
      {
        id: 'month',
        label: isBn ? 'মাস' : 'Month',
        total: tasks.length + events.length,
        delta: `${events.length} ${isBn ? 'ইভেন্ট' : 'events'}`,
        points: monthPoints,
      },
    ];
  }, [weeklyBars, tasks, events, totalDoneCount, doneTodayCount, todayTasks.length, now, isBn]);

  const categoryBubbles: BubbleItem[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tk of tasks) {
      const key = cleanTaskCategory(tk.category);
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const total = Math.max(1, sorted.reduce((s, [, c]) => s + c, 0));
    const tones: BubbleItem['tone'][] = ['lime', 'green', 'neutral', 'neutral'];
    if (sorted.length === 0) {
      return [
        { label: isBn ? 'টাস্ক' : 'Tasks', count: 0, pct: 0, tone: 'lime' },
        { label: isBn ? 'ইভেন্ট' : 'Events', count: events.length, pct: events.length > 0 ? 100 : 0, tone: 'green' },
      ];
    }
    return sorted.map(([label, count], idx) => ({
      label,
      count,
      pct: Math.round((count / total) * 100),
      tone: tones[idx] ?? 'neutral',
    }));
  }, [tasks, events.length, isBn]);

  const handleToggleTask = (task: TaskRecord) => {
    if (task.status !== 'completed') { setCompleteTarget(task); return; }
    void doToggleTask(task);
  };
  const doToggleTask = async (task: TaskRecord) => {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    setTasks((prev) =>
      prev.map((item) => (item.id === task.id ? { ...item, status: nextStatus } : item)),
    );
    try {
      await setTaskStatus(task.id, task.title, nextStatus);
      pushToast(
        nextStatus === 'completed'
          ? isBn
            ? 'টাস্ক সম্পন্ন হয়েছে।'
            : 'Task marked done.'
          : isBn
            ? 'টাস্ক পুনরায় খোলা হয়েছে।'
            : 'Task reopened.',
        'success',
      );
    } catch {
      setTasks((prev) =>
        prev.map((item) => (item.id === task.id ? { ...item, status: task.status } : item)),
      );
      pushToast(
        isBn ? 'স্ট্যাটাস আপডেট করা যায়নি।' : 'Could not update task status.',
        'error',
      );
    }
  };

  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const greetingKey = getTimeOfDayGreetingKey(now, timezone);
  const greetingText =
    greetingKey === 'morning'
      ? t.dashboard.greetingMorning
      : greetingKey === 'afternoon'
        ? t.dashboard.greetingAfternoon
        : t.dashboard.greetingEvening;
  const firstName = (account?.displayName || user?.displayName || 'there').split(' ')[0];
  const isCurrentMonth = calYear === now.getFullYear() && calMonth === now.getMonth();

  const mobileTasks = mainChecklist.map((task) => {
    const dueDate = task.dueAt?.toDate?.();
    return {
      id: task.id,
      title: task.title,
      meta: task.category ? `${task.category} · ${task.priority}` : task.priority,
      dueLabel: dueDate ? formatTimeInZone(dueDate, timezone, language) : undefined,
      done: task.status === 'completed',
      category: task.category,
    };
  });
  const pendingTodayCount = tasks.filter((item) => item.status !== 'completed').length;
  const shortDate = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(now);

  return (
    <div>
      {/* Mobile / Installed PWA App Layout (Planable Phone 2 + Phone 3 style) */}
      <MobilePlanableDashboard
        greeting={`${greetingText}, ${firstName}`}
        userName={firstName}
        shortDateLabel={shortDate}
        dateSubtitle={formatDateTimeInZone(now, timezone, language)}
        appTitle={isBn ? 'অ্যাক্টিভিটি প্ল্যানার' : 'Activity Planner'}
        newTaskLabel={t.dashboard.newTask}
        newTaskTo="/app/tasks"
        pendingCount={pendingTodayCount}
        ringHeadline={loading ? '—' : `${ringDone} / ${ringTotal}`}
        ringDone={ringDone}
        ringTotal={ringTotal}
        ringCaption={
          todayTasks.length > 0
            ? isBn
              ? 'আজকের কাজের অগ্রগতি'
              : 'Tasks completed today'
            : isBn
              ? 'মোট সম্পন্ন কাজ'
              : 'Overall tasks completed'
        }
        nextItem={upcomingDeadlines[0]?.title}
        chips={categoryBubbles.slice(0, 3).map((b) => b.label.slice(0, 1).toUpperCase())}
        doneCount={loading ? '—' : doneTodayCount}
        secondaryMetricLabel={isBn ? 'আসন্ন ডেডলাইন' : 'Deadlines'}
        secondaryMetricValue={loading ? '—' : upcomingDeadlines.length}
        tasks={mobileTasks}
        tasksTo="/app/tasks"
        tasksPendingTo="/app/tasks?filter=upcoming"
        tasksDoneTo="/app/tasks?filter=done"
        academicTo="/app/academic"
        careerTo="/app/career"
        expensesTo="/app/expenses"
        calendarTo="/app/calendar"
        notificationsTo="/app/notifications"
        announcementAction={<AnnouncementBell />}
        loading={loading}
        emptyTitle={t.tasks.emptyTitle}
        emptyDescription={t.dashboard.noDeadlines}
        onToggleTask={(taskId) => {
          const found = mainChecklist.find((item) => item.id === taskId);
          if (found) handleToggleTask(found);
        }}
        onOpenAi={outletCtx?.openAi}
        calYear={calYear}
        calMonth={calMonth}
        onPrevMonth={handlePrevMonth}
        onNextMonth={handleNextMonth}
        todayDay={isCurrentMonth ? now.getDate() : undefined}
        dotDays={dotDays}
        selectedDay={selectedDay}
        onSelectDay={setSelectedDay}
      />

      {/* Desktop Organised Web Dashboard Layout */}
      <div className="hidden space-y-6 md:block">
      <PageHeader
        title={`${greetingText}, ${firstName}`}
        subtitle={formatDateTimeInZone(now, timezone, language)}
        action={
          <div className="flex items-center gap-2.5">
            <AnnouncementBell />
            <Link to="/app/tasks">
              <Button variant="lime">
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t.dashboard.newTask}
              </Button>
            </Link>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-[28px] border border-[#DCE6EF] bg-[#FFFFFF] px-6 py-4 text-[16px] text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]"
        >
          {error}
        </div>
      )}

      {/* Row of 4 Stats (staggered fade+rise + count-up) */}
      <section aria-label="Summary stats" className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6">
        <StatTile
          delay={0}
          label={isBn ? 'আজকের কাজ' : 'Today tasks'}
          value={loading ? '—' : todayTasks.length}
          to="/app/tasks?filter=today"
          ariaLabel={isBn ? 'আজকের কাজসমূহ দেখুন' : 'View today tasks'}
        />
        <StatTile
          delay={60}
          altWave
          label={isBn ? 'সম্পন্ন' : 'Done'}
          value={loading ? '—' : doneTodayCount}
          tone="done"
          to="/app/tasks?filter=done"
          ariaLabel={isBn ? 'সম্পন্ন কাজসমূহ দেখুন' : 'View finished tasks'}
        />
        <StatTile
          delay={120}
          label={isBn ? 'আসন্ন ডেডলাইন' : 'Upcoming deadlines'}
          value={loading ? '—' : upcomingDeadlines.length}
          to="/app/calendar"
          ariaLabel={isBn ? 'ক্যালেন্ডার ও ডেডলাইন দেখুন' : 'View calendar and deadlines'}
        />
        <StatTile
          delay={180}
          altWave
          label={isBn ? 'মাসিক খরচ' : 'Month expense'}
          value={`৳${monthExpenseBdt.toLocaleString()}`}
          hint={isBn ? 'এই মাস · হিসাব ও ক্যালকুলেটর' : 'This month · Expenses'}
          to="/app/expenses"
          ariaLabel={isBn ? 'খরচ ও ক্যালকুলেটর খুলুন' : 'Open expenses and calculator'}
        />
      </section>

      {/* Main 2fr / Side 1fr */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          {/* Today's Tasks checklist */}
          <SurfaceCard padding="p-6" style={{ animationDelay: '100ms' }} className="sm-rise-in">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-[18px] leading-[24px] font-semibold">
                {todayTasks.length > 0
                  ? isBn
                    ? 'আজকের কাজ'
                    : "Today's Tasks"
                  : isBn
                    ? 'পরবর্তী কাজসমূহ'
                    : 'Next Tasks'}
              </h2>
              <Link
                to="/app/tasks"
                className="sm-nav-item inline-flex items-center gap-2 text-[13px] font-semibold text-[#5B7186] hover:text-[#102A43] dark:text-[#9FB3C8] dark:hover:text-[#FFFFFF]"
              >
                {t.dashboard.viewAll}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-6">
              {loading ? (
                <SkeletonRows count={4} />
              ) : mainChecklist.length === 0 ? (
                <EmptyState
                  icon={CheckSquare}
                  title={t.tasks.emptyTitle}
                  description={t.dashboard.noDeadlines}
                  action={
                    <Link to="/app/tasks">
                      <Button variant="lime" size="sm">
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        {t.tasks.createBtn}
                      </Button>
                    </Link>
                  }
                />
              ) : (
                <ul className="divide-y divide-[#DCE6EF] dark:divide-[#1B3350]">
                  {mainChecklist.map((task, idx) => {
                    const done = task.status === 'completed';
                    const dueDate = task.dueAt?.toDate?.();
                    return (
                      <li
                        key={task.id}
                        style={{ animationDelay: `${idx * 45}ms` }}
                        className="sm-rise-in py-4 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-h-[48px] items-center justify-between gap-4">
                          <button
                            type="button"
                            onClick={() => handleToggleTask(task)}
                            aria-label={
                              done
                                ? isBn
                                  ? 'অসম্পন্ন হিসেবে চিহ্নিত করুন'
                                  : 'Mark as pending'
                                : isBn
                                  ? 'সম্পন্ন হিসেবে চিহ্নিত করুন'
                                  : 'Mark as done'
                            }
                            className="flex min-w-0 flex-1 items-center gap-4 text-left"
                          >
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all duration-200 ${
                                done
                                  ? 'scale-105 border-[#C5D6E6] bg-brand-gradient text-[#FFFFFF] dark:border-[#29B6F6]'
                                  : 'border-[#C5D6E6] text-transparent dark:border-white/25'
                              }`}
                            >
                              <AnimatedCheck checked={done} />
                            </span>
                            <div className="min-w-0">
                              <p
                                className={`truncate text-[16px] font-semibold transition-opacity duration-200 ${
                                  done ? 'line-through opacity-55' : ''
                                }`}
                              >
                                {task.title}
                              </p>
                              <p className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                                {task.category ? `${task.category} · ${task.priority}` : task.priority}
                              </p>
                            </div>
                          </button>
                          {dueDate && (
                            <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[#5B7186] dark:text-[#9FB3C8]">
                              {formatTimeInZone(dueDate, timezone, language)}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </SurfaceCard>

          {/* Animated line chart card (Fitonist inspired) */}
          <AnimatedLineChartCard
            title={isBn ? 'কার্যক্রম ও গতি' : 'Activity Trend'}
            subtitle={isBn ? 'সময় অনুযায়ী টাস্ক ও ইভেন্টের প্রবণতা' : 'Scheduled tasks and events trend'}
            seriesList={lineSeries}
            defaultSeriesId="week"
            to="/app/tasks"
            actionLabel={isBn ? 'টাস্ক দেখুন' : 'View tasks'}
          />
        </div>

        {/* Side: Sole lime TodayRingCard + Upcoming Deadlines + MiniCalendarCard */}
        <div className="space-y-6">
          <TodayRingCard
            label={isBn ? 'আজ' : 'Today'}
            headline={loading ? '—' : `${ringDone} / ${ringTotal}`}
            done={ringDone}
            total={ringTotal}
            caption={
              todayTasks.length > 0
                ? isBn
                  ? 'আজকের কাজের অগ্রগতি'
                  : 'Tasks completed today'
                : isBn
                  ? 'মোট সম্পন্ন কাজ'
                  : 'Overall tasks completed'
            }
            nextItem={upcomingDeadlines[0]?.title}
            chips={categoryBubbles.slice(0, 3).map((b) => b.label.slice(0, 1).toUpperCase())}
            to="/app/tasks?filter=today"
          />

          <DashboardAiCard onOpen={outletCtx?.openAi} />

          <SurfaceCard padding="p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-[18px] leading-[24px] font-semibold">
                {t.dashboard.upcomingDeadlines}
              </h2>
              <Link
                to="/app/calendar"
                className="sm-nav-item inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1565C0] hover:underline dark:text-[#29B6F6]"
              >
                <span>{isBn ? 'সব দেখুন' : 'View all'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            {loading ? (
              <div className="mt-4">
                <SkeletonRows count={2} />
              </div>
            ) : upcomingDeadlines.length === 0 ? (
              <p className="mt-4 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                {t.dashboard.noDeadlines}
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[#DCE6EF] dark:divide-[#1B3350]">
                {upcomingDeadlines.slice(0, 4).map((task) => {
                  const dueDate = task.dueAt.toDate();
                  return (
                    <li
                      key={task.id}
                      className="py-4 first:pt-0 last:pb-0"
                    >
                      <Link
                        to="/app/calendar"
                        className="group flex items-center justify-between gap-4 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5]"
                      >
                        <span className="truncate text-[16px] font-normal transition-colors group-hover:text-[#1E88E5] dark:group-hover:text-[#29B6F6]">
                          {task.title}
                        </span>
                        <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[#1565C0] dark:text-[#29B6F6]">
                          {formatRelativeCountdown(dueDate, now, language)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </SurfaceCard>

          <MiniCalendarCard
            year={calYear}
            month={calMonth}
            onPrevMonth={handlePrevMonth}
            onNextMonth={handleNextMonth}
            todayDay={isCurrentMonth ? now.getDate() : undefined}
            dotDays={dotDays}
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            locale={language}
            calendarTo="/app/calendar"
          />
        </div>
      </section>

      {/* Organised bottom row: Weekly Activity bars + Floating Category Bubbles */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_1fr]">
        <WeeklyBarChart
          title={isBn ? 'আগামী ৭ দিনের ব্যস্ততা' : 'Next 7 days'}
          subtitle={isBn ? 'টাস্ক ও ক্যালেন্ডার ইভেন্টের সংখ্যা' : 'Tasks and calendar events scheduled'}
          bars={weeklyBars}
          to="/app/tasks"
          actionLabel={isBn ? 'টাস্ক দেখুন' : 'View tasks'}
        />
        <CategoryBubbleCluster
          title={isBn ? 'ক্যাটাগরি বিভাজন' : 'Focus Areas'}
          subtitle={isBn ? 'কাজের অনুপাত' : 'Share of tasks by category'}
          items={categoryBubbles}
          to="/app/tasks"
          actionLabel={isBn ? 'টাস্ক দেখুন' : 'View tasks'}
        />
      </section>
      </div>
      <ConfirmModal open={Boolean(completeTarget)} onClose={() => setCompleteTarget(null)}
        onConfirm={() => { if (completeTarget) void doToggleTask(completeTarget); setCompleteTarget(null); }}
        title={isBn ? 'আপনি কি নিশ্চিত?' : 'Are you sure?'}
        description={isBn ? `"${completeTarget?.title ?? ''}" কাজটি সম্পন্ন হিসেবে চিহ্নিত করবেন?` : `Mark "${completeTarget?.title ?? ''}" as completed?`}
        confirmLabel={isBn ? 'হ্যাঁ' : 'Yes'} cancelLabel={isBn ? 'না' : 'No'} tone="primary" />
    </div>
  );
}
