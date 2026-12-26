import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { usePreferences } from '../../app/providers';

export interface BackButtonProps {
  /** Route to navigate to when there is no prior in-app history entry. */
  fallbackTo?: string;
  /** Optional custom handler (e.g. returning to a previous in-page Admin view). */
  onClick?: () => void;
  className?: string;
}

/**
 * Unified, accessible Back button used on inner/sub pages only (never on
 * landing or logged-in dashboard roots).
 */
export function BackButton({ fallbackTo = '/', onClick, className = '' }: BackButtonProps) {
  const { language } = usePreferences();
  const navigate = useNavigate();
  const isBn = language === 'bn';
  const label = isBn ? 'ফিরে যান' : 'Back';

  const handleBack = () => {
    if (onClick) {
      onClick();
      return;
    }
    const state = window.history.state as { idx?: number } | null;
    if (state && typeof state.idx === 'number' && state.idx > 0) {
      navigate(-1);
      return;
    }
    navigate(fallbackTo, { replace: true });
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label={label}
      className={`group inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-[#DCE6EF] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#102A43] shadow-sm transition-all duration-150 hover:border-[#1E88E5]/60 hover:bg-[#E3F2FD]/60 hover:text-[#1565C0] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] focus-visible:ring-offset-2 dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-white dark:hover:border-[#29B6F6]/60 dark:hover:bg-[#1E88E5]/20 dark:hover:text-[#7DD3FC] dark:focus-visible:ring-offset-[#050D1A] ${className}`}
    >
      <ArrowLeft
        className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:-translate-x-0.5"
        aria-hidden="true"
      />
      <span>{label}</span>
    </button>
  );
}
