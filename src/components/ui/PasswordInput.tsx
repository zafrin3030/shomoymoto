import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { usePreferences } from '../../app/providers';

export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /** Optional override labels; defaults to BN/EN based on app language preference. */
  showPasswordLabel?: string;
  hidePasswordLabel?: string;
}

/**
 * Shared accessible password field with an independent show/hide toggle.
 * - Always defaults to hidden (`type="password"`).
 * - Uses explicit `pl-4 pr-14` so typed text never runs under the 44x44px button.
 * - Prevents accidental form submission (`type="button"`) and input blur (`onMouseDown`).
 * - Pure blue-cyan styling in light and dark modes, zero purple.
 */
export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput(
    {
      id,
      className = '',
      showPasswordLabel,
      hidePasswordLabel,
      disabled,
      ...props
    },
    ref,
  ) {
    const { language } = usePreferences();
    const isBn = language === 'bn';
    const generatedId = useId();
    const inputId = id ?? generatedId;

    const [visible, setVisible] = useState(false);

    const showLabel = showPasswordLabel ?? (isBn ? 'পাসওয়ার্ড দেখান' : 'Show password');
    const hideLabel = hidePasswordLabel ?? (isBn ? 'পাসওয়ার্ড লুকান' : 'Hide password');
    const activeLabel = visible ? hideLabel : showLabel;

    return (
      <div className="relative flex w-full items-center">
        <input
          {...props}
          ref={ref}
          id={inputId}
          type={visible ? 'text' : 'password'}
          disabled={disabled}
          className={`min-h-[48px] w-full rounded-full border border-[#DCE6EF] bg-[#FFFFFF] py-2 pl-4 pr-14 text-[16px] leading-[1.55] font-normal text-[#102A43] placeholder:text-[#5B7186]/70 transition-colors focus:border-[#1E88E5] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#FFFFFF] dark:placeholder:text-[#9FB3C8]/65 dark:focus:border-[#29B6F6] ${className}`}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={activeLabel}
          title={activeLabel}
          aria-pressed={visible}
          aria-controls={inputId}
          onMouseDown={(e) => {
            // Keep focus inside the password input when toggling on mouse/touch
            e.preventDefault();
          }}
          onClick={() => {
            if (disabled) return;
            setVisible((prev) => !prev);
          }}
          className="pointer-events-auto absolute right-1 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 cursor-pointer touch-manipulation items-center justify-center rounded-full text-[#1565C0] transition-colors hover:bg-[#1E88E5]/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E88E5] active:bg-[#1E88E5]/20 disabled:cursor-not-allowed disabled:opacity-50 dark:text-[#29B6F6] dark:hover:bg-[#29B6F6]/16 dark:focus-visible:ring-[#29B6F6] dark:active:bg-[#29B6F6]/24"
        >
          {visible ? (
            <EyeOff className="pointer-events-none h-5 w-5" aria-hidden="true" />
          ) : (
            <Eye className="pointer-events-none h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>
    );
  },
);
