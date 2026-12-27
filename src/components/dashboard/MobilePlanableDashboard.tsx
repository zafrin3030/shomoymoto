import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  Briefcase,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  Clock,
  Layers,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from 'lucide-react';
import { usePreferences } from '../../app/providers';
import {
  Button,
  ButtonArrowCircle,
  EmptyState,
  SkeletonRows,
} from '../ui/Primitives';
import { MiniCalendarCard } from '../ui/PageSystem';
import { TiltCard } from '../ui/Tilt3D';
import { AnimatedValue } from '../ui/Motion';
import { DashboardAiCard } from '../ai/AiAssistant';
import { PwaInstallButton } from '../pwa/PwaInstallExperience';

export interface MobilePlanableTaskItem {
  id: string;
  title: string;
  meta: string;
  dueLabel?: string;
  done: boolean;
  category?: string;
}

export interface MobilePlanableFocusCard {
  id: string;
  title: string;
  subtitle: string;
  pct: number;
  iconKey?: 'zap' | 'book' | 'briefcase' | 'layers';
  featured?: boolean;
  filterKey?: string;
  to?: string;
}

function FocusIcon({
  iconKey,
  featured,
}: {
  iconKey?: MobilePlanableFocusCard['iconKey'];
  featured?: boolean;
}) {
  const Icon =
    iconKey === 'book'
      ? BookOpen
      : iconKey === 'briefcase'
        ? Briefcase
        : iconKey === 'layers'
          ? Layers
          : Zap;

  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
        featured
          ? 'bg-[#050D1A]/85 text-[#FFFFFF]'
          : 'bg-[#1E88E5]/14 text-[#1565C0] dark:bg-[#29B6F6]/22 dark:text-[#29B6F6]'
      }`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

/**
 * Planable-style Mobile App Dashboard (shown on `< md` mobile & installed mobile PWA).
 * Aligns directly with the Planable Phone 2 + Phone 3 layout translated into সময়মতো's
 * blue–cyan theme (#1E88E5 → #29B6F6) for both dark and light modes.
 * Desktop (`>= md`) keeps the separate organised multi-column Web layout.
 */
export function MobilePlanableDashboard({
  greeting,
  userName,
  shortDateLabel,
  dateSubtitle,
  newTaskLabel,
  newTaskTo,
  onNewTask,
  pendingCount,
  ringDone,
  ringTotal,
  chips,
  focusCards,
  tasks,
  tasksTo,
  tasksPendingTo,
  tasksDoneTo,
  academicTo,
  careerTo,
  expensesTo,
  reportsTo,
  calendarTo,
  searchTo,
  notificationsTo,
  announcementAction,
  loading = false,
  emptyTitle,
  emptyDescription,
  onToggleTask,
  aiTo,
  onOpenAi,
  calYear,
  calMonth,
  onPrevMonth,
  onNextMonth,
  todayDay,
  dotDays,
  selectedDay,
  onSelectDay,
}: {
  greeting: string;
  userName?: string;
  shortDateLabel?: string;
  dateSubtitle: string;
  appTitle?: string;
  newTaskLabel: string;
  newTaskTo?: string;
  onNewTask?: () => void;
  pendingCount?: number;
  ringHeadline?: string;
  ringDone: number;
  ringTotal: number;
  ringCaption?: string;
  nextItem?: string;
  chips: string[];
  doneCount?: number | string;
  secondaryMetricLabel?: string;
  secondaryMetricValue?: number | string;
  focusCards?: MobilePlanableFocusCard[];
  tasks: MobilePlanableTaskItem[];
  tasksTo: string;
  tasksPendingTo?: string;
  tasksDoneTo?: string;
  academicTo?: string;
  careerTo?: string;
  expensesTo?: string;
  reportsTo?: string;
  calendarTo?: string;
  searchTo?: string;
  notificationsTo?: string;
  announcementAction?: React.ReactNode;
  loading?: boolean;
  emptyTitle: string;
  emptyDescription: string;
  onToggleTask: (id: string) => void;
  aiTo?: string;
  onOpenAi?: () => void;
  calYear: number;
  calMonth: number;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  todayDay?: number;
  dotDays: Set<number>;
  selectedDay?: number;
  onSelectDay?: (d: number) => void;
}) {
  const { language } = usePreferences();
  const isBn = language === 'bn';

  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'done'>('all');
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [sheetExpanded, setSheetExpanded] = useState(true);

  const safeTotal = Math.max(1, ringTotal);
  const pct = ringTotal === 0 ? 0 : Math.min(100, Math.round((ringDone / safeTotal) * 100));
  const pendingTotal =
    typeof pendingCount === 'number'
      ? pendingCount
      : tasks.filter((item) => !item.done).length;

  const displayName =
    userName ||
    greeting.split(',').slice(1).join(',').trim() ||
    (isBn ? 'বন্ধু' : 'there');
  const salutation = greeting.split(',')[0] || (isBn ? 'হ্যালো' : 'Hello');
  const avatarInitial = displayName.slice(0, 1).toUpperCase() || 'S';

  const compactDate =
    shortDateLabel ||
    new Intl.DateTimeFormat('en-GB').format(new Date());

  const resolvedCards: MobilePlanableFocusCard[] = useMemo(() => {
    if (focusCards && focusCards.length > 0) return focusCards.slice(0, 4);
    const totalCount = Math.max(1, tasks.length);
    const academic = tasks.filter((t) =>
      /acad|study|exam|পড়া|পরীক্ষা|porikkha/i.test(t.category || t.meta),
    );
    const career = tasks.filter((t) =>
      /career|job|bcs|govt|বিসিএস|চাকরি|chakri/i.test(t.category || t.meta),
    );
    const completed = tasks.filter((t) => t.done);
    const remaining = tasks.filter((t) => !t.done);

    return [
      {
        id: 'focus-main',
        title: tasks[0]?.title || (isBn ? 'আজকের প্রধান কাজ' : 'Priority Focus'),
        subtitle: isBn
          ? `${remaining.length}টি কাজ বাকি`
          : `${remaining.length} pending tasks`,
        pct,
        iconKey: 'zap',
        featured: true,
        filterKey: 'pending',
        to: tasksPendingTo || `${tasksTo}?filter=upcoming`,
      },
      {
        id: 'focus-acad',
        title: isBn ? 'একাডেমিক ও পরীক্ষা' : 'Academic & Exam Prep',
        subtitle: isBn ? `${academic.length}টি নির্ধারিত` : `${academic.length} scheduled`,
        pct: academic.length
          ? Math.round((academic.filter((t) => t.done).length / academic.length) * 100)
          : 40,
        iconKey: 'book',
        filterKey: 'all',
        to: academicTo || '/app/academic',
      },
      {
        id: 'focus-jobs',
        title: isBn ? 'চাকরি ও আবেদন' : 'Career & Job Track',
        subtitle: isBn ? `${career.length}টি সার্কুলার` : `${career.length} active`,
        pct: career.length
          ? Math.round((career.filter((t) => t.done).length / career.length) * 100)
          : 25,
        iconKey: 'briefcase',
        filterKey: 'all',
        to: careerTo || '/app/career',
      },
      {
        id: 'focus-done',
        title: isBn ? 'সম্পন্ন তালিকা' : 'Finished Today',
        subtitle: isBn
          ? `${completed.length}টি সম্পন্ন`
          : `${completed.length} of ${totalCount} done`,
        pct,
        iconKey: 'layers',
        filterKey: 'done',
        to: tasksDoneTo || `${tasksTo}?filter=done`,
      },
    ];
  }, [focusCards, tasks, pct, isBn, tasksTo, tasksPendingTo, tasksDoneTo, academicTo, careerTo]);

  const filteredTasks = useMemo(() => {
    if (filterMode === 'pending') return tasks.filter((t) => !t.done);
    if (filterMode === 'done') return tasks.filter((t) => t.done);
    return tasks;
  }, [tasks, filterMode]);

  const cycleFilter = () => {
    setFilterMode((prev) =>
      prev === 'all' ? 'pending' : prev === 'pending' ? 'done' : 'all',
    );
  };

  return (
    <div className="space-y-5 pb-8 md:hidden">
      {/* 1. Phone 2 Top Greeting Row (Avatar + "Hello, Name!" + Search / Bell / Install circles) */}
      <div className="sm-rise-in flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="bg-brand-gradient flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[15px] font-extrabold text-[#FFFFFF] shadow-[0_6px_16px_-4px_rgba(30,136,229,0.55)]">
            {avatarInitial}
          </span>
          <div className="min-w-0 leading-tight">
            <p className="text-[20px] leading-[26px] font-bold text-[#102A43] dark:text-[#FFFFFF]">
              {salutation},
            </p>
            <p className="truncate text-[26px] leading-[32px] font-extrabold text-[#102A43] dark:text-[#FFFFFF]">
              {displayName}!
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <PwaInstallButton compact variant="secondary" />
          {searchTo && (
            <Link
              to={searchTo}
              aria-label={isBn ? 'খুঁজুন' : 'Search'}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
          {announcementAction}
          {notificationsTo && (
            <Link
              to={notificationsTo}
              aria-label={isBn ? 'রিমাইন্ডার' : 'Notifications'}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      {/* 2. Phone 2 Big Bold Two-Line "Activity Planner" Title + Pending Underline Line */}
      <div className="sm-rise-in space-y-2">
        <h1 className="text-[20px] leading-[26px] font-extrabold tracking-tight text-[#102A43] dark:text-[#FFFFFF]">
          {isBn ? (
            <>
অ্যাক্টিভিটি প্ল্যানার
            </>
          ) : (
            <>
Activity Planner
            </>
          )}
        </h1>
        <p className="flex items-center gap-1.5 text-[13px] font-medium text-[#5B7186] dark:text-[#9FB3C8]">
          <Clock className="h-3.5 w-3.5 shrink-0 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
          <Link
            to={tasksPendingTo || `${tasksTo}?filter=upcoming`}
            className="group inline-flex items-center gap-1 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] rounded-sm"
          >
            <span>
              {isBn ? 'আজ আপনার ' : 'You have '}
              <span className="font-bold text-[#102A43] underline decoration-[#29B6F6] decoration-2 underline-offset-4 tabular-nums dark:text-[#FFFFFF]">
                {pendingTotal} {isBn ? 'টি বাকি' : 'pending'}
              </span>
              {isBn ? ' কাজ আছে' : ' tasks today'}
            </span>
          </Link>
        </p>
      </div>

      {/* 3. Phone 2 Action Row: Filter Circle + Date Pill + "+ Add Task" Pill */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={cycleFilter}
          aria-label={isBn ? 'ফিল্টার পরিবর্তন' : 'Cycle task filter'}
          title={
            filterMode === 'all'
              ? isBn
                ? 'সব কাজ'
                : 'All tasks'
              : filterMode === 'pending'
                ? isBn
                  ? 'বাকি কাজ'
                  : 'Pending only'
                : isBn
                  ? 'সম্পন্ন কাজ'
                  : 'Completed only'
          }
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors ${
            filterMode !== 'all'
              ? 'border-[#1E88E5] bg-[#1E88E5]/12 text-[#1565C0] dark:border-[#29B6F6] dark:bg-[#29B6F6]/18 dark:text-[#29B6F6]'
              : 'border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>

        {calendarTo ? (
          <Link
            to={calendarTo}
            className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border border-[#DCE6EF] bg-[#FFFFFF] pl-1.5 pr-3.5 text-[12.5px] font-semibold tabular-nums text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]"
          >
            <span className="bg-brand-gradient flex h-8 w-8 items-center justify-center rounded-full text-[#FFFFFF]">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span>{compactDate}</span>
          </Link>
        ) : (
          <span className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border border-[#DCE6EF] bg-[#FFFFFF] pl-1.5 pr-3.5 text-[12.5px] font-semibold tabular-nums text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]">
            <span className="bg-brand-gradient flex h-8 w-8 items-center justify-center rounded-full text-[#FFFFFF]">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span>{compactDate}</span>
          </span>
        )}

        {newTaskTo ? (
          <Link
            to={newTaskTo}
            className="sm-btn ml-auto flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-[#DCE6EF] bg-[#FFFFFF] px-4 text-[12.5px] font-bold whitespace-nowrap text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]"
          >
            <Plus className="h-3.5 w-3.5 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
            <span>{newTaskLabel}</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={onNewTask}
            className="sm-btn ml-auto flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-[#DCE6EF] bg-[#FFFFFF] px-4 text-[12.5px] font-bold whitespace-nowrap text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]"
          >
            <Plus className="h-3.5 w-3.5 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
            <span>{newTaskLabel}</span>
          </button>
        )}
      </div>

      {/* 4. Phone 2 Signature 2x2 Grid (Featured Blue-Cyan Gradient Card + 3 Navy/White Cards) */}
      <div className="grid grid-cols-2 gap-3.5">
        {resolvedCards.map((card, idx) => {
          const isFeatured = Boolean(card.featured) || idx === 0;
          const isSelected = selectedCardId === card.id;
          const cardContent = (
            <div
              className={`surface-card card-lift ${
                idx % 2 === 1 ? 'wave-card-alt' : ''
              } flex min-h-[154px] h-full flex-col justify-between p-4 text-left transition-transform duration-200 active:scale-[0.98] group cursor-pointer ${
                isFeatured
                  ? 'bg-brand-gradient border border-transparent text-[#FFFFFF] shadow-[0_14px_30px_-10px_rgba(30,136,229,0.52)]'
                  : `border ${
                      isSelected
                        ? 'border-[#1E88E5] dark:border-[#29B6F6]'
                        : 'border-[#DCE6EF] dark:border-[#1B3350]'
                    } bg-[#FFFFFF] text-[#102A43] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]`
              }`}
            >
              <div className="flex items-center justify-between">
                <FocusIcon iconKey={card.iconKey} featured={isFeatured} />
                <ArrowRight
                  className={`h-3.5 w-3.5 opacity-60 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 ${
                    isFeatured ? 'text-[#FFFFFF]' : 'text-[#1E88E5] dark:text-[#29B6F6]'
                  }`}
                  aria-hidden="true"
                />
              </div>

              <div className="mt-3 space-y-0.5">
                <p
                  className={`line-clamp-2 text-[15px] leading-[1.25] font-extrabold ${
                    isFeatured ? 'text-[#FFFFFF]' : 'text-[#102A43] dark:text-[#FFFFFF]'
                  }`}
                >
                  {card.title}
                </p>
                <p
                  className={`truncate text-[11.5px] font-medium ${
                    isFeatured ? 'text-[#FFFFFF]/82' : 'text-[#5B7186] dark:text-[#9FB3C8]'
                  }`}
                >
                  {card.subtitle}
                </p>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <div
                  className={`h-1.5 flex-1 overflow-hidden rounded-full ${
                    isFeatured ? 'bg-[#050D1A]/24' : 'bg-[#102A43]/10 dark:bg-white/10'
                  }`}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isFeatured ? 'bg-[#FFFFFF]' : 'bg-brand-gradient'
                    }`}
                    style={{ width: `${Math.max(8, Math.min(100, card.pct))}%` }}
                  />
                </div>
                <span
                  className={`text-[11px] font-extrabold tabular-nums ${
                    isFeatured ? 'text-[#FFFFFF]' : 'text-[#5B7186] dark:text-[#9FB3C8]'
                  }`}
                >
                  {card.pct}%
                </span>
              </div>
            </div>
          );

          if (card.to) {
            return (
              <Link
                key={card.id}
                to={card.to}
                aria-label={`${card.title} - ${card.subtitle}`}
                className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] rounded-[28px]"
              >
                {cardContent}
              </Link>
            );
          }

          return (
            <button
              key={card.id}
              type="button"
              onClick={() => {
                setSelectedCardId((cur) => (cur === card.id ? null : card.id));
                if (card.filterKey === 'done' || card.filterKey === 'pending' || card.filterKey === 'all') {
                  setFilterMode(card.filterKey as 'all' | 'pending' | 'done');
                }
              }}
              className="block w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] rounded-[28px]"
            >
              {cardContent}
            </button>
          );
        })}
      </div>

      {/* 5. Phone 3 Focus Progress Curvy Wave Card ("24/30" Chunky Striped Bar + Stacked Tasks Sheet) */}
      <div className="relative">
        <div className="scene-3d">
          <Link
            to={tasksDoneTo || `${tasksTo}?filter=done`}
            aria-label={`${isBn ? 'সম্পন্ন কাজ' : 'Finished tasks'}: ${ringDone}/${ringTotal}`}
            className="block group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] rounded-[28px] transition-transform duration-200 active:scale-[0.98]"
          >
            <TiltCard
              maxTilt={4}
              glare
              lift
              className="today-brand-card relative overflow-hidden px-5 pt-5 pb-7"
            >
              {/* Subtle pinched organic top & bottom wave curves matching Phone 3 card contour */}
              <svg
                aria-hidden="true"
                viewBox="0 0 360 32"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-x-0 top-0 h-5 w-full text-[#FFFFFF]/12"
              >
                <path d="M0,0 C90,20 270,20 360,0 Z" fill="currentColor" />
              </svg>
              <svg
                aria-hidden="true"
                viewBox="0 0 360 32"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-5 w-full text-[#050D1A]/12"
              >
                <path d="M0,32 C90,12 270,12 360,32 Z" fill="currentColor" />
              </svg>

              <div className="relative z-10 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#FFFFFF]/90">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {isBn ? 'সম্পন্ন কাজ' : 'Finished tasks'}
                  <ArrowRight className="h-3.5 w-3.5 text-[#FFFFFF]/70 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
                </span>
                <div className="flex items-center -space-x-1.5">
                  {chips.slice(0, 3).map((ch, idx) => (
                    <span
                      key={`${ch}-${idx}`}
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#23A3EF] text-[11px] font-extrabold ${
                        idx === 0
                          ? 'bg-[#FFFFFF] text-[#1565C0]'
                          : idx === 1
                            ? 'bg-[#050D1A] text-[#FFFFFF]'
                            : 'bg-[#E3F4FE] text-[#102A43]'
                      }`}
                    >
                      {ch}
                    </span>
                  ))}
                </div>
              </div>

              <div className="relative z-10 mt-3 flex items-baseline justify-between gap-3">
                <p className="font-extrabold tracking-tight tabular-nums text-[#FFFFFF]">
                  <span className="text-[42px] leading-none">
                    <AnimatedValue value={ringDone} />
                  </span>
                  <span className="text-[22px] font-bold text-[#FFFFFF]/72">/{ringTotal}</span>
                </p>
                <span className="text-[12.5px] font-bold tabular-nums text-[#FFFFFF]/90">
                  {pct}% {isBn ? 'লক্ষ্য' : 'done'}
                </span>
              </div>

              {/* Chunky Phone-3 Diagonal Striped Progress Track */}
              <div
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="relative z-10 mt-3.5 h-6 w-full overflow-hidden rounded-full bg-[#050D1A]/32 p-1"
              >
                <div
                  className="planable-stripes-fill h-full rounded-full transition-all duration-700"
                  style={{ width: `${ringTotal === 0 ? 0 : Math.max(8, pct)}%` }}
                />
              </div>
            </TiltCard>
          </Link>
        </div>

        {/* Center notched circular toggle overlapping between Wave Card and Tasks Sheet */}
        <div className="relative z-20 -mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => setSheetExpanded((v) => !v)}
            aria-label={sheetExpanded ? 'Collapse tasks sheet' : 'Expand tasks sheet'}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] shadow-md transition-transform active:scale-90 dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${sheetExpanded ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Stacked Frosted Goals/Tasks Sheet */}
        <div className="-mt-4 rounded-[30px] border border-[#DCE6EF] bg-[#FFFFFF]/92 px-4 pt-7 pb-4 shadow-[0_12px_32px_-16px_rgba(30,136,229,0.2)] backdrop-blur-md dark:border-[#1B3350] dark:bg-[#0E2038]/90">
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2">
              <h2 className="text-[16px] font-extrabold text-[#102A43] dark:text-[#FFFFFF]">
                {isBn ? 'আজকের কাজ' : 'Goals & Tasks'}{' '}
                <span className="text-[14px] font-semibold tabular-nums text-[#5B7186] dark:text-[#9FB3C8]">
                  ({filteredTasks.length})
                </span>
              </h2>
              {filterMode !== 'all' && (
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className="text-[11px] font-bold text-[#1565C0] underline dark:text-[#29B6F6]"
                >
                  {isBn ? 'রিসেট' : 'Reset'}
                </button>
              )}
            </div>

            <Link
              to={tasksTo}
              aria-label={isBn ? 'সব টাস্ক দেখুন' : 'View all tasks'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6EF] text-[#102A43] dark:border-[#1B3350] dark:text-[#FFFFFF]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {sheetExpanded && (
            <div className="mt-3.5 space-y-2.5">
              {loading ? (
                <SkeletonRows count={3} />
              ) : filteredTasks.length === 0 ? (
                <EmptyState
                  icon={CheckSquare}
                  title={emptyTitle}
                  description={emptyDescription}
                  action={
                    newTaskTo ? (
                      <Link to={newTaskTo}>
                        <Button variant="lime" size="sm">
                          {newTaskLabel}
                          <ButtonArrowCircle tone="dark" />
                        </Button>
                      </Link>
                    ) : (
                      <Button variant="lime" size="sm" onClick={onNewTask}>
                        {newTaskLabel}
                        <ButtonArrowCircle tone="dark" />
                      </Button>
                    )
                  }
                />
              ) : (
                filteredTasks.map((task) => {
                  const ringRadius = 11;
                  const ringCirc = 2 * Math.PI * ringRadius;
                  return (
                    <div
                      key={task.id}
                      className="rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA]/85 p-3.5 transition-colors dark:border-[#1B3350] dark:bg-[#081526]/85"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p
                            className={`truncate text-[14.5px] font-bold ${
                              task.done
                                ? 'text-[#5B7186] line-through opacity-65 dark:text-[#9FB3C8]'
                                : 'text-[#102A43] dark:text-[#FFFFFF]'
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="mt-1 truncate text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
                            {task.meta}
                            {task.dueLabel ? ` · ${task.dueLabel}` : ''}
                          </p>
                        </div>
                        <Link
                          to={tasksTo}
                          aria-label={task.title}
                          className="shrink-0 text-[#5B7186] hover:text-[#1565C0] dark:text-[#9FB3C8] dark:hover:text-[#29B6F6]"
                        >
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-3">
                        <span className="text-[11px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                          {task.done
                            ? isBn
                              ? 'সম্পন্ন হয়েছে'
                              : 'Completed'
                            : isBn
                              ? 'সম্পন্ন করতে ট্যাপ করুন'
                              : 'Tap circle to complete'}
                        </span>

                        <button
                          type="button"
                          onClick={() => onToggleTask(task.id)}
                          aria-label={task.done ? 'Mark pending' : 'Mark done'}
                          className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full active:scale-90"
                        >
                          <svg viewBox="0 0 28 28" className="h-7 w-7 -rotate-90" aria-hidden="true">
                            <circle
                              cx="14"
                              cy="14"
                              r={ringRadius}
                              fill="none"
                              stroke="currentColor"
                              strokeOpacity="0.18"
                              strokeWidth="3"
                            />
                            <circle
                              cx="14"
                              cy="14"
                              r={ringRadius}
                              fill="none"
                              stroke="#29B6F6"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeDasharray={ringCirc}
                              strokeDashoffset={task.done ? 0 : ringCirc * 0.65}
                              style={{ transition: 'stroke-dashoffset 280ms ease' }}
                            />
                          </svg>
                          {task.done && (
                            <span className="bg-brand-gradient absolute flex h-5 w-5 items-center justify-center rounded-full text-[#FFFFFF]">
                              <Check className="h-3 w-3" aria-hidden="true" />
                            </span>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* 6. Cute সহপাঠী Card + Curvy Calendar */}
      <DashboardAiCard to={aiTo} onOpen={onOpenAi} />

      <div className="pt-1">
        <p className="mb-2 flex items-center gap-1.5 px-1 text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
          <Sparkles className="h-3.5 w-3.5 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
          <span>{dateSubtitle}</span>
        </p>
        <MiniCalendarCard
          year={calYear}
          month={calMonth}
          onPrevMonth={onPrevMonth}
          onNextMonth={onNextMonth}
          todayDay={todayDay}
          dotDays={dotDays}
          selectedDay={selectedDay}
          onSelectDay={onSelectDay}
          locale={language}
          calendarTo={calendarTo}
        />
      </div>
    </div>
  );
}
