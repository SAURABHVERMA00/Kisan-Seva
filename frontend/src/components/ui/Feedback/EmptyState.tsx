import { Inbox, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface EmptyStateProps {
  icon?: LucideIcon;
  /** What is missing: "No orders yet". */
  title: string;
  /** Why, or what to do next. */
  description?: ReactNode;
  /** Usually one button that leads out of the empty state. */
  action?: ReactNode;
  className?: string;
}

/** Shown where a list or page has nothing to show, instead of a blank area. */
export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center px-4 py-12 text-center', className)}>
      <span className="flex size-12 items-center justify-center rounded-card bg-primary-soft text-primary">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <h3 className="mt-4 type-card-title text-ink">{title}</h3>
      {description ? (
        <p className="mt-1 max-w-sm type-small text-ink-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
