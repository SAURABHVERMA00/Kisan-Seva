import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface FormErrorProps {
  /** The message. Nothing is rendered while it is empty. */
  children?: ReactNode;
  id?: string;
  className?: string;
}

/** The message under a form control that failed validation. */
export function FormError({ children, id, className }: FormErrorProps) {
  if (!children) {
    return null;
  }
  return (
    <p
      id={id}
      role="alert"
      className={cn('flex items-start gap-1.5 type-small text-error-ink', className)}
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-error" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
