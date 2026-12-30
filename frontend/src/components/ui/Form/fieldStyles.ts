import { cn } from '@/utils/cn';

/**
 * The look shared by Input, Select and Textarea.
 * Text is 16px on phones: iOS zooms the page when a smaller field is focused.
 */
const CONTROL_BASE =
  'block w-full rounded-control border bg-surface px-3 text-base text-ink transition-colors ' +
  'placeholder:text-ink-muted focus:border-primary sm:text-sm ' +
  'disabled:cursor-not-allowed disabled:bg-canvas disabled:text-ink-muted';

export function controlStyles(invalid: boolean, className?: string): string {
  return cn(CONTROL_BASE, invalid ? 'border-error' : 'border-line-strong', className);
}

/** Height of single-line controls: 44px, the same as a default button. */
export const CONTROL_HEIGHT = 'h-11';
