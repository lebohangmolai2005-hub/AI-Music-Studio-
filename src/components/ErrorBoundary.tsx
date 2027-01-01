import React from 'react';
import { Disc3, RotateCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Something unexpected happened.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('AI Music Hub runtime error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 aurora-canvas text-[var(--text-main)]">
          <div className="max-w-md w-full rounded-3xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] p-8 text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl btn-prism mx-auto flex items-center justify-center">
              <Disc3 className="w-6 h-6 text-white" />
            </div>
            <h1 className="font-display text-xl font-bold">Let&apos;s reload AI Music Hub</h1>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-10 px-5 rounded-xl btn-prism text-sm font-semibold inline-flex items-center gap-2"
            >
              <RotateCw className="w-4 h-4" />
              <span>Reload App</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
