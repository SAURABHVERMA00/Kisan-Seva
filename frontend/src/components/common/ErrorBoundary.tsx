import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorFallback } from '@/components/common/ErrorFallback';
import { env } from '@/config/env';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches errors thrown while rendering anything inside it and shows a friendly
 * message instead of a blank page.
 *
 * This is the outermost safety net, around the whole app. Errors inside a page
 * are caught earlier, by the router (see RouteError), which keeps the header
 * and footer on screen.
 *
 * An error boundary has to be a class: React has no hook for it.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // The place to report to a monitoring service once there is one.
    console.error('Unhandled error:', error, info.componentStack);
  }

  render(): ReactNode {
    const { error } = this.state;
    if (error) {
      return <ErrorFallback details={env.isDevelopment ? error.message : undefined} />;
    }
    return this.props.children;
  }
}
