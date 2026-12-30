import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { ChoiceControl, type ChoiceControlProps } from './ChoiceControl';
import { FormError } from './FormError';

export type RadioButtonProps = Omit<ChoiceControlProps, 'error'>;

/**
 * One option of a set. Radio buttons that share a `name` belong together;
 * put them inside a RadioGroup so the set has a title and one error message.
 *
 *   <RadioButton label="Pickup" value="PICKUP" {...register('delivery')} />
 */
export function RadioButton(props: RadioButtonProps) {
  return <ChoiceControl type="radio" {...props} />;
}

export interface RadioGroupProps {
  /** The question the options answer. */
  legend: ReactNode;
  error?: string;
  /** Lay the options out in a row on wider screens. */
  inline?: boolean;
  className?: string;
  children: ReactNode;
}

/** Groups RadioButtons under one title, the way a screen reader expects. */
export function RadioGroup({
  legend,
  error,
  inline = false,
  className,
  children,
}: RadioGroupProps) {
  return (
    <fieldset className={cn('flex flex-col gap-1', className)}>
      <legend className="type-label text-ink">{legend}</legend>
      <div className={cn('flex flex-col', inline && 'sm:flex-row sm:gap-6')}>{children}</div>
      <FormError>{error}</FormError>
    </fieldset>
  );
}
