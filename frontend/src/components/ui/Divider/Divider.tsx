import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface DividerProps {
  orientation?: 'horizontal' | 'vertical';
  /** Text in the middle of a horizontal divider, e.g. "or". */
  label?: ReactNode;
  className?: string;
}

/** A thin line between two groups of content. */
export function Divider({ orientation = 'horizontal', label, className }: DividerProps) {
  if (orientation === 'vertical') {
    return (
      <span
        role="separator"
        aria-orientation="vertical"
        className={cn('inline-block w-px self-stretch bg-line', className)}
      />
    );
  }
  if (label) {
    return (
      <div role="separator" className={cn('flex items-center gap-3', className)}>
        <span className="h-px flex-1 bg-line" />
        <span className="type-small text-ink-muted">{label}</span>
        <span className="h-px flex-1 bg-line" />
      </div>
    );
  }
  return <hr className={cn('border-0 border-t border-line', className)} />;
}
