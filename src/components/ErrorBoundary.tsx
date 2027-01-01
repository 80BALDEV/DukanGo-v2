import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { reloadAndResetCache, reportSystemError } from '../services/systemErrorLogger';
import { SystemErrorAppName } from '../types/firebase';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  appName?: SystemErrorAppName;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  resetting: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '', resetting: false };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, message: error.message || 'Unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught:', error);
    const stackSummary = [error.stack || '', info.componentStack || '']
      .filter(Boolean)
      .join(' | ')
      .slice(0, 800);
    void reportSystemError({
      appName: this.props.appName,
      errorMessage: error.message || 'React ErrorBoundary crash',
      stackSummary,
      source: 'boundary',
    });
  }

  private handleReloadReset = () => {
    this.setState({ resetting: true });
    void reloadAndResetCache();
  };

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed.error && parsed.path) {
          friendly = `Permission or network error at "${parsed.path}": ${parsed.error}`;
        }
      } catch {
        // Keep raw message
      }
      return (
        <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-[#fff7f4] p-6 pt-safe pb-safe pl-safe pr-safe dark:bg-[#090b10]">
          <div className="mx-auto my-auto w-full max-w-md rounded-3xl border border-orange-200/70 bg-white/95 p-6 text-center shadow-lg backdrop-blur-xl dark:border-white/10 dark:bg-[#141923]/95">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-[#ff5a36] dark:bg-[#ff5a36]/15 dark:text-[#ff8f73]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-lg font-extrabold tracking-tight text-neutral-950 dark:text-white">
              Something went wrong
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-neutral-600 dark:text-slate-300">
              This issue has been logged automatically so our team can fix it quickly. Try resetting cached app data below to recover safely.
            </p>
            <p className="mt-3 max-h-24 overflow-y-auto rounded-xl border border-neutral-200/80 bg-neutral-50 px-3 py-2 text-[11px] font-mono text-neutral-700 break-words dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
              {friendly}
            </p>
            <button
              type="button"
              disabled={this.state.resetting}
              onClick={this.handleReloadReset}
              className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff7754] to-[#ff5a36] px-5 text-sm font-bold text-white shadow-md shadow-orange-500/20 transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${this.state.resetting ? 'animate-spin' : ''}`} />
              <span>{this.state.resetting ? 'Resetting Cache...' : 'Reload & Reset Cache'}</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
