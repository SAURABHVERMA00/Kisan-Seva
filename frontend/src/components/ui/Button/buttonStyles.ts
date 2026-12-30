import { cn } from '@/utils/cn';

const BASE =
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-control type-button ' +
  'transition-colors select-none disabled:cursor-not-allowed disabled:opacity-55';

const VARIANTS = {
  /** The main action of a screen. Use one per view. */
  primary: 'bg-primary text-white hover:bg-primary-hover',
  /** A supporting action that should still read as "green". */
  secondary: 'bg-primary-soft text-primary hover:bg-primary-line',
  /** A neutral action: cancel, back, filters. */
  outline: 'border border-line-strong bg-surface text-ink hover:bg-canvas',
  /** Something that deletes or cannot be undone. */
  danger: 'bg-error text-white hover:bg-error-hover',
  /** No background until hovered. Mostly for icon buttons and toolbars. */
  ghost: 'text-ink hover:bg-line/60',
} as const;

/** Heights: md (44px) is the default and a comfortable touch target. */
const SIZES = {
  sm: 'h-9 px-3',
  md: 'h-11 px-4',
  lg: 'h-12 px-6 text-base',
} as const;

/** Square versions of the same heights, for buttons that hold only an icon. */
const ICON_ONLY_SIZES = {
  sm: 'size-9',
  md: 'size-11',
  lg: 'size-12',
} as const;

export type ButtonVariant = keyof typeof VARIANTS;
export type ButtonSize = keyof typeof SIZES;

interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  iconOnly?: boolean;
  className?: string;
}

/**
 * The classes that make something look like a button. Used by <Button> and
 * <IconButton>, and by links that should look like one:
 *
 *   <Link to="/shop" className={buttonStyles({ variant: 'outline' })}>Shop</Link>
 */
export function buttonStyles({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  iconOnly = false,
  className,
}: ButtonStyleOptions = {}): string {
  return cn(
    BASE,
    VARIANTS[variant],
    iconOnly ? ICON_ONLY_SIZES[size] : SIZES[size],
    fullWidth && 'w-full',
    className,
  );
}
