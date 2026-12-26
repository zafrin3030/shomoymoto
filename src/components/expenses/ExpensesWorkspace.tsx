import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth, usePreferences, useToast } from '../../app/providers';
import { createExpense, deleteExpense, listExpenses } from '../../lib/firestoreApi';
import { formatLocalYmd } from '../../lib/alarmParser';
import {
  cleanExpenseDisplay,
  formatMonthHeading,
  getUserHistoryChips,
  groupExpensesByPlace,
  matchesExpenseQuery,
  normalizeExpenseText,
  shiftDateKey,
  shiftMonthKey,
  type FreeTextExpense,
} from '../../lib/expenseHelpers';
import { Button, EmptyState, Field, Input, Modal, SkeletonRows } from '../ui/Primitives';
import {
  PageHeader,
  SegmentedTabs,
  StatTile,
  SurfaceCard,
} from '../ui/PageSystem';
import { TiltCard } from '../ui/Tilt3D';
import { AnimatedValue, StripedProgressBar } from '../ui/Motion';
import { ExpenseCalculatorCard } from './ExpenseCalculator';

export function ExpensesWorkspace() {
  const { language } = usePreferences();
  const { user } = useAuth();
  const isBn = language === 'bn';
  const { pushToast } = useToast();

  const initialDay = formatLocalYmd(new Date());

  const [expenses, setExpenses] = useState<FreeTextExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState<'daily' | 'monthly'>('daily');
  const [selectedDay, setSelectedDay] = useState(initialDay);
  const [selectedMonth, setSelectedMonth] = useState(initialDay.slice(0, 7));
  const [searchQuery, setSearchQuery] = useState('');
  const [removingId, setRemovingId] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [placeInput, setPlaceInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [dateInput, setDateInput] = useState(initialDay);
  const placeInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!user?.uid) {
      setExpenses([]);
      setLoading(false);
      return;
    }
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError('');
      try {
        const items = await listExpenses(200);
        if (!active) return;
        setExpenses(
          items.map((item) => ({
            id: item.id,
            place: item.place,
            amountBdt: item.amountBdt,
            date: item.date,
          })),
        );
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : isBn
              ? 'খরচের তালিকা লোড করা যায়নি।'
              : 'Could not load expenses.',
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user?.uid, isBn]);

  const historyChips = useMemo(() => getUserHistoryChips(expenses, 8), [expenses]);

  const periodExpenses = useMemo(() => {
    if (view === 'daily') {
      return expenses.filter((e) => e.date === selectedDay);
    }
    return expenses
      .filter((e) => e.date.startsWith(`${selectedMonth}-`))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, view, selectedDay, selectedMonth]);

  const filteredExpenses = useMemo(
    () => periodExpenses.filter((e) => matchesExpenseQuery(e, searchQuery)),
    [periodExpenses, searchQuery],
  );

  const totalAmount = useMemo(
    () => filteredExpenses.reduce((sum, e) => sum + e.amountBdt, 0),
    [filteredExpenses],
  );

  const placeGroups = useMemo(
    () => groupExpensesByPlace(filteredExpenses),
    [filteredExpenses],
  );

  const topGroup = placeGroups[0];
  const topSharePct =
    topGroup && totalAmount > 0 ? Math.round((topGroup.totalBdt / totalAmount) * 100) : 0;

  const getDefaultModalDate = () =>
    view === 'daily'
      ? selectedDay
      : selectedDay.startsWith(`${selectedMonth}-`)
        ? selectedDay
        : `${selectedMonth}-01`;

  const openAddModal = () => {
    setDateInput(getDefaultModalDate());
    setPlaceInput('');
    setAmountInput('');
    setOpen(true);
  };

  const handleUseCalculatedAmount = (amount: number) => {
    setDateInput(getDefaultModalDate());
    setAmountInput(String(amount));
    setOpen(true);
    window.setTimeout(() => {
      placeInputRef.current?.focus();
    }, 60);
    pushToast(
      isBn
        ? `৳${amount} বসানো হয়েছে — এখন কোথায় খরচ হলো লিখুন।`
        : `৳${amount} filled — now type where you spent.`,
      'success',
    );
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(amountInput);
    const cleanedPlace = cleanExpenseDisplay(placeInput);
    if (!cleanedPlace || !Number.isFinite(val) || val <= 0 || !dateInput || saving) return;

    const amountBdt = Math.round(val * 100) / 100;
    setSaving(true);
    try {
      const id = await createExpense({
        place: cleanedPlace,
        amountBdt,
        date: dateInput,
      });
      const newItem: FreeTextExpense = {
        id,
        place: cleanedPlace,
        amountBdt,
        date: dateInput,
      };
      setExpenses((prev) => [newItem, ...prev]);
      setSelectedDay(dateInput);
      setSelectedMonth(dateInput.slice(0, 7));
      setPlaceInput('');
      setAmountInput('');
      setOpen(false);
      pushToast(isBn ? 'খরচ যোগ হয়েছে।' : 'Expense added.', 'success');
    } catch (err) {
      pushToast(
        err instanceof Error
          ? err.message
          : isBn
            ? 'খরচ সংরক্ষণ করা যায়নি।'
            : 'Could not save expense.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setRemovingId(id);
    try {
      await deleteExpense(id);
      setExpenses((prev) => prev.filter((item) => item.id !== id));
      pushToast(isBn ? 'খরচ মুছে ফেলা হয়েছে।' : 'Expense removed.', 'info');
    } catch (err) {
      pushToast(
        err instanceof Error
          ? err.message
          : isBn
            ? 'খরচ মুছে ফেলা যায়নি।'
            : 'Could not remove expense.',
        'error',
      );
    } finally {
      setRemovingId(null);
    }
  };

  const toggleChipFilter = (label: string) => {
    const normalizedLabel = normalizeExpenseText(label);
    const normalizedQuery = normalizeExpenseText(searchQuery);
    setSearchQuery(normalizedQuery === normalizedLabel ? '' : label);
  };

  const periodLabel =
    view === 'daily' ? selectedDay : formatMonthHeading(selectedMonth, isBn);

  return (
    <div className="space-y-6">
      <PageHeader
        title={isBn ? 'খরচ' : 'Expenses'}
        subtitle={
          isBn
            ? 'আপনার দৈনিক ও মাসিক খরচের হিসাব রাখুন।'
            : 'Track your daily and monthly spending.'
        }
        action={
          <Button variant="lime" onClick={openAddModal}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {isBn ? 'খরচ যোগ করুন' : 'Add Expense'}
          </Button>
        }
      />

      {loadError && (
        <div
          role="alert"
          className="rounded-[24px] border border-[#DCE6EF] bg-white px-5 py-3.5 text-[14px] text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-white"
        >
          {loadError}
        </div>
      )}

      {/* View toggle + date/month stepper */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <SegmentedTabs
          value={view}
          onChange={(next) => {
            setView(next);
            if (next === 'monthly') {
              setSelectedMonth(selectedDay.slice(0, 7));
            }
          }}
          ariaLabel="Expense view toggle"
          options={[
            { id: 'daily', label: isBn ? 'দৈনিক' : 'Daily' },
            { id: 'monthly', label: isBn ? 'মাসিক' : 'Monthly' },
          ]}
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              view === 'daily'
                ? setSelectedDay((d) => shiftDateKey(d, -1))
                : setSelectedMonth((m) => shiftMonthKey(m, -1))
            }
            aria-label={view === 'daily' ? 'Previous day' : 'Previous month'}
            className="sm-nav-item flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF] dark:hover:bg-white/10"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          {view === 'daily' ? (
            <Input
              type="date"
              aria-label={isBn ? 'তারিখ নির্বাচন করুন' : 'Select date'}
              value={selectedDay}
              onChange={(e) => {
                if (e.target.value) setSelectedDay(e.target.value);
              }}
              className="w-auto min-h-[44px]"
            />
          ) : (
            <Input
              type="month"
              aria-label={isBn ? 'মাস নির্বাচন করুন' : 'Select month'}
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) setSelectedMonth(e.target.value);
              }}
              className="w-auto min-h-[44px]"
            />
          )}

          <button
            type="button"
            onClick={() =>
              view === 'daily'
                ? setSelectedDay((d) => shiftDateKey(d, 1))
                : setSelectedMonth((m) => shiftMonthKey(m, 1))
            }
            aria-label={view === 'daily' ? 'Next day' : 'Next month'}
            className="sm-nav-item flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF] dark:hover:bg-white/10"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Wave Hero Total Card + 2 Alternating Stat Tiles */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-[1.5fr_1fr_1fr]">
        <div className="scene-3d">
          <TiltCard maxTilt={4} glare lift className="today-brand-card p-6">
            <svg
              aria-hidden="true"
              viewBox="0 0 260 90"
              preserveAspectRatio="none"
              className="pointer-events-none absolute right-0 bottom-0 h-24 w-48 text-[#FFFFFF]/[0.14]"
            >
              <path
                d="M260,12 C210,36 168,14 118,46 C72,74 36,68 0,90 L260,90 Z"
                fill="currentColor"
              />
            </svg>
            <div className="relative z-10 flex h-full flex-col justify-between gap-4">
              <div>
                <p className="text-[13px] font-semibold text-[#FFFFFF]/80">
                  {view === 'daily'
                    ? isBn
                      ? `নির্বাচিত দিনের মোট · ${periodLabel}`
                      : `Day total · ${periodLabel}`
                    : isBn
                      ? `মাসিক মোট · ${periodLabel}`
                      : `Month total · ${periodLabel}`}
                </p>
                <p className="mt-2 text-[40px] leading-[46px] font-extrabold tracking-tight text-[#FFFFFF] tabular-nums">
                  <AnimatedValue value={`৳${totalAmount.toLocaleString()}`} />
                </p>
              </div>
              {topGroup && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[13px] font-semibold text-[#FFFFFF]/90">
                    <span className="truncate">
                      {isBn ? 'সর্বোচ্চ: ' : 'Top: '}
                      {topGroup.displayLabel}
                    </span>
                    <span className="shrink-0 tabular-nums">{topSharePct}%</span>
                  </div>
                  <StripedProgressBar percent={topSharePct} tone="white-on-brand" heightClass="h-2.5" />
                </div>
              )}
            </div>
          </TiltCard>
        </div>

        <StatTile
          delay={60}
          label={isBn ? 'মোট এন্ট্রি' : 'Entries'}
          value={filteredExpenses.length}
          hint={searchQuery.trim() ? (isBn ? 'ফিল্টার করা' : 'Filtered') : periodLabel}
        />
        <StatTile
          delay={120}
          altWave
          label={isBn ? 'মোট জায়গা' : 'Unique places'}
          value={placeGroups.length}
          hint={
            topGroup
              ? `${isBn ? 'বেশি খরচ:' : 'Most:'} ${topGroup.displayLabel}`
              : isBn
                ? 'কোনো এন্ট্রি নেই'
                : 'No entries yet'
          }
          tone="done"
        />
      </section>

      {/* Search bar + Quick chips strictly from user's own previous entries */}
      <SurfaceCard padding="p-4 sm:p-5" className="space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B7186] dark:text-[#9FB3C8]"
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isBn
                ? 'খরচ খুঁজুন...'
                : 'Search expenses...'
            }
            aria-label={isBn ? 'খরচ খুঁজুন' : 'Search expenses'}
            className="pl-11 pr-11"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={isBn ? 'সার্চ মুছুন' : 'Clear search'}
              className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#5B7186] hover:bg-[#102A43]/8 dark:text-[#9FB3C8] dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {historyChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {historyChips.map((chip) => {
              const active = normalizeExpenseText(searchQuery) === normalizeExpenseText(chip);
              return (
                <button
                  key={normalizeExpenseText(chip)}
                  type="button"
                  onClick={() => toggleChipFilter(chip)}
                  className={`sm-nav-item rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                    active
                      ? 'border-[#DCE6EF] bg-brand-gradient text-[#FFFFFF] dark:border-transparent'
                      : 'border-[#DCE6EF] bg-[#F4F7FA] text-[#334E68] hover:border-[#1E88E5]/30 dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-white/80 dark:hover:border-white/30'
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>
        )}
      </SurfaceCard>

      {/* Main Content: Wave Calculator + Breakdown by user-written place + Entries list */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Wave Expense Calculator */}
        <div className="lg:col-span-1">
          <ExpenseCalculatorCard onUseAmount={handleUseCalculatedAmount} />
        </div>

        {/* Breakdown grouped by user-written text */}
        <SurfaceCard padding="p-6" className="lg:col-span-1">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-[18px] leading-[24px] font-semibold">
              {isBn ? 'কোথায় কত খরচ' : 'Breakdown by place'}
            </h2>
            <span className="text-[13px] font-semibold text-[#5B7186] dark:text-[#9FB3C8] tabular-nums">
              {placeGroups.length}
            </span>
          </div>

          {placeGroups.length === 0 ? (
            <p className="mt-6 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
              {searchQuery.trim()
                ? isBn
                  ? `"${searchQuery}" দিয়ে কোনো খরচ পাওয়া যায়নি।`
                  : `No entries match "${searchQuery}".`
                : isBn
                  ? `${periodLabel} সময়ে কোনো খরচ যোগ করা হয়নি।`
                  : `No expenses logged for ${periodLabel}.`}
            </p>
          ) : (
            <div className="mt-6 space-y-4">
              {placeGroups.map((group) => {
                const pct = totalAmount > 0 ? Math.round((group.totalBdt / totalAmount) * 100) : 0;
                const active = normalizeExpenseText(searchQuery) === group.key;
                return (
                  <button
                    key={group.key}
                    type="button"
                    onClick={() => toggleChipFilter(group.displayLabel)}
                    className={`block w-full rounded-[22px] p-2 -mx-2 text-left transition-colors hover:bg-[#1E88E5]/[0.06] dark:hover:bg-white/[0.04] ${
                      active ? 'bg-[#1E88E5]/10 dark:bg-[#29B6F6]/12' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 text-[14px] font-semibold">
                      <span className="min-w-0 truncate text-[#102A43] dark:text-[#FFFFFF]">
                        {group.displayLabel}
                        {group.count > 1 && (
                          <span className="ml-2 text-[12px] font-normal text-[#5B7186] dark:text-[#9FB3C8] tabular-nums">
                            ({group.count})
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 tabular-nums text-[#1565C0] dark:text-[#29B6F6]">
                        ৳{group.totalBdt.toLocaleString()} · {pct}%
                      </span>
                    </div>
                    <div className="mt-2">
                      <StripedProgressBar
                        percent={Math.max(4, pct)}
                        tone="green"
                        heightClass="h-2.5"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </SurfaceCard>

        {/* Entries list */}
        <SurfaceCard padding="p-6" altWave className="lg:col-span-1">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-[18px] leading-[24px] font-semibold">
              {view === 'daily'
                ? isBn
                  ? 'দৈনিক তালিকা'
                  : 'Day entries'
                : isBn
                  ? 'মাসিক তালিকা'
                  : 'Month entries'}
            </h2>
            <span className="text-[13px] font-semibold text-[#5B7186] dark:text-[#9FB3C8] tabular-nums">
              {filteredExpenses.length}
            </span>
          </div>

          {loading ? (
            <div className="mt-6">
              <SkeletonRows count={3} />
            </div>
          ) : filteredExpenses.length === 0 ? (
            <div className="mt-6">
              <EmptyState
                icon={Wallet}
                title={
                  searchQuery.trim()
                    ? isBn
                      ? 'কোনো মিল পাওয়া যায়নি'
                      : 'No matching entries'
                    : isBn
                      ? 'কোনো খরচ নেই'
                      : 'No expenses yet'
                }
                description={
                  isBn
                    ? 'আপনার দৈনিক খরচ যোগ করতে উপরের বোতামে চাপুন।'
                    : 'Add your daily expenses using the button above.'
                }
                action={
                  <Button variant="lime" size="sm" onClick={openAddModal}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {isBn ? 'খরচ যোগ করুন' : 'Add Expense'}
                  </Button>
                }
              />
            </div>
          ) : (
            <ul className="mt-6 divide-y divide-[#DCE6EF] dark:divide-[#1B3350]">
              {filteredExpenses.map((e, idx) => (
                <li
                  key={e.id}
                  style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
                  className={`${
                    removingId === e.id ? 'sm-row-out' : 'sm-rise-in'
                  } flex items-center justify-between gap-3 py-4 first:pt-0 last:pb-0`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-[16px] font-semibold text-[#102A43] dark:text-[#FFFFFF]">
                      {e.place}
                    </p>
                    <p className="text-[13px] text-[#5B7186] dark:text-[#9FB3C8] tabular-nums">
                      {e.date}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-[16px] font-extrabold tabular-nums text-[#102A43] dark:text-[#FFFFFF]">
                      ৳{e.amountBdt.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(e.id)}
                      aria-label={isBn ? `${e.place} মুছে ফেলুন` : `Delete ${e.place}`}
                      className="sm-nav-item flex h-9 w-9 items-center justify-center rounded-full border border-[#DCE6EF] text-[#5B7186] hover:border-[#1E88E5]/30 hover:text-[#102A43] dark:border-[#1B3350] dark:text-[#9FB3C8] dark:hover:border-white/30 dark:hover:text-[#FFFFFF]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SurfaceCard>
      </div>

      {/* Add Expense Modal — strictly amount, date, and free-text place (zero presets) */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={isBn ? 'খরচ যোগ করুন' : 'Add Expense'}
      >
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={isBn ? 'টাকার পরিমাণ (৳) *' : 'Amount (BDT) *'} htmlFor="ex-amount">
              <Input
                id="ex-amount"
                type="number"
                min="1"
                step="any"
                placeholder="150"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                required
                autoFocus={!amountInput}
              />
            </Field>
            <Field label={isBn ? 'তারিখ *' : 'Date *'} htmlFor="ex-date">
              <Input
                id="ex-date"
                type="date"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                required
              />
            </Field>
          </div>

          <Field
            label={
              isBn
                ? 'কোথায় খরচ হয়েছে *'
                : 'Where did you spend? *'
            }
            htmlFor="ex-place"
            hint={
              isBn
                ? 'খরচের বিবরণ বা স্থান লিখুন।'
                : 'Enter the expense description or place.'
            }
          >
            <Input
              ref={placeInputRef}
              id="ex-place"
              value={placeInput}
              onChange={(e) => setPlaceInput(e.target.value)}
              placeholder={isBn ? 'বাজার, যাতায়াত, নাস্তা' : 'Groceries, commute, snacks'}
              required
            />
          </Field>

          {historyChips.length > 0 && (
            <div className="space-y-2">
              <p className="pl-2 text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                {isBn ? 'আগের লেখা থেকে বেছে নিন' : 'Your recent entries'}
              </p>
              <div className="flex flex-wrap gap-2">
                {historyChips.map((chip) => {
                  const selected =
                    normalizeExpenseText(placeInput) === normalizeExpenseText(chip);
                  return (
                    <button
                      key={`modal-${normalizeExpenseText(chip)}`}
                      type="button"
                      onClick={() => setPlaceInput(chip)}
                      className={`sm-nav-item rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                        selected
                          ? 'border-[#DCE6EF] bg-brand-gradient text-[#FFFFFF] dark:border-transparent'
                          : 'border-[#DCE6EF] bg-[#F4F7FA] text-[#334E68] hover:border-[#1E88E5]/30 dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-white/80 dark:hover:border-white/30'
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button type="submit" variant="lime" disabled={saving}>
              {saving
                ? isBn
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving...'
                : isBn
                  ? 'খরচ যোগ করুন'
                  : 'Add Expense'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
