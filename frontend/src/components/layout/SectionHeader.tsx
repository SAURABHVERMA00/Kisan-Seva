import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface SectionHeaderProps {
  /** The section's heading (an <h2>). */
  title: string;
  description?: ReactNode;
  /** Usually a "View all" link or one button, shown on the right. */
  action?: ReactNode;
  className?: string;
}

/** The heading of one section within a page. */
export function SectionHeader({ title, description, action, className }: SectionHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-6',
        className,
      )}
    >
      <div className="min-w-0">
        <h2 className="type-section-title text-ink">{title}</h2>
        {description ? (
          <p className="mt-1.5 max-w-2xl type-small text-ink-muted">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
