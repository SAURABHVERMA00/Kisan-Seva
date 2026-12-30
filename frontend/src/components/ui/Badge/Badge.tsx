import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { TONE_SOFT_STYLES, type Tone } from '@/components/ui/tones';
import { cn } from '@/utils/cn';

export interface BadgeProps {
  tone?: Tone;
  icon?: LucideIcon;
  className?: string;
  children: ReactNode;
}

/** A small label for a fact about an item: "New", "45 kg bag", "Verified". */
export function Badge({ tone = 'neutral', icon: Icon, className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-control border px-2 py-0.5 text-xs leading-5 font-medium',
        TONE_SOFT_STYLES[tone],
        className,
      )}
    >
      {Icon ? <Icon className="size-3.5 shrink-0" aria-hidden="true" /> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}
