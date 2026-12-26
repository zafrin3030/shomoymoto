import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Unhandled UI Error:', error.message);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;
    const isPermission =
      this.state.message.includes('permission-denied') ||
      this.state.message.includes('insufficient permissions');

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7FA] p-6 text-[#102A43] dark:bg-[#050D1A] dark:text-white">
        <div className="surface-card w-full max-w-md border border-[#DCE6EF] bg-[#FFFFFF] p-8 dark:border-[#1B3350] dark:bg-[#0C1B2E]">
          <AlertTriangle className="h-8 w-8 text-[#1565C0] dark:text-[#29B6F6]" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold tracking-tight">
            {isPermission ? 'Access denied' : 'Something went wrong'}
          </h1>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
            {isPermission
              ? 'Your account does not have permission for this record. Verify your email or sign in with the owning account.'
              : 'The workspace encountered an unexpected error. Reload to try again safely.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-brand-gradient px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] transition-opacity hover:opacity-90"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reload page
          </button>
        </div>
      </div>
    );
  }
}
