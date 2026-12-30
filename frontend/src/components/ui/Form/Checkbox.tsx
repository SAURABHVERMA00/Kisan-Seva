import { ChoiceControl, type ChoiceControlProps } from './ChoiceControl';

export type CheckboxProps = ChoiceControlProps;

/**
 * A checkbox with its label. With React Hook Form:
 *
 *   <Checkbox label="I accept the terms" {...register('terms')} error={errors.terms?.message} />
 */
export function Checkbox(props: CheckboxProps) {
  return <ChoiceControl type="checkbox" {...props} />;
}
