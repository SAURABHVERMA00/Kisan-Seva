import { cloneElement, useId, useState, type KeyboardEvent, type ReactElement } from 'react';
import { cn } from '@/utils/cn';

export interface TooltipProps {
  /** The short explanation. Plain text only: it is read out by screen readers. */
  content: string;
  /** Where the tooltip appears relative to its trigger. */
  side?: 'top' | 'bottom';
  /** The element being explained. It must be focusable (a button or a link). */
  children: ReactElement<{ 'aria-describedby'?: string }>;
  className?: string;
}

/**
 * A short hint shown when its trigger is hovered or focused, and hidden again
 * on Escape. It is extra help only: touch screens have no hover, so never put
 * anything in a tooltip that the user needs in order to continue.
 */
export function Tooltip({ content, side = 'top', children, className }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <span
      className={cn('relative inline-flex', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={handleKeyDown}
    >
      {cloneElement(children, { 'aria-describedby': id })}
      <span
        id={id}
        role="tooltip"
        className={cn(
          'pointer-events-none absolute left-1/2 z-20 w-max max-w-56 -translate-x-1/2 rounded-control bg-ink px-2.5 py-1.5 text-center text-xs leading-4 font-medium text-white shadow-raised',
          side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
          open ? 'visible opacity-100' : 'invisible opacity-0',
        )}
      >
        {content}
      </span>
    </span>
  );
}
