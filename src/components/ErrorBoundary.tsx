import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MonCoffre ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen surface-canvas flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl surface-panel border p-6 text-center space-y-4 shadow-lg">
            <div className="w-12 h-12 rounded-2xl bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold text-zinc-900 dark:text-white">
                Une erreur est survenue
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Vos données locales sont conservées. Rechargez la page pour reprendre normalement.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-dark-gold bg-dark-gold-hover text-xs font-extrabold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Recharger MonCoffre
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
