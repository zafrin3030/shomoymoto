import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, MoreHorizontal } from 'lucide-react';

export interface WaveNavItem {
  to: string;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

/**
 * Desktop Centre Organic Wave Pill Navbar
 * Options sit inside a glass wave-shaped pill; active option sits in a
 * slightly raised lime pill that slides smoothly between items.
 */
export function DesktopWaveNav({
  items,
  moreLabel,
  moreOpen,
  onToggleMore,
  moreContent,
}: {
  items: WaveNavItem[];
  moreLabel: string;
  moreOpen: boolean;
  onToggleMore: () => void;
  moreContent?: React.ReactNode;
}) {
  const location = useLocation();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [pill, setPill] = useState<{ x: number; w: number; visible: boolean }>({
    x: 0,
    w: 0,
    visible: false,
  });

  const activeIdx = items.findIndex((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
  );

  useEffect(() => {
    const update = () => {
      if (activeIdx < 0) {
        setPill((p) => ({ ...p, visible: false }));
        return;
      }
      const el = linkRefs.current[activeIdx];
      const track = trackRef.current;
      if (!el || !track) return;
      const tr = track.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      setPill({ x: er.left - tr.left, w: er.width, visible: true });
    };
    const raf = requestAnimationFrame(update);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', update);
    };
  }, [activeIdx, items]);

  return (
    <nav
      ref={trackRef}
      aria-label="Workspace navigation"
      className="wave-nav-pill relative hidden items-center gap-1 px-2 py-1.5 md:flex"
    >
      {/* Subtle curved wave crest accent inside top edge */}
      <svg
        aria-hidden="true"
        viewBox="0 0 320 12"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-4 top-0 h-[10px] w-[calc(100%-2rem)] text-[#1E88E5]/[0.07] dark:text-[#29B6F6]/[0.08]"
      >
        <path d="M0,10 C80,0 160,12 240,2 C280,-1 300,6 320,8 L320,0 L0,0 Z" fill="currentColor" />
      </svg>

      {/* Sliding raised blue-cyan gradient active pill */}
      {pill.visible && (
        <span
          aria-hidden="true"
          className="bg-brand-gradient pointer-events-none absolute left-0 -top-0.5 bottom-2 z-0 rounded-[24px_14px_24px_14px] shadow-[0_8px_20px_-6px_rgba(30,136,229,0.52)]"
          style={{
            width: `${pill.w}px`,
            transform: `translate3d(${pill.x}px, 0, 0)`,
            transition:
              'transform 340ms cubic-bezier(0.34, 1.56, 0.64, 1), width 300ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      )}

      {items.map((item, idx) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            ref={(el) => {
              linkRefs.current[idx] = el;
            }}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `sm-nav-item relative z-10 inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-[13px] font-semibold transition-transform ${
                isActive
                  ? '-translate-y-0.5 font-extrabold text-[#FFFFFF]'
                  : 'text-[#5B7186] hover:text-[#102A43] dark:text-[#9FB3C8] dark:hover:text-[#FFFFFF]'
              }`
            }
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}

      <div className="relative z-10">
        <button
          type="button"
          onClick={onToggleMore}
          aria-expanded={moreOpen}
          className="sm-nav-item inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-4 py-2 text-[13px] font-semibold text-[#5B7186] hover:text-[#102A43] dark:text-[#9FB3C8] dark:hover:text-[#FFFFFF]"
        >
          {moreLabel}
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-200 ${moreOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
        {moreContent}
      </div>
    </nav>
  );
}

/**
 * Mobile Floating Wave Bottom Pill Nav (Planable Phone 2 reference)
 * Translucent frosted wave pill with a glowing blue–cyan gradient active circle.
 * Fits cleanly within the 15% mobile bottom safe zone with 44px+ touch targets.
 */
export function MobileWaveNav({
  items,
  moreLabel,
  moreOpen,
  onToggleMore,
}: {
  items: WaveNavItem[];
  moreLabel: string;
  moreOpen: boolean;
  onToggleMore: () => void;
}) {
  const location = useLocation();
  const totalSlots = items.length + 1;

  const routeIdx = items.findIndex((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
  );
  const activeSlot = moreOpen ? items.length : routeIdx;
  const slotWidthPct = 100 / totalSlots;

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-3 left-3 right-3 z-40 mx-auto max-w-[396px] md:hidden"
    >
      <div className="relative h-[64px] w-full">
        {/* Frosted glass wave capsule shell */}
        <div
          aria-hidden="true"
          className="wave-nav-pill pointer-events-none absolute inset-0 overflow-hidden rounded-[32px]"
        >
          <svg
            viewBox="0 0 400 22"
            preserveAspectRatio="none"
            className="absolute inset-x-0 top-0 h-[16px] w-full text-[#1E88E5]/[0.1] dark:text-[#29B6F6]/[0.14]"
          >
            <path d="M0,12 C75,0 140,22 220,8 C300,-4 350,18 400,6 L400,0 L0,0 Z" fill="currentColor" />
          </svg>
        </div>

        {/* Smoothly gliding glowing blue–cyan active circle */}
        {activeSlot >= 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-full"
          >
            <div
              style={{
                width: `${slotWidthPct}%`,
                transform: `translate3d(${activeSlot * 100}%, 0, 0)`,
                transition: 'transform 340ms cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
              className="flex h-full items-start justify-center"
            >
              <span className="bg-brand-gradient -mt-2 h-[44px] w-[44px] rounded-full ring-[3px] ring-[#F4F7FA] shadow-[0_8px_22px_-4px_rgba(30,136,229,0.68)] dark:ring-[#050D1A]" />
            </div>
          </div>
        )}

        {/* Interactive slots inside the frosted capsule */}
        <div className="relative z-10 flex h-full items-center justify-between px-1">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className="sm-nav-item flex h-full min-h-[44px] flex-1 flex-col items-center justify-end pb-1.5 text-center"
              >
                {({ isActive }) => {
                  const highlighted = isActive && !moreOpen;
                  return (
                    <>
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-full transition-transform duration-300 ${
                          highlighted
                            ? '-translate-y-[11px] text-[#FFFFFF]'
                            : 'translate-y-0 text-[#5B7186] dark:text-[#9FB3C8]'
                        }`}
                        style={{ transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }}
                      >
                        <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
                      </span>
                      <span
                        className={`-mt-1 whitespace-nowrap text-[10.5px] leading-[12px] ${
                          highlighted
                            ? 'font-extrabold text-[#1565C0] dark:text-[#29B6F6]'
                            : 'font-semibold text-[#5B7186] dark:text-[#9FB3C8]'
                        }`}
                      >
                        {item.mobileLabel}
                      </span>
                    </>
                  );
                }}
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={onToggleMore}
            className="sm-nav-item flex h-full min-h-[44px] flex-1 flex-col items-center justify-end pb-1.5 text-center"
          >
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-full transition-transform duration-300 ${
                moreOpen
                  ? '-translate-y-[11px] text-[#FFFFFF]'
                  : 'translate-y-0 text-[#5B7186] dark:text-[#9FB3C8]'
              }`}
              style={{ transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }}
            >
              <MoreHorizontal className="h-[19px] w-[19px]" aria-hidden="true" />
            </span>
            <span
              className={`-mt-1 whitespace-nowrap text-[10.5px] leading-[12px] ${
                moreOpen
                  ? 'font-extrabold text-[#1565C0] dark:text-[#29B6F6]'
                  : 'font-semibold text-[#5B7186] dark:text-[#9FB3C8]'
              }`}
            >
              {moreLabel}
            </span>
          </button>
        </div>
      </div>
    </nav>
  );
}
