import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { FormError } from './FormError';
import { FormLabel } from './FormLabel';

export interface FormFieldProps {
  /** The id of the control inside; the label points at it. */
  controlId: string;
  hintId: string;
  errorId: string;
  label?: ReactNode;
  required?: boolean;
  /** Help text shown under the control. */
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}

/**
 * The frame around one form control: label above, hint and error below.
 * Input, Select and Textarea all use it, so every field is laid out the same.
 */
export function FormField({
  controlId,
  hintId,
  errorId,
  label,
  required,
  hint,
  error,
  className,
  children,
}: FormFieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label ? (
        <FormLabel htmlFor={controlId} required={required}>
          {label}
        </FormLabel>
      ) : null}
      {children}
      {hint ? (
        <p id={hintId} className="type-small text-ink-muted">
          {hint}
        </p>
      ) : null}
      <FormError id={errorId}>{error}</FormError>
    </div>
  );
}
