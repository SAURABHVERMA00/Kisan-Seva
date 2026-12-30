import { ChevronDown } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { CONTROL_HEIGHT, controlStyles } from './fieldStyles';
import { FormField } from './FormField';
import { useFieldIds } from './useFieldIds';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends ComponentProps<'select'> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  /** The choices. Alternatively pass <option> elements as children. */
  options?: SelectOption[];
  /** A first, empty choice such as "Choose a category". */
  placeholder?: string;
  containerClassName?: string;
}

/**
 * A dropdown built on the browser's own <select>: it works with the keyboard
 * and opens the native picker on phones. Works with React Hook Form's
 * `register` in the same way as Input.
 */
export function Select({
  label,
  hint,
  error,
  options,
  placeholder,
  containerClassName,
  className,
  id,
  required,
  children,
  ...rest
}: SelectProps) {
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
        <select
          id={ids.controlId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={ids.describedBy}
          className={controlStyles(
            Boolean(error),
            cn(CONTROL_HEIGHT, 'appearance-none pr-10', className),
          )}
          {...rest}
        >
          {placeholder ? <option value="">{placeholder}</option> : null}
          {options?.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        />
      </div>
    </FormField>
  );
}
