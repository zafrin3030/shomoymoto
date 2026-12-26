import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Briefcase } from 'lucide-react';
import { usePrefersReducedMotion } from '../../components/ui/Motion';
import {
  formatCompactNumber,
  formatLocaleNumber,
  toLocaleDigits,
  type AdminCategoryShare,
  type AdminSeriesPoint,
} from './adminData';

/**
 * Compact blue-cyan wave sparkline used inside secondary KPI cards.
 */
export function AdminSparkline({
  values,
  idSuffix,
}: {
  values: number[];
  idSuffix: string;
}) {
  const reduced = usePrefersReducedMotion();
  const pathRef = useRef<SVGPathElement | null>(null);
  const [pathLen, setPathLen] = useState(200);

  const { linePath, areaPath } = useMemo(() => {
    const w = 160;
    const h = 44;
    const maxV = Math.max(1, ...values);
    const minV = Math.min(...values) * 0.8;
    const span = Math.max(1, maxV - minV);
    const pts = values.map((v, i) => ({
      x: values.length <= 1 ? w / 2 : (i / (values.length - 1)) * w,
      y: h - 4 - ((v - minV) / span) * (h - 10),
    }));
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i += 1) {
      const p = pts[i - 1];
      const c = pts[i];
      const cx = (p.x + c.x) / 2;
      d += ` C ${cx} ${p.y}, ${cx} ${c.y}, ${c.x} ${c.y}`;
    }
    return {
      linePath: d,
      areaPath: `${d} L ${w} ${h} L 0 ${h} Z`,
    };
  }, [values]);

  useEffect(() => {
    if (pathRef.current) {
      setPathLen(Math.ceil(pathRef.current.getTotalLength()) + 4);
    }
  }, [linePath]);

  return (
    <svg viewBox="0 0 160 44" className="h-11 w-full overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={`admSparkFill-${idSuffix}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#29B6F6" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#1E88E5" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id={`admSparkLine-${idSuffix}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#1E88E5" />
          <stop offset="100%" stopColor="#29B6F6" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#admSparkFill-${idSuffix})`} className="sm-area-fade" />
      <path
        ref={pathRef}
        d={linePath}
        fill="none"
        stroke={`url(#admSparkLine-${idSuffix})`}
        strokeWidth="2.5"
        strokeLinecap="round"
        style={
          reduced
            ? undefined
            : {
                strokeDasharray: pathLen,
                strokeDashoffset: pathLen,
              }
        }
        className={reduced ? '' : 'sm-line-draw'}
      />
    </svg>
  );
}

/**
 * Combined blue-cyan bar + flowing smooth wave chart for Web Admin dashboard.
 */
export function AdminGrowthComboChart({
  points,
  isBn,
  rangeKey,
}: {
  points: AdminSeriesPoint[];
  isBn: boolean;
  rangeKey: string;
}) {
  const reduced = usePrefersReducedMotion();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const pathRef = useRef<SVGPathElement | null>(null);
  const [pathLen, setPathLen] = useState(900);

  const w = 640;
  const h = 210;
  const padX = 24;
  const topLineY = 18;
  const baselineY = h - 28;
  const chartH = baselineY - topLineY;

  const { linePath, areaPath, coords } = useMemo(() => {
    const maxV = Math.max(100, ...points.map((p) => Math.max(p.barValue, p.lineValue)));
    const mapped = points.map((p, i) => {
      const step = points.length <= 1 ? 0 : (w - padX * 2) / (points.length - 1);
      const x = points.length <= 1 ? w / 2 : padX + i * step;
      const lineY = baselineY - (p.lineValue / maxV) * (chartH * 0.92);
      const barH = (p.barValue / maxV) * (chartH * 0.72);
      return { ...p, x, lineY, barH };
    });

    if (mapped.length === 0) return { linePath: '', areaPath: '', coords: [] };
    let d = `M ${mapped[0].x} ${mapped[0].lineY}`;
    for (let i = 1; i < mapped.length; i += 1) {
      const prev = mapped[i - 1];
      const curr = mapped[i];
      const cx = (prev.x + curr.x) / 2;
      d += ` C ${cx} ${prev.lineY}, ${cx} ${curr.lineY}, ${curr.x} ${curr.lineY}`;
    }
    const area = `${d} L ${mapped[mapped.length - 1].x} ${baselineY} L ${mapped[0].x} ${baselineY} Z`;
    return { linePath: d, areaPath: area, coords: mapped };
  }, [points, baselineY, chartH]);

  useEffect(() => {
    if (pathRef.current) {
      setPathLen(Math.ceil(pathRef.current.getTotalLength()) + 8);
    }
    setHoverIdx(null);
  }, [linePath, rangeKey]);

  const hovered = hoverIdx !== null ? coords[hoverIdx] : null;
  const barWidth = points.length > 9 ? 16 : 26;

  return (
    <div className="relative w-full">
      {hovered && (
        <div
          key={`${rangeKey}-${hovered.labelEn}`}
          className="sm-pop-in bg-brand-gradient pointer-events-none absolute right-2 top-0 z-20 rounded-full px-3 py-1 text-[12px] font-bold tabular-nums text-white shadow-[0_8px_20px_-6px_rgba(30,136,229,0.55)]"
        >
          {isBn ? hovered.labelBn : hovered.labelEn} ·{' '}
          {toLocaleDigits(hovered.lineValue, isBn)}%
        </div>
      )}

      <svg
        key={rangeKey}
        viewBox={`0 0 ${w} ${h}`}
        className="h-[205px] w-full overflow-visible sm:h-[225px]"
        role="img"
        aria-label={isBn ? 'ব্যবহারকারী বৃদ্ধি ও কার্যক্রম চার্ট' : 'User growth and activity chart'}
      >
        <defs>
          <linearGradient id={`admComboArea-${rangeKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#29B6F6" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#1E88E5" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id={`admComboStroke-${rangeKey}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1E88E5" />
            <stop offset="100%" stopColor="#29B6F6" />
          </linearGradient>
          <linearGradient id={`admBarDeep-${rangeKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E88E5" />
            <stop offset="100%" stopColor="#0D47A1" />
          </linearGradient>
          <linearGradient id={`admBarCyan-${rangeKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#29B6F6" />
            <stop offset="100%" stopColor="#1565C0" />
          </linearGradient>
        </defs>

        {/* Subtle guide lines */}
        {[0.25, 0.5, 0.75, 1].map((t) => {
          const y = baselineY - t * chartH * 0.92;
          return (
            <line
              key={t}
              x1="12"
              y1={y}
              x2={w - 12}
              y2={y}
              stroke="currentColor"
              strokeOpacity="0.08"
              strokeDasharray="4 6"
            />
          );
        })}

        {/* Wave area glow */}
        <path d={areaPath} fill={`url(#admComboArea-${rangeKey})`} className="sm-area-fade" />

        {/* Vertical bars rising with staggered animation */}
        {coords.map((pt, i) => {
          const isHovered = hoverIdx === i;
          const fill = i % 2 === 0 ? `url(#admBarDeep-${rangeKey})` : `url(#admBarCyan-${rangeKey})`;
          return (
            <g
              key={`bar-${rangeKey}-${pt.labelEn}`}
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => setHoverIdx((cur) => (cur === i ? null : i))}
            >
              <rect
                x={pt.x - barWidth / 2}
                y={baselineY - pt.barH}
                width={barWidth}
                height={pt.barH}
                rx={barWidth / 2}
                fill={fill}
                opacity={hoverIdx === null || isHovered ? 0.92 : 0.42}
                style={{
                  transformOrigin: `${pt.x}px ${baselineY}px`,
                  transition: reduced
                    ? 'opacity 180ms ease'
                    : 'opacity 200ms ease, transform 520ms cubic-bezier(0.22,1,0.36,1)',
                  animation: reduced
                    ? undefined
                    : `smBarGrow 560ms cubic-bezier(0.22,1,0.36,1) ${i * 38}ms both`,
                }}
              />
            </g>
          );
        })}

        {/* Smooth wave line */}
        <path
          ref={pathRef}
          d={linePath}
          fill="none"
          stroke={`url(#admComboStroke-${rangeKey})`}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={
            reduced
              ? undefined
              : {
                  strokeDasharray: pathLen,
                  strokeDashoffset: pathLen,
                }
          }
          className={reduced ? '' : 'sm-line-draw'}
        />

        {/* Interactive dots */}
        {coords.map((pt, i) => {
          const isHovered = hoverIdx === i;
          return (
            <g
              key={`dot-${rangeKey}-${pt.labelEn}`}
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => setHoverIdx((cur) => (cur === i ? null : i))}
            >
              <circle cx={pt.x} cy={pt.lineY} r="14" fill="transparent" />
              <circle
                cx={pt.x}
                cy={pt.lineY}
                r={isHovered ? 6 : 3.5}
                className="fill-white stroke-[#1E88E5] dark:fill-[#0C1B2E] dark:stroke-[#29B6F6]"
                strokeWidth={isHovered ? 3 : 2}
              />
            </g>
          );
        })}

        {/* X axis labels */}
        {coords.map((pt, i) => (
          <text
            key={`lbl-${rangeKey}-${pt.labelEn}`}
            x={pt.x}
            y={h - 6}
            textAnchor="middle"
            className={`text-[11px] font-semibold ${
              hoverIdx === i
                ? 'fill-[#1565C0] dark:fill-[#29B6F6]'
                : 'fill-[#5B7186] dark:fill-[#9FB3C8]'
            }`}
          >
            {isBn ? pt.labelBn : pt.labelEn}
          </text>
        ))}
      </svg>
    </div>
  );
}

/**
 * Semi-circular blue-cyan arc gauge inside the dark navy right-side Weekly Activity card.
 */
export function AdminWeeklyArcGauge({
  verifiedPct,
  pendingPct,
  isBn,
}: {
  verifiedPct: number;
  pendingPct: number;
  isBn: boolean;
}) {
  const reduced = usePrefersReducedMotion();
  const radius = 64;
  const semiCircumference = Math.PI * radius;
  const clampedVerified = Math.min(100, Math.max(0, verifiedPct));
  const verifiedDash = (clampedVerified / 100) * semiCircumference;

  return (
    <div className="relative mx-auto flex w-full max-w-[220px] flex-col items-center">
      <svg viewBox="0 0 180 108" className="w-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id="admArcGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1E88E5" />
            <stop offset="100%" stopColor="#29B6F6" />
          </linearGradient>
        </defs>
        {/* Track */}
        <path
          d="M 26 92 A 64 64 0 0 1 154 92"
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="16"
          strokeLinecap="round"
        />
        {/* Active arc */}
        <path
          d="M 26 92 A 64 64 0 0 1 154 92"
          fill="none"
          stroke="url(#admArcGrad)"
          strokeWidth="16"
          strokeLinecap="round"
          strokeDasharray={`${verifiedDash} ${semiCircumference}`}
          style={{
            transition: reduced ? 'none' : 'stroke-dasharray 750ms cubic-bezier(0.22,1,0.36,1)',
          }}
        />
      </svg>

      {/* Center white icon badge */}
      <div className="absolute bottom-3 left-1/2 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full bg-white text-[#1565C0] shadow-[0_8px_20px_-6px_rgba(41,182,246,0.65)]">
        <Briefcase className="h-5 w-5" aria-hidden="true" />
      </div>

      {/* Left / Right percentages */}
      <div className="-mt-1 flex w-full items-center justify-between px-1 text-[13px] font-bold tabular-nums text-white">
        <span>{toLocaleDigits(clampedVerified, isBn)}%</span>
        <span className="text-[#7DD3FC]">{toLocaleDigits(pendingPct, isBn)}%</span>
      </div>
    </div>
  );
}

/**
 * Compact waveform strip in the dark right-side Weekly Activity card.
 */
export function AdminMiniBars() {
  const heights = [38, 62, 48, 86, 54, 72, 92, 46, 68, 76, 58, 88, 64, 96, 52, 70, 82, 44, 60, 78];
  return (
    <div className="flex h-10 items-end justify-between gap-1" aria-hidden="true">
      {heights.map((h, i) => (
        <span
          key={i}
          className="w-1.5 rounded-full bg-gradient-to-t from-[#1E88E5]/55 to-[#29B6F6]"
          style={{
            height: `${h}%`,
            animation: `smBarGrow 520ms cubic-bezier(0.22,1,0.36,1) ${i * 22}ms both`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Deep blue-cyan gradient wave card for Mobile Admin Analytics (matches reference #2 left screen).
 */
export function AdminMobileGradientWave({
  points,
  deltaPct,
  isBn,
}: {
  points: AdminSeriesPoint[];
  deltaPct: number;
  isBn: boolean;
}) {
  const reduced = usePrefersReducedMotion();
  const pathRef = useRef<SVGPathElement | null>(null);
  const [pathLen, setPathLen] = useState(480);

  const w = 320;
  const h = 132;
  const { linePath, areaPath, lastPt, coords } = useMemo(() => {
    const maxV = Math.max(100, ...points.map((p) => p.lineValue));
    const minV = Math.min(...points.map((p) => p.lineValue)) * 0.72;
    const span = Math.max(1, maxV - minV);
    const mapped = points.map((p, i) => ({
      ...p,
      x: points.length <= 1 ? w / 2 : 14 + (i / (points.length - 1)) * (w - 28),
      y: h - 30 - ((p.lineValue - minV) / span) * (h - 56),
    }));
    if (mapped.length === 0) {
      return { linePath: '', areaPath: '', lastPt: { x: 0, y: 0 }, coords: [] };
    }
    let d = `M ${mapped[0].x} ${mapped[0].y}`;
    for (let i = 1; i < mapped.length; i += 1) {
      const prev = mapped[i - 1];
      const curr = mapped[i];
      const cx = (prev.x + curr.x) / 2;
      d += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
    }
    return {
      linePath: d,
      areaPath: `${d} L ${mapped[mapped.length - 1].x} ${h - 22} L ${mapped[0].x} ${h - 22} Z`,
      lastPt: mapped[mapped.length - 1],
      coords: mapped,
    };
  }, [points]);

  useEffect(() => {
    if (pathRef.current) {
      setPathLen(Math.ceil(pathRef.current.getTotalLength()) + 6);
    }
  }, [linePath]);

  // Show up to 5 evenly spaced x-axis labels
  const labelIndices = useMemo(() => {
    if (coords.length <= 5) return coords.map((_, i) => i);
    const out: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      out.push(Math.round((i * (coords.length - 1)) / 4));
    }
    return Array.from(new Set(out));
  }, [coords]);

  return (
    <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#0B3C82] via-[#1565C0] to-[#29B6F6] p-4 shadow-[0_18px_36px_-14px_rgba(30,136,229,0.65)]">
      <div className="mb-1 flex justify-end">
        <span className="inline-flex items-center rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#1565C0] shadow-sm">
          ↑ +{toLocaleDigits(deltaPct, isBn)}%
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-[132px] w-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id="admMobWaveArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#admMobWaveArea)" className="sm-area-fade" />
        <path
          ref={pathRef}
          d={linePath}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={
            reduced
              ? undefined
              : {
                  strokeDasharray: pathLen,
                  strokeDashoffset: pathLen,
                }
          }
          className={reduced ? '' : 'sm-line-draw'}
        />
        <circle cx={lastPt.x} cy={lastPt.y} r="7" fill="rgba(255,255,255,0.28)" />
        <circle cx={lastPt.x} cy={lastPt.y} r="3.8" fill="#FFFFFF" />
        {labelIndices.map((idx) => {
          const pt = coords[idx];
          if (!pt) return null;
          return (
            <text
              key={pt.labelEn}
              x={pt.x}
              y={h - 4}
              textAnchor="middle"
              className="fill-white/85 text-[10px] font-semibold"
            >
              {isBn ? pt.labelBn : pt.labelEn}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Rounded blue-cyan vertical bars for Mobile Admin Analytics (matches reference #2 center screen).
 */
export function AdminMobileWeeklyBars({
  bars,
  isBn,
}: {
  bars: { labelEn: string; labelBn: string; value: number }[];
  isBn: boolean;
}) {
  const maxV = Math.max(1, ...bars.map((b) => b.value));
  const peakIdx = bars.reduce((best, b, i) => (b.value > bars[best].value ? i : best), 0);

  return (
    <div className="flex h-[156px] items-end justify-between gap-2.5 px-1 pt-2">
      {bars.map((b, i) => {
        const pct = Math.max(22, Math.round((b.value / maxV) * 100));
        const isPeak = i === peakIdx;
        return (
          <div key={b.labelEn} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
            <div className="flex w-full flex-1 items-end justify-center">
              <div
                className={`w-full max-w-[26px] rounded-full transition-transform duration-300 hover:scale-y-105 ${
                  isPeak
                    ? 'bg-gradient-to-b from-[#0D47A1] to-[#1E88E5] shadow-[0_8px_18px_-6px_rgba(13,71,161,0.55)]'
                    : 'bg-gradient-to-b from-[#29B6F6] to-[#1E88E5]'
                }`}
                style={{
                  height: `${pct}%`,
                  transformOrigin: 'bottom center',
                  animation: `smBarGrow 520ms cubic-bezier(0.22,1,0.36,1) ${i * 45}ms both`,
                }}
                title={`${isBn ? b.labelBn : b.labelEn}: ${toLocaleDigits(b.value, isBn)}`}
              />
            </div>
            <span
              className={`text-[11px] font-semibold ${
                isPeak
                  ? 'text-[#1565C0] dark:text-[#29B6F6]'
                  : 'text-[#5B7186] dark:text-[#9FB3C8]'
              }`}
            >
              {isBn ? b.labelBn : b.labelEn}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Overlapping blue-cyan proportional category rings (matches reference #2 right screen).
 */
export function AdminCategoryRings({
  items,
  isBn,
}: {
  items: AdminCategoryShare[];
  isBn: boolean;
}) {
  const first = items[0] ?? { id: 'gov', labelEn: 'Government', labelBn: 'সরকারি', pct: 51, count: 0 };
  const second = items[1] ?? { id: 'bank', labelEn: 'Banking', labelBn: 'ব্যাংকিং', pct: 29, count: 0 };
  const third = items[2] ?? {
    id: 'edu',
    labelEn: 'Education & More',
    labelBn: 'শিক্ষা ও অন্যান্য',
    pct: 20,
    count: 0,
  };

  return (
    <div className="relative mx-auto h-[230px] w-full max-w-[300px]">
      {/* Primary large circle */}
      <div
        className="sm-bubble-float-a absolute left-1/2 top-1 flex h-[142px] w-[142px] -translate-x-1/2 flex-col items-center justify-center rounded-full bg-gradient-to-br from-[#0D47A1] to-[#1E88E5] text-center text-white shadow-[0_14px_30px_-10px_rgba(13,71,161,0.55)]"
      >
        <span className="text-[28px] leading-none font-extrabold tabular-nums">
          {toLocaleDigits(first.pct, isBn)}%
        </span>
        <span className="mt-1.5 max-w-[82%] truncate text-[12px] font-semibold text-white/95">
          {isBn ? first.labelBn : first.labelEn}
        </span>
        <span className="mt-0.5 text-[11px] font-medium text-white/80 tabular-nums">
          {formatLocaleNumber(first.count, isBn)}
        </span>
      </div>

      {/* Bottom-left cyan circle */}
      <div
        className="sm-bubble-float-b absolute bottom-2 left-3 flex h-[112px] w-[112px] flex-col items-center justify-center rounded-full border-2 border-white/80 bg-gradient-to-br from-[#29B6F6] to-[#0284C7] text-center text-white shadow-[0_12px_26px_-10px_rgba(41,182,246,0.6)] dark:border-[#0C1B2E]"
      >
        <span className="text-[22px] leading-none font-extrabold tabular-nums">
          {toLocaleDigits(second.pct, isBn)}%
        </span>
        <span className="mt-1 max-w-[84%] truncate text-[11px] font-semibold text-white/95">
          {isBn ? second.labelBn : second.labelEn}
        </span>
        <span className="text-[10px] font-medium text-white/80 tabular-nums">
          {formatLocaleNumber(second.count, isBn)}
        </span>
      </div>

      {/* Bottom-right soft sky-blue circle */}
      <div
        className="sm-bubble-float-a absolute bottom-4 right-3 flex h-[98px] w-[98px] flex-col items-center justify-center rounded-full border-2 border-white/80 bg-gradient-to-br from-[#4FC3F7] to-[#1E88E5] text-center text-white shadow-[0_10px_22px_-10px_rgba(30,136,229,0.5)] dark:border-[#0C1B2E]"
        style={{ animationDelay: '0.6s' }}
      >
        <span className="text-[19px] leading-none font-extrabold tabular-nums">
          {toLocaleDigits(third.pct, isBn)}%
        </span>
        <span className="mt-1 max-w-[86%] truncate text-[10px] font-semibold leading-tight text-white/95">
          {isBn ? third.labelBn : third.labelEn}
        </span>
        <span className="text-[10px] font-medium text-white/80 tabular-nums">
          {formatLocaleNumber(third.count, isBn)}
        </span>
      </div>
    </div>
  );
}

/**
 * Helper to format count-up target numbers cleanly in Bangla or English mode.
 */
export function AdminLocalizedCount({
  value,
  isBn,
  compact = false,
}: {
  value: number;
  isBn: boolean;
  compact?: boolean;
}) {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(() => (reduced ? value : 0));

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 680;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3.2);
      setDisplay(value * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else setDisplay(value);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);

  const rounded = Math.round(display);
  return (
    <>{compact ? formatCompactNumber(rounded, isBn) : formatLocaleNumber(rounded, isBn)}</>
  );
}
