import type { ComponentProps } from 'react';
import { cn } from '@/utils/cn';

export interface FormLabelProps extends ComponentProps<'label'> {
  /** Adds a "required" mark. The control itself must still be validated. */
  required?: boolean;
}

export function FormLabel({ required = false, className, children, ...rest }: FormLabelProps) {
  return (
    <label className={cn('block type-label text-ink', className)} {...rest}>
      {children}
      {required ? (
        <span className="ml-0.5 text-error" aria-hidden="true">
          *
        </span>
      ) : null}
    </label>
  );
}
