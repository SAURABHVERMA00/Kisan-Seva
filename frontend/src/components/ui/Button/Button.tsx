import type { LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { Spinner } from '@/components/ui/Spinner';
import { buttonStyles, type ButtonSize, type ButtonVariant } from './buttonStyles';

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner and blocks clicks, for the time a request is running. */
  loading?: boolean;
  /** An icon before the text. Pass the component itself: `leftIcon={Plus}`. */
  leftIcon?: LucideIcon;
  /** An icon after the text. */
  rightIcon?: LucideIcon;
  /** Stretch to the width of the container (useful on phones). */
  fullWidth?: boolean;
}

/**
 * The base button. PrimaryButton, SecondaryButton, OutlineButton and
 * DangerButton are this component with the variant already chosen.
 *
 * `type` defaults to "button", not the browser's "submit", so a button inside
 * a form never submits it by accident. Write type="submit" where that is meant.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon: LeftIcon,
  rightIcon: RightIcon,
  fullWidth = false,
  type = 'button',
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonStyles({ variant, size, fullWidth, className })}
      {...rest}
    >
      {loading ? (
        <Spinner size="sm" />
      ) : LeftIcon ? (
        <LeftIcon className="size-4 shrink-0" aria-hidden="true" />
      ) : null}
      {children}
      {RightIcon && !loading ? <RightIcon className="size-4 shrink-0" aria-hidden="true" /> : null}
    </button>
  );
}
