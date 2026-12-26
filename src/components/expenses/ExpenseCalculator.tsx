import React, { useMemo, useState } from 'react';
import { ArrowDownToLine, Calculator, ChevronDown, ChevronUp, Delete } from 'lucide-react';
import { usePreferences } from '../../app/providers';

export type CalcOperator = '+' | '-' | '×' | '÷';

export interface CalcState {
  display: string;
  accumulator: number | null;
  pendingOp: CalcOperator | null;
  waitingForNext: boolean;
  error: boolean;
  expression: string;
}

export const INITIAL_CALC_STATE: CalcState = {
  display: '0',
  accumulator: null,
  pendingOp: null,
  waitingForNext: false,
  error: false,
  expression: '',
};

export function formatCalcNumber(num: number): string {
  if (!Number.isFinite(num)) return '0';
  const rounded = Math.round(num * 100) / 100;
  return String(rounded);
}

export function applyBinaryOp(left: number, right: number, op: CalcOperator): number | null {
  switch (op) {
    case '+':
      return left + right;
    case '-':
      return left - right;
    case '×':
      return left * right;
    case '÷':
      if (right === 0) return null;
      return left / right;
  }
}

export function inputCalcDigit(state: CalcState, digit: string): CalcState {
  if (state.error) {
    return { ...INITIAL_CALC_STATE, display: digit === '.' ? '0.' : digit };
  }
  if (state.waitingForNext) {
    return {
      ...state,
      display: digit === '.' ? '0.' : digit,
      waitingForNext: false,
    };
  }
  if (digit === '.') {
    if (state.display.includes('.')) return state;
    return { ...state, display: `${state.display}.` };
  }
  if (state.display === '0') {
    return { ...state, display: digit };
  }
  if (state.display.length >= 12) return state;
  return { ...state, display: `${state.display}${digit}` };
}

export function inputCalcOperator(state: CalcState, nextOp: CalcOperator): CalcState {
  if (state.error) return INITIAL_CALC_STATE;
  const current = Number(state.display);
  if (!Number.isFinite(current)) return INITIAL_CALC_STATE;

  if (state.accumulator === null) {
    return {
      display: formatCalcNumber(current),
      accumulator: current,
      pendingOp: nextOp,
      waitingForNext: true,
      error: false,
      expression: `${formatCalcNumber(current)} ${nextOp}`,
    };
  }

  if (state.waitingForNext) {
    return {
      ...state,
      pendingOp: nextOp,
      expression: `${formatCalcNumber(state.accumulator)} ${nextOp}`,
    };
  }

  const result = state.pendingOp
    ? applyBinaryOp(state.accumulator, current, state.pendingOp)
    : current;

  if (result === null || !Number.isFinite(result)) {
    return {
      ...INITIAL_CALC_STATE,
      display: '0',
      error: true,
      expression: 'Cannot divide by 0',
    };
  }

  const formatted = formatCalcNumber(result);
  return {
    display: formatted,
    accumulator: Number(formatted),
    pendingOp: nextOp,
    waitingForNext: true,
    error: false,
    expression: `${formatted} ${nextOp}`,
  };
}

export function inputCalcPercent(state: CalcState): CalcState {
  if (state.error) return INITIAL_CALC_STATE;
  const current = Number(state.display);
  if (!Number.isFinite(current)) return state;

  const pctValue =
    state.accumulator !== null && (state.pendingOp === '+' || state.pendingOp === '-')
      ? (state.accumulator * current) / 100
      : current / 100;

  return {
    ...state,
    display: formatCalcNumber(pctValue),
    waitingForNext: false,
  };
}

export function inputCalcEquals(state: CalcState): CalcState {
  if (state.error) return INITIAL_CALC_STATE;
  if (state.accumulator === null || state.pendingOp === null) return state;

  const current = Number(state.display);
  const result = applyBinaryOp(state.accumulator, current, state.pendingOp);
  if (result === null || !Number.isFinite(result)) {
    return {
      ...INITIAL_CALC_STATE,
      display: '0',
      error: true,
      expression: 'Cannot divide by 0',
    };
  }

  const formatted = formatCalcNumber(result);
  return {
    display: formatted,
    accumulator: null,
    pendingOp: null,
    waitingForNext: true,
    error: false,
    expression: `${formatCalcNumber(state.accumulator)} ${state.pendingOp} ${formatCalcNumber(current)} =`,
  };
}

export function inputCalcBackspace(state: CalcState): CalcState {
  if (state.error || state.waitingForNext) return state;
  if (state.display.length <= 1) {
    return { ...state, display: '0' };
  }
  const next = state.display.slice(0, -1);
  return { ...state, display: next === '-' || next === '' ? '0' : next };
}

/**
 * Clean blue–cyan Wave Expense Calculator panel for Mobile & Desktop.
 * Supports + - × ÷ %, clear, backspace, and one-tap "Ei amount bosao".
 */
export function ExpenseCalculatorCard({
  onUseAmount,
}: {
  onUseAmount: (amount: number) => void;
}) {
  const { language } = usePreferences();
  const isBn = language === 'bn';

  const [state, setState] = useState<CalcState>(INITIAL_CALC_STATE);
  const [collapsed, setCollapsed] = useState(false);

  const numericResult = useMemo(() => {
    if (state.error) return 0;
    const val = Number(state.display);
    if (!Number.isFinite(val) || val <= 0) return 0;
    return Math.round(val * 100) / 100;
  }, [state.display, state.error]);

  const handleApplyAmount = () => {
    // If an operation is still pending, finalize first so user gets exact result!
    let finalAmount = numericResult;
    if (state.accumulator !== null && state.pendingOp && !state.waitingForNext) {
      const done = inputCalcEquals(state);
      setState(done);
      const v = Number(done.display);
      finalAmount = !done.error && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0;
    }
    if (finalAmount <= 0) return;
    onUseAmount(finalAmount);
  };

  return (
    <div className="surface-card wave-card-alt relative overflow-hidden border border-[#DCE6EF] bg-[#FFFFFF] p-5 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
      {/* Subtle decorative blue wave in header corner */}
      <svg
        aria-hidden="true"
        viewBox="0 0 220 48"
        preserveAspectRatio="none"
        className="pointer-events-none absolute right-0 top-0 h-12 w-44 text-[#1E88E5]/[0.07] dark:text-[#29B6F6]/[0.1]"
      >
        <path d="M0,0 L220,0 L220,42 C170,22 118,48 64,20 C34,5 12,12 0,0 Z" fill="currentColor" />
      </svg>

      {/* Header + Collapse toggle */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="bg-brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white shadow-[0_6px_16px_-4px_rgba(30,136,229,0.5)]">
            <Calculator className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[16px] leading-[22px] font-semibold text-[#102A43] dark:text-white">
              {isBn ? 'খরচ ক্যালকুলেটর' : 'Expense Calculator'}
            </h2>
            <p className="text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
              {isBn
                ? 'হিসাব করে এক ট্যাপেই খরচের ঘরে বসান'
                : 'Calculate here and tap once to fill amount'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand calculator' : 'Collapse calculator'}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#F4F7FA] text-[#334E68] hover:border-[#1E88E5]/40 dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-white"
        >
          {collapsed ? (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {!collapsed && (
        <div className="relative z-10 mt-4 space-y-3">
          {/* Display Screen */}
          <div className="rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA] px-4 py-3 text-right dark:border-[#1B3350] dark:bg-[#050D1A]">
            <p className="min-h-[18px] truncate text-[12px] font-medium tabular-nums text-[#5B7186] dark:text-[#9FB3C8]">
              {state.error
                ? isBn
                  ? '০ দিয়ে ভাগ করা যায় না'
                  : 'Cannot divide by 0'
                : state.expression || (isBn ? 'হিসাব লিখুন' : 'Ready to calculate')}
            </p>
            <p
              data-testid="expense-calc-display"
              className="mt-1 truncate text-[28px] leading-[34px] font-extrabold tabular-nums text-[#102A43] dark:text-white"
            >
              ৳{state.display}
            </p>
          </div>

          {/* 4-Column Keypad */}
          <div className="grid grid-cols-4 gap-2">
            {/* Row 1 */}
            <button
              type="button"
              onClick={() => setState(INITIAL_CALC_STATE)}
              className="min-h-[44px] rounded-[18px] border border-[#DCE6EF] bg-[#EBF3FB] text-[14px] font-bold text-[#1565C0] transition-transform active:scale-95 dark:border-[#1B3350] dark:bg-[#10253D] dark:text-[#7DD3FC]"
            >
              C
            </button>
            <button
              type="button"
              aria-label="Backspace"
              onClick={() => setState((s) => inputCalcBackspace(s))}
              className="flex min-h-[44px] items-center justify-center rounded-[18px] border border-[#DCE6EF] bg-[#EBF3FB] text-[#1565C0] transition-transform active:scale-95 dark:border-[#1B3350] dark:bg-[#10253D] dark:text-[#7DD3FC]"
            >
              <Delete className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setState((s) => inputCalcPercent(s))}
              className="min-h-[44px] rounded-[18px] border border-[#DCE6EF] bg-[#EBF3FB] text-[15px] font-bold text-[#1565C0] transition-transform active:scale-95 dark:border-[#1B3350] dark:bg-[#10253D] dark:text-[#7DD3FC]"
            >
              %
            </button>
            <button
              type="button"
              onClick={() => setState((s) => inputCalcOperator(s, '÷'))}
              className="min-h-[44px] rounded-[18px] border border-[#1E88E5]/30 bg-[#1E88E5]/12 text-[18px] font-bold text-[#1565C0] transition-transform active:scale-95 dark:border-[#29B6F6]/35 dark:bg-[#29B6F6]/16 dark:text-[#7DD3FC]"
            >
              ÷
            </button>

            {/* Row 2: 7 8 9 × */}
            {['7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setState((s) => inputCalcDigit(s, d))}
                className="min-h-[44px] rounded-[18px] border border-[#DCE6EF] bg-[#FFFFFF] text-[16px] font-bold text-[#102A43] transition-transform hover:bg-[#F4F7FA] active:scale-95 dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-white dark:hover:bg-[#10253D]"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setState((s) => inputCalcOperator(s, '×'))}
              className="min-h-[44px] rounded-[18px] border border-[#1E88E5]/30 bg-[#1E88E5]/12 text-[18px] font-bold text-[#1565C0] transition-transform active:scale-95 dark:border-[#29B6F6]/35 dark:bg-[#29B6F6]/16 dark:text-[#7DD3FC]"
            >
              ×
            </button>

            {/* Row 3: 4 5 6 - */}
            {['4', '5', '6'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setState((s) => inputCalcDigit(s, d))}
                className="min-h-[44px] rounded-[18px] border border-[#DCE6EF] bg-[#FFFFFF] text-[16px] font-bold text-[#102A43] transition-transform hover:bg-[#F4F7FA] active:scale-95 dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-white dark:hover:bg-[#10253D]"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setState((s) => inputCalcOperator(s, '-'))}
              className="min-h-[44px] rounded-[18px] border border-[#1E88E5]/30 bg-[#1E88E5]/12 text-[18px] font-bold text-[#1565C0] transition-transform active:scale-95 dark:border-[#29B6F6]/35 dark:bg-[#29B6F6]/16 dark:text-[#7DD3FC]"
            >
              -
            </button>

            {/* Row 4: 1 2 3 + */}
            {['1', '2', '3'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setState((s) => inputCalcDigit(s, d))}
                className="min-h-[44px] rounded-[18px] border border-[#DCE6EF] bg-[#FFFFFF] text-[16px] font-bold text-[#102A43] transition-transform hover:bg-[#F4F7FA] active:scale-95 dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-white dark:hover:bg-[#10253D]"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setState((s) => inputCalcOperator(s, '+'))}
              className="min-h-[44px] rounded-[18px] border border-[#1E88E5]/30 bg-[#1E88E5]/12 text-[18px] font-bold text-[#1565C0] transition-transform active:scale-95 dark:border-[#29B6F6]/35 dark:bg-[#29B6F6]/16 dark:text-[#7DD3FC]"
            >
              +
            </button>

            {/* Row 5: 0 . = */}
            <button
              type="button"
              onClick={() => setState((s) => inputCalcDigit(s, '0'))}
              className="col-span-2 min-h-[44px] rounded-[18px] border border-[#DCE6EF] bg-[#FFFFFF] text-[16px] font-bold text-[#102A43] transition-transform hover:bg-[#F4F7FA] active:scale-95 dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-white dark:hover:bg-[#10253D]"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => setState((s) => inputCalcDigit(s, '.'))}
              className="min-h-[44px] rounded-[18px] border border-[#DCE6EF] bg-[#FFFFFF] text-[18px] font-bold text-[#102A43] transition-transform hover:bg-[#F4F7FA] active:scale-95 dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-white dark:hover:bg-[#10253D]"
            >
              .
            </button>
            <button
              type="button"
              onClick={() => setState((s) => inputCalcEquals(s))}
              className="bg-brand-gradient min-h-[44px] rounded-[18px] text-[18px] font-extrabold text-white shadow-[0_8px_18px_-6px_rgba(30,136,229,0.65)] transition-transform active:scale-95"
            >
              =
            </button>
          </div>

          {/* One-tap Fill Expense Amount Action */}
          <button
            type="button"
            onClick={handleApplyAmount}
            disabled={numericResult <= 0}
            className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[14px] font-bold transition-all ${
              numericResult > 0
                ? 'bg-brand-gradient text-white shadow-[0_10px_24px_-8px_rgba(30,136,229,0.6)] hover:brightness-105 active:scale-[0.98]'
                : 'cursor-not-allowed border border-[#DCE6EF] bg-[#F4F7FA] text-[#5B7186]/70 dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#9FB3C8]/60'
            }`}
          >
            <ArrowDownToLine className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {numericResult > 0
                ? isBn
                  ? `টাকার পরিমাণ বসান (৳${numericResult})`
                  : `Use amount · ৳${numericResult}`
                : isBn
                  ? 'প্রথমে হিসাব করুন, তারপর পরিমাণ বসান'
                  : 'Calculate an amount first, then use amount'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
