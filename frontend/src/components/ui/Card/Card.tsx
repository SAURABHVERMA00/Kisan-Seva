import type { HTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

const PADDING = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
} as const;

export interface CardProps extends HTMLAttributes<HTMLElement> {
  /** The HTML element to render: `article` for a self-contained item, `li` inside a list. */
  as?: 'div' | 'article' | 'section' | 'li';
  padding?: keyof typeof PADDING;
  /** Adds a hover effect, for cards that are links or buttons as a whole. */
  interactive?: boolean;
}

/** The white, bordered surface that groups related content. */
export function Card({
  as: Element = 'div',
  padding = 'md',
  interactive = false,
  className,
  ...rest
}: CardProps) {
  return (
    <Element
      className={cn(
        'rounded-card border border-line bg-surface shadow-card',
        PADDING[padding],
        interactive && 'transition-shadow hover:border-line-strong hover:shadow-raised',
        className,
      )}
      {...rest}
    />
  );
}
