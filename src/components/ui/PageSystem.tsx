import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TiltCard } from './Tilt3D';
import { AnimatedValue, StripedProgressBar } from './Motion';

/**
 * Shared সময়মতো "Calm Command Centre" Page System + Motion
 * Exact tokens: 28px cards · 999px pills · 8/16/24/32/48 spacing · 400/600/800 weights
 * Colours: #050D1A/#F4F7FA ground, #0C1B2E/#FFFFFF surface, #1E88E5→#29B6F6 brand gradient
 */

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="sm-rise-in flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div className="min-w-0">
        <h1 className="text-balance text-[28px] leading-[36px] font-extrabold tracking-tight text-[#102A43] dark:text-[#FFFFFF]">
          {title}
        </h1>
        <p className="mt-2 text-[16px] leading-[1.55] font-normal text-[#5B7186] dark:text-[#9FB3C8]">
          {subtitle}
        </p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function SurfaceCard({
  children,
  className = '',
  padding = 'p-6',
  tilt = false,
  hoverLift = true,
  altWave = false,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  padding?: string;
  tilt?: boolean;
  hoverLift?: boolean;
  altWave?: boolean;
  style?: React.CSSProperties;
}) {
  const baseClass = `surface-card ${altWave ? 'wave-card-alt' : ''} border border-[#DCE6EF] bg-[#FFFFFF] dark:border-[#1B3350] dark:bg-[#0C1B2E] ${
    hoverLift && !tilt ? 'card-lift' : ''
  } ${padding} ${className}`;

  if (tilt) {
    return (
      <div className="scene-3d" style={style}>
        <TiltCard maxTilt={4} glare lift className={baseClass}>
          {children}
        </TiltCard>
      </div>
    );
  }

  return (
    <div className={baseClass} style={style}>
      {children}
    </div>
  );
}

export function StatTile({
  label,
  value,
  hint,
  tone = 'default',
  delay = 0,
  altWave = false,
  to,
  onClick,
  ariaLabel,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'done';
  delay?: number;
  altWave?: boolean;
  to?: string;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] leading-[18px] font-normal text-[#5B7186] dark:text-[#9FB3C8]">
          {label}
        </span>
        {(to || onClick) && (
          <span
            className="text-[#5B7186] opacity-0 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0.5 dark:text-[#9FB3C8]"
            aria-hidden="true"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <p
        className={`mt-4 text-[32px] leading-[40px] font-extrabold tracking-tight tabular-nums ${
          tone === 'done'
            ? 'text-[#0F7A46] dark:text-[#32D583]'
            : 'text-[#102A43] dark:text-[#FFFFFF]'
        }`}
      >
        <AnimatedValue value={value} />
      </p>
      {hint && (
        <p className="mt-2 text-[13px] leading-[18px] text-[#5B7186] dark:text-[#9FB3C8]">
          {hint}
        </p>
      )}
    </>
  );

  const baseClasses = `sm-rise-in surface-card card-lift ${
    altWave ? 'wave-card-alt' : ''
  } flex flex-col justify-between border border-[#DCE6EF] bg-[#FFFFFF] p-6 text-left dark:border-[#1B3350] dark:bg-[#0C1B2E]`;

  if (to) {
    return (
      <Link
        to={to}
        aria-label={ariaLabel || label}
        style={{ animationDelay: `${delay}ms` }}
        className={`${baseClasses} group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] transition-transform duration-200 active:scale-[0.98]`}
      >
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || label}
        style={{ animationDelay: `${delay}ms` }}
        className={`${baseClasses} group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] transition-transform duration-200 active:scale-[0.98] w-full`}
      >
        {content}
      </button>
    );
  }

  return (
    <div style={{ animationDelay: `${delay}ms` }} className={baseClasses}>
      {content}
    </div>
  );
}

/**
 * Signature moment: the blue-cyan gradient "Today" ring card with gentle idle float,
 * 3D tilt, sweeping ring progress, and animated striped progress bar.
 */
export function TodayRingCard({
  label,
  headline,
  done,
  total,
  caption,
  nextItem,
  idleFloat = true,
  showStripedBar = true,
  chips = ['A', 'B', 'C'],
  to,
  onClick,
}: {
  label: string;
  headline: string;
  done: number;
  total: number;
  caption: string;
  nextItem?: string;
  idleFloat?: boolean;
  showStripedBar?: boolean;
  chips?: string[];
  to?: string;
  onClick?: () => void;
}) {
  const safeTotal = Math.max(1, total);
  const ratio = total === 0 ? 0 : Math.min(1, Math.max(0, done / safeTotal));
  const pct = Math.round(ratio * 100);
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference * (1 - ratio);

  // Sweep ring in smoothly on mount & whenever progress changes
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const card = (
    <div className="scene-3d">
      <div className={idleFloat ? 'sm-float-idle' : ''}>
        <TiltCard maxTilt={5} glare lift className="today-brand-card p-6">
          {/* Subtle organic wave cut silhouette inside corner */}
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

          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-[13px] leading-[18px] font-semibold text-[#FFFFFF]/80">{label}</p>
                {(to || onClick) && (
                  <ArrowRight className="h-3.5 w-3.5 text-[#FFFFFF]/70 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
                )}
              </div>
              <h2 className="mt-2 text-[32px] leading-[38px] font-extrabold tracking-tight text-[#FFFFFF] tabular-nums">
                {headline}
              </h2>
              <p className="mt-2 text-[13px] leading-[18px] font-normal text-[#FFFFFF]/85">
                {caption}
              </p>
            </div>

            {/* Crisp SVG Completion Ring with sweep transition */}
            <div className="relative flex h-[92px] w-[92px] shrink-0 items-center justify-center">
              <svg viewBox="0 0 92 92" className="h-[92px] w-[92px] -rotate-90" aria-hidden="true">
                <circle
                  cx="46"
                  cy="46"
                  r={radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="8"
                />
                <circle
                  cx="46"
                  cy="46"
                  r={radius}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={mounted ? targetOffset : circumference}
                  style={{
                    transition: 'stroke-dashoffset 750ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              </svg>
              <span className="absolute text-[18px] font-extrabold tabular-nums text-[#FFFFFF]">
                <AnimatedValue value={`${pct}%`} duration={650} />
              </span>
            </div>
          </div>

          {showStripedBar && (
            <div className="relative z-10 mt-5">
              <StripedProgressBar percent={mounted ? pct : 0} tone="white-on-brand" heightClass="h-3" />
            </div>
          )}

          {/* Small avatar/category chip row + next item */}
          <div className="relative z-10 mt-4 flex items-center justify-between gap-3 border-t border-[#FFFFFF]/25 pt-4">
            <div className="flex shrink-0 items-center">
              <div className="flex -space-x-2">
                {chips.slice(0, 3).map((ch, i) => (
                  <span
                    key={`${ch}-${i}`}
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#23A3EF] text-[11px] font-extrabold ${
                      i === 0
                        ? 'bg-[#FFFFFF] text-[#1565C0]'
                        : i === 1
                          ? 'bg-[#050D1A]/80 text-[#FFFFFF]'
                          : 'bg-[#E3F4FE] text-[#102A43]'
                    }`}
                  >
                    {ch}
                  </span>
                ))}
              </div>
            </div>
            {nextItem && (
              <p className="min-w-0 truncate text-right text-[13px] leading-[18px] font-semibold text-[#FFFFFF]">
                {nextItem}
              </p>
            )}
          </div>
        </TiltCard>
      </div>
    </div>
  );

  if (to) {
    return (
      <Link
        to={to}
        aria-label={`${label}: ${headline} - ${caption}`}
        className="block group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] rounded-[28px] transition-transform duration-200 active:scale-[0.98]"
      >
        {card}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`${label}: ${headline} - ${caption}`}
        className="block w-full text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] rounded-[28px] transition-transform duration-200 active:scale-[0.98]"
      >
        {card}
      </button>
    );
  }

  return card;
}

/**
 * SegmentedTabs with smoothly sliding active pill indicator (transform-only).
 */
export function SegmentedTabs<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (next: T) => void;
  options: { id: T; label: string }[];
  ariaLabel?: string;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [indicator, setIndicator] = useState<{ x: number; y: number; w: number; h: number }>({
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  });

  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.id === value),
  );

  useEffect(() => {
    const update = () => {
      const btn = btnRefs.current[activeIndex];
      const track = trackRef.current;
      if (!btn || !track) return;
      const tr = track.getBoundingClientRect();
      const br = btn.getBoundingClientRect();
      setIndicator({
        x: br.left - tr.left,
        y: br.top - tr.top,
        w: br.width,
        h: br.height,
      });
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [activeIndex, options.length]);

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-label={ariaLabel}
      className="relative inline-flex flex-wrap items-center gap-1 rounded-full border border-[#DCE6EF] bg-[#FFFFFF] p-1.5 shadow-sm dark:border-[#1B3350] dark:bg-[#0C1B2E]"
    >
      {indicator.w > 0 && (
        <span
          aria-hidden="true"
          className="bg-brand-gradient pointer-events-none absolute left-0 top-0 rounded-full shadow-[0_6px_16px_-6px_rgba(30,136,229,0.5)]"
          style={{
            width: `${indicator.w}px`,
            height: `${indicator.h}px`,
            transform: `translate3d(${indicator.x}px, ${indicator.y}px, 0)`,
            transition:
              'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), width 280ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      )}
      {options.map((opt, idx) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`sm-nav-item relative z-10 min-h-[38px] whitespace-nowrap rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors ${
              active
                ? 'text-[#FFFFFF]'
                : 'text-[#5B7186] hover:text-[#102A43] dark:text-[#9FB3C8] dark:hover:text-[#FFFFFF]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function MiniCalendarCard({
  year,
  month,
  onPrevMonth,
  onNextMonth,
  todayDay,
  dotDays,
  selectedDay,
  onSelectDay,
  locale = 'en',
  calendarTo,
}: {
  year: number;
  month: number; // 0-indexed
  onPrevMonth: () => void;
  onNextMonth: () => void;
  todayDay?: number;
  dotDays: Set<number>;
  selectedDay?: number;
  onSelectDay?: (day: number) => void;
  locale?: 'en' | 'bn';
  calendarTo?: string;
}) {
  const [dir, setDir] = useState<'left' | 'right'>('right');
  const monthKey = `${year}-${month}`;

  const monthLabel = new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-US', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month, 1));

  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const handlePrev = () => {
    setDir('left');
    onPrevMonth();
  };

  const handleNext = () => {
    setDir('right');
    onNextMonth();
  };

  return (
    <SurfaceCard padding="p-6" className="overflow-hidden">
      <div className="flex items-center justify-between gap-2">
        {calendarTo ? (
          <Link
            to={calendarTo}
            title={locale === 'bn' ? 'ক্যালেন্ডার খুলুন' : 'Open calendar'}
            className="group inline-flex items-center gap-1.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5]"
          >
            <h2
              key={monthKey}
              className={`${
                dir === 'right' ? 'sm-month-slide-right' : 'sm-month-slide-left'
              } text-[18px] leading-[24px] font-semibold text-[#102A43] transition-colors group-hover:text-[#1E88E5] dark:text-[#FFFFFF] dark:group-hover:text-[#29B6F6]`}
            >
              {monthLabel}
            </h2>
            <ArrowRight
              className="h-4 w-4 text-[#1E88E5] opacity-60 transition-all group-hover:translate-x-0.5 group-hover:opacity-100 dark:text-[#29B6F6]"
              aria-hidden="true"
            />
          </Link>
        ) : (
          <h2
            key={monthKey}
            className={`${
              dir === 'right' ? 'sm-month-slide-right' : 'sm-month-slide-left'
            } text-[18px] leading-[24px] font-semibold text-[#102A43] dark:text-[#FFFFFF]`}
          >
            {monthLabel}
          </h2>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous month"
            className="sm-nav-item flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6EF] text-[#102A43] hover:bg-[#1E88E5]/8 dark:border-[#1B3350] dark:text-[#FFFFFF] dark:hover:bg-white/10"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next month"
            className="sm-nav-item flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6EF] text-[#102A43] hover:bg-[#1E88E5]/8 dark:border-[#1B3350] dark:text-[#FFFFFF] dark:hover:bg-white/10"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-2 text-center text-[13px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <span key={`${d}-${i}`}>{d}</span>
        ))}
      </div>

      <div
        key={monthKey}
        className={`${
          dir === 'right' ? 'sm-month-slide-right' : 'sm-month-slide-left'
        } mt-2 grid grid-cols-7 gap-2 text-center`}
      >
        {cells.map((day, idx) => {
          if (day === null) return <span key={`empty-${idx}`} />;
          const isToday = day === todayDay;
          const isSelected = day === selectedDay && !isToday;
          const hasDot = dotDays.has(day);
          return (
            <button
              key={day}
              type="button"
              onClick={() => onSelectDay?.(day)}
              style={{
                transition:
                  'transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1), background-color 180ms ease',
              }}
              className={`relative mx-auto flex h-9 w-9 flex-col items-center justify-center rounded-full text-[13px] font-semibold tabular-nums active:scale-90 ${
                isToday
                  ? 'sm-pop-in bg-brand-gradient text-[#FFFFFF] shadow-[0_6px_14px_-4px_rgba(30,136,229,0.55)]'
                  : isSelected
                    ? 'scale-105 border border-[#1E88E5] bg-[#1E88E5]/10 text-[#1565C0] dark:border-[#29B6F6] dark:bg-[#29B6F6]/14 dark:text-[#FFFFFF]'
                    : 'text-[#102A43] hover:bg-[#1E88E5]/8 dark:text-[#FFFFFF] dark:hover:bg-white/10'
              }`}
            >
              <span>{day}</span>
              {hasDot && (
                <span
                  aria-hidden="true"
                  className={`sm-dot-pulse absolute bottom-1 h-1 w-1 rounded-full ${
                    isToday ? 'bg-[#FFFFFF]' : 'bg-[#1E88E5] dark:bg-[#29B6F6]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
    </SurfaceCard>
  );
}

export interface SimpleWeekBar {
  label: string;
  count: number;
  highlight?: boolean;
}

export function WeeklyBarChart({
  title,
  subtitle,
  bars,
  to,
  actionLabel,
}: {
  title: string;
  subtitle?: string;
  bars: SimpleWeekBar[];
  to?: string;
  actionLabel?: string;
}) {
  const max = Math.max(1, ...bars.map((b) => b.count));
  const total = bars.reduce((sum, b) => sum + b.count, 0);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  return (
    <SurfaceCard padding="p-6" className="flex h-full flex-col justify-between">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-[18px] leading-[24px] font-semibold text-[#102A43] dark:text-[#FFFFFF]">
              {title}
            </h2>
            {to && (
              <Link
                to={to}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-bold text-[#1565C0] transition-colors hover:bg-[#1E88E5]/10 dark:text-[#29B6F6] dark:hover:bg-[#29B6F6]/14"
              >
                <span>{actionLabel || 'View'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
          {subtitle && (
            <p className="mt-1 text-[13px] leading-[18px] text-[#5B7186] dark:text-[#9FB3C8]">
              {subtitle}
            </p>
          )}
        </div>
        <span className="text-[28px] leading-[36px] font-extrabold tabular-nums text-[#102A43] dark:text-[#FFFFFF]">
          <AnimatedValue value={total} />
        </span>
      </div>

      <div className="mt-6 grid grid-cols-7 items-end gap-2 sm:gap-4" style={{ height: '176px' }}>
        {bars.map((bar, idx) => {
          const heightPct = bar.count === 0 ? 10 : Math.max(18, Math.round((bar.count / max) * 100));
          const activePop = bar.highlight || hoverIdx === idx;
          return (
            <div
              key={`${bar.label}-${idx}`}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="flex h-full flex-col items-center justify-end gap-2"
            >
              {/* Value pill pop on active / highlighted bar */}
              <span
                style={{ animationDelay: `${260 + idx * 60}ms` }}
                className={`tabular-nums text-[13px] font-semibold transition-transform duration-150 ${
                  activePop
                    ? 'sm-pop-in bg-brand-gradient rounded-full px-2.5 py-0.5 text-[12px] font-extrabold text-[#FFFFFF] shadow-[0_4px_12px_-4px_rgba(30,136,229,0.55)]'
                    : 'text-[#5B7186] dark:text-[#9FB3C8]'
                }`}
              >
                {bar.count}
              </span>
              <div className="flex h-[108px] w-full max-w-[44px] items-end justify-center">
                <div
                  title={`${bar.label}: ${bar.count}`}
                  className={`sm-bar-grow w-full rounded-full transition-opacity ${
                    bar.highlight
                      ? 'bg-brand-gradient shadow-[0_6px_16px_-6px_rgba(30,136,229,0.6)]'
                      : bar.count > 0
                        ? hoverIdx === idx
                          ? 'bg-[#1E88E5] dark:bg-[#29B6F6]'
                          : 'bg-[#1E88E5]/28 dark:bg-[#29B6F6]/26'
                        : 'bg-[#102A43]/10 dark:bg-white/10'
                  }`}
                  style={{
                    height: `${heightPct}%`,
                    animationDelay: `${idx * 65}ms`,
                  }}
                />
              </div>
              <span
                className={`text-[13px] font-semibold ${
                  bar.highlight
                    ? 'text-[#1565C0] dark:text-[#29B6F6]'
                    : 'text-[#5B7186] dark:text-[#9FB3C8]'
                }`}
              >
                {bar.label}
              </span>
            </div>
          );
        })}
      </div>
    </SurfaceCard>
  );
}
