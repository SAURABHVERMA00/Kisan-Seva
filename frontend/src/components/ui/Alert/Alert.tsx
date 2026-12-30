import { CircleAlert, CircleCheck, Info, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconButton } from '@/components/ui/Button';
import { TONE_SOFT_STYLES, TONE_SOLID_TEXT } from '@/components/ui/tones';
import { cn } from '@/utils/cn';

export type AlertTone = 'success' | 'warning' | 'error' | 'info';

const ICONS: Record<AlertTone, LucideIcon> = {
  success: CircleCheck,
  warning: TriangleAlert,
  error: CircleAlert,
  info: Info,
};

export interface AlertProps {
  tone?: AlertTone;
  title?: ReactNode;
  /** The message. */
  children?: ReactNode;
  /** Shows a close button and is called when it is pressed. */
  onDismiss?: () => void;
  className?: string;
}

/**
 * A message box inside the page: the result of an action, a warning, a notice.
 * Errors and warnings interrupt a screen reader (role="alert"); the others are
 * announced when it is next idle (role="status").
 */
export function Alert({ tone = 'info', title, children, onDismiss, className }: AlertProps) {
  const Icon = ICONS[tone];
  const urgent = tone === 'error' || tone === 'warning';

  return (
    <div
      role={urgent ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-card border p-4',
        TONE_SOFT_STYLES[tone],
        className,
      )}
    >
      <Icon className={cn('mt-0.5 size-5 shrink-0', TONE_SOLID_TEXT[tone])} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="type-label">{title}</p> : null}
        {children ? (
          <div className={cn('type-small text-ink', title ? 'mt-1' : undefined)}>{children}</div>
        ) : null}
      </div>
      {onDismiss ? (
        <IconButton
          icon={X}
          label="Dismiss"
          size="sm"
          className="-my-1.5 -mr-1.5 text-current"
          onClick={onDismiss}
        />
      ) : null}
    </div>
  );
}
