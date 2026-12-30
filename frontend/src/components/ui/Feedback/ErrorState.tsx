import { RotateCw, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { OutlineButton } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

export interface ErrorStateProps {
  title?: string;
  /** What went wrong, in words fit for the user (see getErrorMessage in lib/ApiError). */
  message?: ReactNode;
  /** Shows a retry button and is called when it is pressed. */
  onRetry?: () => void;
  retryLabel?: string;
  /** True while the retry is running: the button shows a spinner. */
  retrying?: boolean;
  className?: string;
}

/** Shown where content could not be loaded, with a way to try again. */
export function ErrorState({
  title = 'Something went wrong',
  message = 'This could not be loaded. Please try again.',
  onRetry,
  retryLabel = 'Try again',
  retrying = false,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn('flex flex-col items-center px-4 py-12 text-center', className)}
    >
      <span className="flex size-12 items-center justify-center rounded-card bg-error-soft text-error">
        <TriangleAlert className="size-6" aria-hidden="true" />
      </span>
      <h3 className="mt-4 type-card-title text-ink">{title}</h3>
      <p className="mt-1 max-w-sm type-small text-ink-muted">{message}</p>
      {onRetry ? (
        <OutlineButton className="mt-5" leftIcon={RotateCw} loading={retrying} onClick={onRetry}>
          {retryLabel}
        </OutlineButton>
      ) : null}
    </div>
  );
}
