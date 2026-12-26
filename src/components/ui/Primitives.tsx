import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, X } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'lime' | 'green' | 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  const base =
    'sm-btn inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    lime: 'sm-btn-brand bg-brand-gradient text-[#FFFFFF] border border-transparent hover:brightness-105',
    green: 'bg-[#0F7A46] text-[#FFFFFF] hover:opacity-90 dark:bg-[#32D583] dark:text-[#050D1A]',
    primary:
      'bg-[#102A43] text-[#FFFFFF] hover:opacity-90 dark:bg-[#FFFFFF] dark:text-[#050D1A]',
    secondary:
      'border border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] hover:bg-[#1E88E5]/6 dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF] dark:hover:bg-white/10',
    ghost:
      'bg-transparent text-[#5B7186] hover:bg-[#1E88E5]/8 hover:text-[#102A43] dark:text-[#9FB3C8] dark:hover:bg-white/10 dark:hover:text-[#FFFFFF]',
    danger: 'bg-[#102A43] text-[#FFFFFF] border border-[#102A43]/20 hover:opacity-85 dark:bg-white/15 dark:text-[#FFFFFF] dark:border-white/25',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'px-4 py-2 text-[13px] min-h-[40px]',
    md: 'px-6 py-2 text-[16px] leading-[1.2] min-h-[48px]',
    lg: 'px-8 py-4 text-[16px] leading-[1.2] min-h-[48px]',
  };

  return (
    <button
      type={type}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    />
  );
}

/**
 * Right-end circular arrow badge for pill CTA buttons (e.g. "Get Started" / "Explore Demo").
 */
export function ButtonArrowCircle({
  tone = 'dark',
}: {
  tone?: 'dark' | 'lime' | 'neutral';
}) {
  const cls =
    tone === 'lime'
      ? 'bg-brand-gradient text-[#FFFFFF]'
      : tone === 'neutral'
        ? 'bg-[#102A43]/10 text-[#102A43] dark:bg-white/15 dark:text-[#FFFFFF]'
        : 'bg-[#FFFFFF]/22 text-[#FFFFFF]';
  return (
    <span
      aria-hidden="true"
      className={`ml-1 -mr-2 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${cls}`}
    >
      <ArrowRight className="sm-arrow-slide h-4 w-4" />
    </span>
  );
}

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(function Input({ className = '', ...props }, ref) {
  return (
    <input
      ref={ref}
      className={`w-full rounded-full border border-[#DCE6EF] bg-[#FFFFFF] px-4 py-2 text-[16px] leading-[1.55] font-normal text-[#102A43] placeholder:text-[#5B7186]/70 transition-colors focus:border-[#1E88E5] focus:outline-none dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#FFFFFF] dark:placeholder:text-[#9FB3C8]/65 dark:focus:border-[#29B6F6] min-h-[48px] ${className}`}
      {...props}
    />
  );
});

export function Textarea({
  className = '',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full rounded-[28px] border border-[#DCE6EF] bg-[#FFFFFF] px-4 py-4 text-[16px] leading-[1.55] font-normal text-[#102A43] placeholder:text-[#5B7186]/70 transition-colors focus:border-[#1E88E5] focus:outline-none dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#FFFFFF] dark:placeholder:text-[#9FB3C8]/65 dark:focus:border-[#29B6F6] ${className}`}
      {...props}
    />
  );
}

export function Select({
  className = '',
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`w-full rounded-full border border-[#DCE6EF] bg-[#FFFFFF] px-4 py-2 text-[16px] leading-[1.55] font-normal text-[#102A43] transition-colors focus:border-[#1E88E5] focus:outline-none dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#FFFFFF] dark:focus:border-[#29B6F6] min-h-[48px] ${className}`}
      {...props}
    />
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label
        htmlFor={htmlFor}
        className="block pl-2 text-[13px] font-semibold text-[#102A43] dark:text-[#FFFFFF]"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p className="pl-2 text-[13px] font-semibold text-[#1565C0] dark:text-[#29B6F6]" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="pl-2 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">{hint}</p>
      ) : null}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const modalNode = (
    <div
      className="sm-backdrop-fade fixed inset-0 z-50 flex items-center justify-center bg-[#050D1A]/70 p-4 backdrop-blur-[2px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`sm-modal-spring surface-card wave-modal flex max-h-[85dvh] w-full ${maxWidth} flex-col border border-[#DCE6EF] bg-[#FFFFFF] text-[#102A43] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]`}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#DCE6EF]/75 px-5 pt-5 pb-4 dark:border-[#1B3350]/85 sm:px-7 sm:pt-6">
          <div className="min-w-0">
            <h2 className="text-[18px] leading-[24px] font-semibold">{title}</h2>
            {description && (
              <p className="mt-1.5 text-[13px] leading-[18px] text-[#5B7186] dark:text-[#9FB3C8]">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#DCE6EF] text-[#5B7186] transition-colors hover:border-[#1E88E5]/40 hover:text-[#102A43] dark:border-[#1B3350] dark:text-[#9FB3C8] dark:hover:border-[#29B6F6]/40 dark:hover:text-[#FFFFFF]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7 sm:py-6">
          {children}
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalNode, document.body);
  }
  return modalNode;
}

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  loading = false,
  tone = 'danger',
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  loading?: boolean;
  tone?: 'danger' | 'primary';
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} description={description} maxWidth="max-w-md">
      <div className="flex items-center justify-end gap-4 pt-2">
        <Button variant="secondary" onClick={onClose} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button
          variant={tone === 'danger' ? 'danger' : 'lime'}
          onClick={onConfirm}
          disabled={loading}
        >
          {loading ? 'Processing...' : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="surface-card flex flex-col items-center justify-center rounded-[36px_24px_36px_24px] border border-dashed border-[#DCE6EF] bg-[#FFFFFF] px-6 py-12 text-center dark:border-[#1B3350] dark:bg-[#0C1B2E]">
      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#DCE6EF] bg-[#F4F7FA] text-[#1E88E5] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#29B6F6]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-[18px] leading-[24px] font-semibold">{title}</h3>
      <p className="mt-2 max-w-md text-[13px] leading-[18px] text-[#5B7186] dark:text-[#9FB3C8]">
        {description}
      </p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="h-20 w-full animate-pulse rounded-[28px] bg-[#102A43]/8 dark:bg-white/10"
        />
      ))}
    </div>
  );
}

export function BrandMark({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="smBrandMarkGrad" x1="0" y1="0" x2="28" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E88E5" />
            <stop offset="100%" stopColor="#29B6F6" />
          </linearGradient>
        </defs>
        <rect width="28" height="28" rx="9" fill="url(#smBrandMarkGrad)" />
        <path
          d="M14 7V14L18.5 16.5"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="14" cy="14" r="7.5" stroke="#FFFFFF" strokeWidth="1.8" strokeDasharray="32 10" />
      </svg>
      <span className="text-[19px] leading-none font-bold tracking-normal">{label}</span>
    </span>
  );
}
