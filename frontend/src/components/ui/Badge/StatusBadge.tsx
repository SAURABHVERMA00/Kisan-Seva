import { TONE_SOFT_STYLES, type Tone } from '@/components/ui/tones';
import { STATUS_TONES } from '@/constants/statuses';
import { cn } from '@/utils/cn';
import { formatStatus } from '@/utils/formatStatus';

export interface StatusBadgeProps {
  /** A status code as the backend sends it, e.g. "READY_FOR_DISPATCH". */
  status: string;
  /** Text to show instead of the code turned into words. */
  label?: string;
  /** Overrides the colour looked up in constants/statuses.ts. */
  tone?: Tone;
  className?: string;
}

/**
 * Shows the state of something (an order, a shop, stock) as a dot and a label.
 * The dot repeats the colour, and the label always says the state in words, so
 * the meaning never depends on colour alone.
 */
export function StatusBadge({ status, label, tone, className }: StatusBadgeProps) {
  const resolvedTone = tone ?? STATUS_TONES[status] ?? 'neutral';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-control border px-2 py-0.5 text-xs leading-5 font-medium whitespace-nowrap',
        TONE_SOFT_STYLES[resolvedTone],
        className,
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
      {label ?? formatStatus(status)}
    </span>
  );
}
