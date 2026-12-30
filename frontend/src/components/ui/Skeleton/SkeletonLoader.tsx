import { cn } from '@/utils/cn';

export interface SkeletonLoaderProps {
  /**
   * text    one or more lines of text (see `lines`)
   * block   a rectangle; set its size with className, e.g. "h-40 w-full"
   * circle  a round shape, e.g. for an avatar: className="size-10"
   */
  variant?: 'text' | 'block' | 'circle';
  /** Number of lines for the text variant. The last one is shorter. */
  lines?: number;
  className?: string;
}

const PULSE = 'animate-pulse bg-line motion-reduce:animate-none';

/**
 * A grey placeholder in the shape of content that is still loading. It keeps
 * the layout from jumping when the real content arrives. Skeletons are hidden
 * from screen readers; put one LoadingState or an aria-busy region around a
 * group of them to announce the loading.
 */
export function SkeletonLoader({ variant = 'text', lines = 1, className }: SkeletonLoaderProps) {
  if (variant === 'text') {
    return (
      <div className={cn('flex flex-col gap-2', className)} aria-hidden="true">
        {Array.from({ length: lines }, (_, index) => (
          <span
            key={index}
            className={cn(
              'h-3.5 rounded-control',
              PULSE,
              lines > 1 && index === lines - 1 ? 'w-2/3' : 'w-full',
            )}
          />
        ))}
      </div>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        'block',
        PULSE,
        variant === 'circle' ? 'rounded-full' : 'rounded-card',
        className,
      )}
    />
  );
}
