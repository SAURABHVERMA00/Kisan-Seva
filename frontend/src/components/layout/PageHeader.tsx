import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface PageHeaderProps {
  /** The page's main heading. There is exactly one per page (it is the <h1>). */
  title: string;
  /** A short line above the title, e.g. the area of the site. */
  eyebrow?: string;
  description?: ReactNode;
  /** Buttons for the page as a whole, shown on the right (below on phones). */
  actions?: ReactNode;
  className?: string;
}

/** The top of a page: title, optional description and page-level actions. */
export function PageHeader({ title, eyebrow, description, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6',
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow ? <p className="type-eyebrow text-accent-ink">{eyebrow}</p> : null}
        <h1 className={cn('type-page-title text-primary', eyebrow && 'mt-2')}>{title}</h1>
        {description ? (
          <p className="mt-3 max-w-2xl type-body text-ink-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div> : null}
    </header>
  );
}
