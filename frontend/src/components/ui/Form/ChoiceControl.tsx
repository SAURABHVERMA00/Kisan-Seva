import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { FormError } from './FormError';
import { useFieldIds } from './useFieldIds';

export interface ChoiceControlProps extends Omit<ComponentProps<'input'>, 'type'> {
  /** The text next to the box. Clicking it toggles the control. */
  label: ReactNode;
  /** A second, quieter line under the label. */
  description?: ReactNode;
  error?: string;
  containerClassName?: string;
}

/**
 * What Checkbox and RadioButton have in common: a native input (so keyboard,
 * forms and screen readers work as usual) coloured with the brand green, and a
 * label whose whole row can be tapped.
 */
export function ChoiceControl({
  type,
  label,
  description,
  error,
  containerClassName,
  className,
  id,
  disabled,
  ...rest
}: ChoiceControlProps & { type: 'checkbox' | 'radio' }) {
  const ids = useFieldIds({ id, hasHint: Boolean(description), hasError: Boolean(error) });

  return (
    <div className={cn('flex flex-col gap-1.5', containerClassName)}>
      <label
        htmlFor={ids.controlId}
        className={cn(
          'flex min-h-11 items-start gap-3 py-2.5',
          disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        )}
      >
        <input
          id={ids.controlId}
          type={type}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={ids.describedBy}
          className={cn('mt-0.5 size-5 shrink-0 accent-primary', className)}
          {...rest}
        />
        <span className="flex flex-col gap-0.5">
          <span className="type-label text-ink">{label}</span>
          {description ? (
            <span id={ids.hintId} className="type-small text-ink-muted">
              {description}
            </span>
          ) : null}
        </span>
      </label>
      <FormError id={ids.errorId}>{error}</FormError>
    </div>
  );
}
