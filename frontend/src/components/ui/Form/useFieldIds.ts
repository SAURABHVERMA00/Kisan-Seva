import { useId } from 'react';

interface FieldIdOptions {
  /** An id given by the caller wins over the generated one. */
  id?: string;
  hasHint: boolean;
  hasError: boolean;
}

/**
 * The ids that tie a form control to its label, hint and error message, so a
 * screen reader reads all of them when the control is focused.
 */
export function useFieldIds({ id, hasHint, hasError }: FieldIdOptions) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = `${controlId}-hint`;
  const errorId = `${controlId}-error`;
  const describedBy =
    [hasHint ? hintId : null, hasError ? errorId : null].filter(Boolean).join(' ') || undefined;

  return { controlId, hintId, errorId, describedBy };
}
