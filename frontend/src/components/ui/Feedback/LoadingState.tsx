import { Spinner, type SpinnerSize } from '@/components/ui/Spinner';
import { cn } from '@/utils/cn';

export interface LoadingStateProps {
  /** What is loading, e.g. "Loading products". Shown and read out. */
  label?: string;
  size?: SpinnerSize;
  /** Take up a tall block and centre the spinner: for a whole page or panel. */
  fullPage?: boolean;
  className?: string;
}

/** A spinner with a label, for a block of content that is being fetched. */
export function LoadingState({
  label = 'Loading',
  size = 'md',
  fullPage = false,
  className,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-center gap-3 text-primary',
        fullPage ? 'min-h-[50vh] flex-col justify-center' : 'py-2',
        className,
      )}
    >
      <Spinner size={size} />
      <span className="type-small text-ink-muted">{label}</span>
    </div>
  );
}
