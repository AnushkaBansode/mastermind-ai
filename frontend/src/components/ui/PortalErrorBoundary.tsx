import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class PortalErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected UI error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error('PortalErrorBoundary caught error:', error, info);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="midnights-card rounded-2xl border-rose-300/70 p-6 text-center">
          <AlertTriangle className="mx-auto h-7 w-7 text-rose-500" />
          <h2 className="mt-2 text-base font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
            Unable to render portal section
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-[#D8DCEB]/80">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Recover View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
