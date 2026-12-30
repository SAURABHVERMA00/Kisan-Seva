import type { ComponentProps, ReactNode } from 'react';
import { controlStyles } from './fieldStyles';
import { FormField } from './FormField';
import { useFieldIds } from './useFieldIds';

export interface TextareaProps extends ComponentProps<'textarea'> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  containerClassName?: string;
}

/** A multi-line text field. Works with React Hook Form's `register` like Input. */
export function Textarea({
  label,
  hint,
  error,
  containerClassName,
  className,
  id,
  required,
  rows = 4,
  ...rest
}: TextareaProps) {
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
      <textarea
        id={ids.controlId}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        className={controlStyles(Boolean(error), `min-h-24 resize-y py-2.5 ${className ?? ''}`)}
        {...rest}
      />
    </FormField>
  );
}
