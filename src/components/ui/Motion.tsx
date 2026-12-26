import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * Shared Shomoymoto Motion Primitives
 * Exact tokens: instant 80ms · fast 180ms · normal 350ms · slow 600ms
 * Easing: smooth cubic-bezier(0.22,1,0.36,1) · bounce cubic-bezier(0.34,1.56,0.64,1)
 * Compositor-only: transform / opacity / stroke-dashoffset
 */

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/**
 * Smooth count-up hook for integers, decimals, and currency strings like "৳4,850" or "62%".
 */
export function useCountUp(target: number, duration = 600): number {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(() => (reduced ? target : 0));
  const prevRef = useRef(0);

  useEffect(() => {
    if (reduced) {
      setDisplay(target);
      prevRef.current = target;
      return;
    }

    const startVal = prevRef.current;
    const diff = target - startVal;
    if (diff === 0) {
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // easeOutQuart (~ smooth cubic-bezier(0.22,1,0.36,1))
      const eased = 1 - Math.pow(1 - t, 3.2);
      const next = startVal + diff * eased;
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(target);
        prevRef.current = target;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration, reduced]);

  return display;
}

export function AnimatedValue({
  value,
  duration = 600,
}: {
  value: string | number;
  duration?: number;
}) {
  const parsed = useMemo(() => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return { numeric: true, prefix: '', suffix: '', target: value, formatComma: value >= 1000 };
    }
    const str = String(value);
    const match = str.match(/^([^\d-]*)(-?[\d,]+(?:\.\d+)?)([^\d]*)$/);
    if (!match) {
      return { numeric: false, raw: str, prefix: '', suffix: '', target: 0, formatComma: false };
    }
    const num = Number(match[2].replace(/,/g, ''));
    if (!Number.isFinite(num)) {
      return { numeric: false, raw: str, prefix: '', suffix: '', target: 0, formatComma: false };
    }
    return {
      numeric: true,
      prefix: match[1],
      suffix: match[3],
      target: num,
      formatComma: match[2].includes(',') || Math.abs(num) >= 1000,
    };
  }, [value]);

  const count = useCountUp(parsed.numeric ? parsed.target : 0, duration);

  if (!parsed.numeric) {
    return <>{String(value)}</>;
  }

  const rounded = Math.round(count);
  const formatted = parsed.formatComma ? rounded.toLocaleString() : String(rounded);
  return (
    <>
      {parsed.prefix}
      {formatted}
      {parsed.suffix}
    </>
  );
}

/**
 * Scroll-triggered fade + rise 16px reveal. Keeps content immediately in DOM.
 */
export function ScrollReveal({
  children,
  delay = 0,
  className = '',
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(reduced);

  useEffect(() => {
    if (reduced) {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            io.disconnect();
            break;
          }
        }
      },
      { threshold: 0.14, rootMargin: '0px 0px -40px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);

  return (
    <div
      ref={ref}
      style={{
        transition: reduced
          ? 'opacity 180ms ease'
          : `opacity 600ms cubic-bezier(0.22,1,0.36,1) ${delay}ms, transform 600ms cubic-bezier(0.22,1,0.36,1) ${delay}ms`,
        opacity: visible ? 1 : 0,
        transform: visible || reduced ? 'translate3d(0,0,0)' : 'translate3d(0,18px,0)',
      }}
      className={className}
    >
      {children}
    </div>
  );
}

/**
 * SVG checkmark with stroke draw animation when checked.
 */
export function AnimatedCheck({
  checked,
  className = 'h-3.5 w-3.5',
}: {
  checked: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M3.2 8.4L6.4 11.6L12.8 4.8"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          strokeDasharray: 18,
          strokeDashoffset: checked ? 0 : 18,
          transition: 'stroke-dashoffset 260ms cubic-bezier(0.22,1,0.36,1)',
        }}
      />
    </svg>
  );
}

/**
 * Progress bar with animated diagonal stripes.
 * Uses scaleX fill + compositor-only translateX stripes.
 */
export function StripedProgressBar({
  percent,
  tone = 'white-on-brand',
  heightClass = 'h-3',
  className = '',
}: {
  percent: number;
  tone?: 'white-on-brand' | 'brand' | 'green';
  heightClass?: string;
  className?: string;
}) {
  const clamped = Math.min(100, Math.max(0, percent));
  const trackClass =
    tone === 'white-on-brand'
      ? 'bg-[#FFFFFF]/24'
      : 'bg-[#102A43]/10 dark:bg-white/10';
  const fillClass =
    tone === 'white-on-brand'
      ? 'bg-[#FFFFFF]'
      : tone === 'green'
        ? 'bg-[#0F7A46] dark:bg-[#32D583]'
        : 'bg-brand-gradient';

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`w-full overflow-hidden rounded-full ${trackClass} ${heightClass} ${className}`}
    >
      <div
        className={`sm-stripes-layer h-full w-full rounded-full ${fillClass}`}
        style={{
          transformOrigin: 'left center',
          transform: `scaleX(${clamped / 100})`,
          transition: 'transform 600ms cubic-bezier(0.22,1,0.36,1)',
        }}
      >
        <div
          aria-hidden="true"
          className={`sm-stripes-inner ${tone === 'brand' || tone === 'green' ? 'sm-stripes-inner-light' : ''}`}
        />
      </div>
    </div>
  );
}

/**
 * Animated smooth line chart card (Fitonist reference adapted to Shomoymoto).
 * Draws SVG path via stroke-dashoffset, pops dots staggered, interactive tooltip pill.
 */
export interface LineChartPoint {
  label: string;
  value: number;
}

export interface LineChartSeries {
  id: string;
  label: string;
  total: string | number;
  delta: string;
  points: LineChartPoint[];
}

export function AnimatedLineChartCard({
  title,
  subtitle,
  seriesList,
  defaultSeriesId,
  to,
  actionLabel,
}: {
  title: string;
  subtitle?: string;
  seriesList: LineChartSeries[];
  defaultSeriesId?: string;
  to?: string;
  actionLabel?: string;
}) {
  const [activeId, setActiveId] = useState(defaultSeriesId || seriesList[0]?.id || '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const pathRef = useRef<SVGPathElement | null>(null);
  const [pathLen, setPathLen] = useState(640);

  const active = seriesList.find((s) => s.id === activeId) || seriesList[0];

  const { linePath, areaPath, coords } = useMemo(() => {
    const pts = active?.points ?? [];
    const w = 520;
    const h = 150;
    const padX = 20;
    const padY = 20;
    const maxV = Math.max(1, ...pts.map((p) => p.value));
    const minV = Math.min(0, ...pts.map((p) => p.value));
    const span = Math.max(1, maxV - minV);

    const mapped = pts.map((p, i) => {
      const x = pts.length <= 1 ? w / 2 : padX + (i / (pts.length - 1)) * (w - padX * 2);
      const y = h - padY - ((p.value - minV) / span) * (h - padY * 2);
      return { x, y, ...p };
    });

    if (mapped.length === 0) {
      return { linePath: '', areaPath: '', coords: [] };
    }

    // Smooth cubic bezier path
    let d = `M ${mapped[0].x} ${mapped[0].y}`;
    for (let i = 1; i < mapped.length; i += 1) {
      const prev = mapped[i - 1];
      const curr = mapped[i];
      const cx = (prev.x + curr.x) / 2;
      d += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
    }

    const last = mapped[mapped.length - 1];
    const first = mapped[0];
    const area = `${d} L ${last.x} ${h - 6} L ${first.x} ${h - 6} Z`;
    return { linePath: d, areaPath: area, coords: mapped };
  }, [active]);

  useEffect(() => {
    if (pathRef.current) {
      const len = pathRef.current.getTotalLength();
      setPathLen(Math.ceil(len) + 4);
    }
    setHoverIdx(null);
  }, [linePath]);

  // Sliding pill position for range tabs
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [pillStyle, setPillStyle] = useState<{ x: number; w: number }>({ x: 0, w: 0 });
  const activeTabIdx = Math.max(
    0,
    seriesList.findIndex((s) => s.id === active?.id),
  );

  useEffect(() => {
    const btn = tabRefs.current[activeTabIdx];
    const track = trackRef.current;
    if (!btn || !track) return;
    const tr = track.getBoundingClientRect();
    const br = btn.getBoundingClientRect();
    setPillStyle({ x: br.left - tr.left, w: br.width });
  }, [activeTabIdx, seriesList.length]);

  const hovered = hoverIdx !== null ? coords[hoverIdx] : null;

  if (!active) return null;

  return (
    <div className="surface-card card-lift border border-[#DCE6EF] bg-[#FFFFFF] p-6 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
      <div className="flex flex-wrap items-start justify-between gap-4">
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
                <span>{actionLabel || 'Details'}</span>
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

        {/* Sliding Pill Range Toggle */}
        <div
          ref={trackRef}
          role="tablist"
          aria-label="Chart range"
          className="relative inline-flex items-center rounded-full border border-[#DCE6EF] bg-[#F4F7FA] p-1 dark:border-[#1B3350] dark:bg-[#050D1A]"
        >
          {pillStyle.w > 0 && (
            <span
              aria-hidden="true"
              className="bg-brand-gradient pointer-events-none absolute left-0 top-1 bottom-1 rounded-full shadow-[0_4px_12px_-4px_rgba(30,136,229,0.5)]"
              style={{
                width: `${pillStyle.w}px`,
                transform: `translate3d(${pillStyle.x}px, 0, 0)`,
                transition: 'transform 260ms cubic-bezier(0.22,1,0.36,1), width 260ms cubic-bezier(0.22,1,0.36,1)',
              }}
            />
          )}
          {seriesList.map((s, idx) => {
            const isSelected = s.id === active.id;
            return (
              <button
                key={s.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveId(s.id)}
                className={`relative z-10 min-h-[32px] whitespace-nowrap rounded-full px-3.5 py-1 text-[13px] font-semibold transition-colors ${
                  isSelected
                    ? 'text-[#FFFFFF]'
                    : 'text-[#5B7186] hover:text-[#102A43] dark:text-[#9FB3C8] dark:hover:text-[#FFFFFF]'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Big Metric + Delta */}
      <div className="mt-4 flex flex-wrap items-baseline gap-3">
        <span className="text-[32px] leading-[40px] font-extrabold tracking-tight tabular-nums text-[#102A43] dark:text-[#FFFFFF]">
          <AnimatedValue key={active.id} value={active.total} />
        </span>
        <span className="text-[13px] font-semibold tabular-nums text-[#1565C0] dark:text-[#29B6F6]">
          {active.delta}
        </span>
        {hovered && (
          <span
            key={hovered.label}
            className="sm-pop-in bg-brand-gradient ml-auto rounded-full px-3 py-0.5 text-[13px] font-extrabold tabular-nums text-[#FFFFFF] shadow-[0_4px_12px_-4px_rgba(30,136,229,0.5)]"
          >
            {hovered.label}: {hovered.value}
          </span>
        )}
      </div>

      {/* Animated SVG Smooth Line Chart */}
      <div className="mt-4 overflow-hidden">
        <svg
          key={active.id}
          viewBox="0 0 520 156"
          className="h-[156px] w-full overflow-visible"
          role="img"
          aria-label={title}
        >
          <defs>
            <linearGradient id={`smLineGrad-${active.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1E88E5" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#29B6F6" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id={`smLineStroke-${active.id}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1E88E5" />
              <stop offset="100%" stopColor="#29B6F6" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal guide lines */}
          {[36, 78, 120].map((y) => (
            <line
              key={y}
              x1="12"
              y1={y}
              x2="508"
              y2={y}
              stroke="currentColor"
              strokeOpacity="0.08"
              strokeDasharray="4 6"
            />
          ))}

          {/* Soft area fade */}
          <path
            d={areaPath}
            fill={`url(#smLineGrad-${active.id})`}
            className="sm-area-fade"
          />

          {/* Main animated stroke */}
          <path
            ref={pathRef}
            d={linePath}
            fill="none"
            stroke={`url(#smLineStroke-${active.id})`}
            className="sm-line-draw"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              strokeDasharray: pathLen,
              strokeDashoffset: pathLen,
            }}
          />

          {/* Interactive dots popping staggered */}
          {coords.map((pt, i) => {
            const isHovered = hoverIdx === i;
            return (
              <g
                key={`${active.id}-${pt.label}`}
                style={{
                  transformOrigin: `${pt.x}px ${pt.y}px`,
                  animationDelay: `${180 + i * 55}ms`,
                }}
                className="sm-pop-in cursor-pointer"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                onClick={() => setHoverIdx((cur) => (cur === i ? null : i))}
              >
                <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isHovered ? 7 : 4.5}
                  className="fill-[#FFFFFF] stroke-[#1E88E5] dark:fill-[#0C1B2E] dark:stroke-[#29B6F6]"
                  strokeWidth={isHovered ? 3 : 2.5}
                  style={{ transition: 'transform 180ms cubic-bezier(0.34,1.56,0.64,1)' }}
                />
              </g>
            );
          })}
        </svg>

        <div className="mt-1 flex items-center justify-between px-3 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
          {active.points.map((pt, i) => (
            <button
              key={pt.label}
              type="button"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => setHoverIdx((cur) => (cur === i ? null : i))}
              className={`font-semibold transition-colors ${
                hoverIdx === i ? 'text-[#1565C0] dark:text-[#29B6F6]' : ''
              }`}
            >
              {pt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Organised small category bubbles (blue gradient / deep blue / neutral) gently floating.
 */
export interface BubbleItem {
  label: string;
  count: number;
  pct: number;
  tone: 'lime' | 'green' | 'neutral';
}

export function CategoryBubbleCluster({
  title,
  subtitle,
  items,
  to,
  actionLabel,
}: {
  title: string;
  subtitle?: string;
  items: BubbleItem[];
  to?: string;
  actionLabel?: string;
}) {
  const sizes = [96, 80, 68, 60];
  return (
    <div className="surface-card wave-card-alt card-lift flex h-full flex-col justify-between border border-[#DCE6EF] bg-[#FFFFFF] p-6 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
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
              <span>{actionLabel || 'Tasks'}</span>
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

      {/* Gentle floating bubble arrangement */}
      <div className="my-5 flex flex-wrap items-center justify-center gap-3">
        {items.slice(0, 4).map((b, idx) => {
          const size = sizes[idx] ?? 64;
          const colorCls =
            b.tone === 'lime'
              ? 'bg-brand-gradient text-[#FFFFFF] shadow-[0_10px_24px_-10px_rgba(30,136,229,0.6)]'
              : b.tone === 'green'
                ? 'bg-[#1565C0] text-[#FFFFFF] dark:bg-[#29B6F6] dark:text-[#050D1A]'
                : 'border border-[#DCE6EF] bg-[#F4F7FA] text-[#102A43] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#FFFFFF]';
          const floatCls = idx % 2 === 0 ? 'sm-bubble-float-a' : 'sm-bubble-float-b';
          const bubbleElem = (
            <div
              title={`${b.label}: ${b.count}`}
              style={{
                width: `${size}px`,
                height: `${size}px`,
                animationDelay: `${idx * 0.45}s`,
              }}
              className={`${floatCls} flex shrink-0 flex-col items-center justify-center rounded-full text-center transition-transform duration-200 hover:scale-105 ${colorCls}`}
            >
              <span className="text-[16px] leading-none font-extrabold tabular-nums">
                <AnimatedValue value={`${b.pct}%`} />
              </span>
              <span className="mt-1 max-w-[82%] truncate text-[11px] leading-tight font-semibold opacity-90">
                {b.label}
              </span>
            </div>
          );

          if (to) {
            return (
              <Link key={b.label} to={to} className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] rounded-full">
                {bubbleElem}
              </Link>
            );
          }

          return <React.Fragment key={b.label}>{bubbleElem}</React.Fragment>;
        })}
      </div>

      {/* Compact legend rows */}
      <ul className="space-y-2 border-t border-[#DCE6EF] pt-3 dark:border-[#1B3350]">
        {items.slice(0, 4).map((b) => (
          <li
            key={b.label}
            className="flex items-center justify-between text-[13px] font-semibold"
          >
            <span className="truncate text-[#5B7186] dark:text-[#9FB3C8]">{b.label}</span>
            <span className="tabular-nums text-[#102A43] dark:text-[#FFFFFF]">
              <AnimatedValue value={b.count} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Slow horizontal marquee strip of features (pauses on hover, flat on reduced motion).
 */
export function FeatureMarquee({ items }: { items: string[] }) {
  const repeated = [...items, ...items];
  return (
    <div
      className="sm-marquee-wrap overflow-hidden border-y border-[#DCE6EF] bg-[#FFFFFF] py-4 dark:border-[#1B3350] dark:bg-[#0C1B2E]"
      aria-label="Key capabilities"
    >
      <div className="sm-marquee-track items-center gap-8 px-4">
        {repeated.map((item, idx) => (
          <span
            key={`${item}-${idx}`}
            className="inline-flex shrink-0 items-center gap-8 whitespace-nowrap text-[14px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]"
          >
            <span>{item}</span>
            <span
              aria-hidden="true"
              className="bg-brand-gradient h-2 w-2 rounded-full"
            />
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Pointer + scroll parallax container for the Landing hero layered cards.
 * Disabled cleanly on touch devices & prefers-reduced-motion.
 */
export function HeroParallaxStage({
  children,
  floatingTopLeft,
  floatingBottomRight,
}: {
  children: React.ReactNode;
  floatingTopLeft: React.ReactNode;
  floatingBottomRight: React.ReactNode;
}) {
  const reduced = usePrefersReducedMotion();
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    if (reduced || typeof window === 'undefined') return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setScrollY(Math.min(360, window.scrollY));
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, [reduced]);

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setPointer({ x: nx, y: ny });
  };

  const onLeave = () => setPointer({ x: 0, y: 0 });

  const layerATransform = reduced
    ? undefined
    : `translate3d(${(pointer.x * -18).toFixed(1)}px, ${(pointer.y * -14 - scrollY * 0.06).toFixed(1)}px, 0)`;
  const layerBTransform = reduced
    ? undefined
    : `translate3d(${(pointer.x * 20).toFixed(1)}px, ${(pointer.y * 14 + scrollY * 0.05).toFixed(1)}px, 0)`;

  return (
    <div
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className="relative mx-auto w-full max-w-md py-6 lg:ml-auto lg:py-8"
    >
      {/* Floating mini card 1 (top-left depth layer) */}
      <div
        style={{
          transform: layerATransform,
          transition: 'transform 320ms cubic-bezier(0.22,1,0.36,1)',
        }}
        className="pointer-events-none absolute -left-4 top-0 z-20 hidden sm:block lg:-left-10"
      >
        {floatingTopLeft}
      </div>

      {/* Main focal lime Today card */}
      <div className="relative z-10">{children}</div>

      {/* Floating mini card 2 (bottom-right depth layer) */}
      <div
        style={{
          transform: layerBTransform,
          transition: 'transform 320ms cubic-bezier(0.22,1,0.36,1)',
        }}
        className="pointer-events-none absolute -right-3 bottom-0 z-20 hidden sm:block lg:-right-6"
      >
        {floatingBottomRight}
      </div>
    </div>
  );
}
