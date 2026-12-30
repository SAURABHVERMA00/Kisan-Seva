import { LoaderCircle } from 'lucide-react';
import { cn } from '@/utils/cn';

const SIZES = {
  sm: 'size-4',
  md: 'size-6',
  lg: 'size-9',
} as const;

export type SpinnerSize = keyof typeof SIZES;

export interface SpinnerProps {
  size?: SpinnerSize;
  /**
   * Announced by screen readers. Leave it out when the spinner sits next to
   * text that already says what is happening (inside a loading button, say).
   */
  label?: string;
  className?: string;
}

/** The spinning indicator on its own. For a whole block that is loading, use LoadingState. */
export function Spinner({ size = 'md', label, className }: SpinnerProps) {
  const icon = (
    <LoaderCircle
      className={cn('shrink-0 animate-spin', SIZES[size], className)}
      aria-hidden="true"
    />
  );
  if (!label) {
    return icon;
  }
  return (
    <span role="status" className="inline-flex">
      {icon}
      <span className="sr-only">{label}</span>
    </span>
  );
}
