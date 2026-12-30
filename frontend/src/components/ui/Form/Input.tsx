import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { CONTROL_HEIGHT, controlStyles } from './fieldStyles';
import { FormField } from './FormField';
import { useFieldIds } from './useFieldIds';

export interface InputProps extends ComponentProps<'input'> {
  /** Text above the field. Without it, pass `aria-label` so the field still has a name. */
  label?: ReactNode;
  /** Help text under the field. */
  hint?: ReactNode;
  /** Validation message. Its presence also marks the field as invalid. */
  error?: string;
  /** A decorative icon inside the field, on the left. */
  leftIcon?: LucideIcon;
  /** Something interactive inside the field, on the right (see PasswordInput). */
  rightSlot?: ReactNode;
  /** Classes for the wrapper around label + field + messages. */
  containerClassName?: string;
}

/**
 * A single-line text field with its label, hint and error message.
 *
 * With React Hook Form, spread `register` onto it and pass the error:
 *
 *   <Input label="Email" type="email" {...register('email')} error={errors.email?.message} />
 */
export function Input({
  label,
  hint,
  error,
  leftIcon: LeftIcon,
  rightSlot,
  containerClassName,
  className,
  id,
  required,
  ...rest
}: InputProps) {
  const ids = useFieldIds({ id, hasHint: Boolean(hint), hasError: Boolean(error) });

  return (
    <FormField
      {...ids}
      label={label}
      required={required}
      hint={hint}
      error={error}
      className={containerClassName}
    >
      <div className="relative">
        {LeftIcon ? (
          <LeftIcon
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
        ) : null}
        <input
          id={ids.controlId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={ids.describedBy}
          className={controlStyles(
            Boolean(error),
            cn(CONTROL_HEIGHT, LeftIcon && 'pl-9', Boolean(rightSlot) && 'pr-11', className),
          )}
          {...rest}
        />
        {rightSlot ? (
          <div className="absolute inset-y-0 right-0 flex items-center pr-1">{rightSlot}</div>
        ) : null}
      </div>
    </FormField>
  );
}
