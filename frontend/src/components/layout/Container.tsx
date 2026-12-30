import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface ContainerProps {
  children: ReactNode;
  className?: string;
}

/**
 * Keeps page content at one maximum width with the same side padding
 * everywhere: 16px on phones, 24px on tablets, 32px on desktops, and never
 * wider than 1280px however large the screen.
 */
export function Container({ children, className }: ContainerProps) {
  return (
    <div className={cn('mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8', className)}>{children}</div>
  );
}
