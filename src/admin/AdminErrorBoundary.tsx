import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface AdminErrorBoundaryProps {
  onReturnToPublicSite: () => void;
  children: React.ReactNode;
}

interface AdminErrorBoundaryState {
  hasError: boolean;
}

export class AdminErrorBoundary extends React.Component<
  AdminErrorBoundaryProps,
  AdminErrorBoundaryState
> {
  constructor(props: AdminErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): AdminErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Keep failure isolated inside the admin boundary without surfacing stack traces
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen w-full bg-[#070A11] text-white flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-2xl border border-red-500/30 bg-[#10141D] p-7 text-center shadow-2xl space-y-4">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-red-500/15 text-red-400">
              <AlertTriangle className="size-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold text-white">
              CMS Workspace Interrupted
            </h1>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              An unexpected display issue occurred inside the administration workspace. Your public website remains unaffected.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false })}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white transition cursor-pointer"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>Reload CMS View</span>
              </button>
              <button
                type="button"
                onClick={this.props.onReturnToPublicSite}
                className="rounded-lg border border-white/15 px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#CBD5E1] hover:text-white hover:border-white/30 transition cursor-pointer"
              >
                Return to Public Website
              </button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
