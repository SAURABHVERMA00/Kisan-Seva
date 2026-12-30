import { Button, type ButtonProps } from './Button';

/** Every named button takes the same props as Button, minus the variant it fixes. */
export type NamedButtonProps = Omit<ButtonProps, 'variant'>;

/** The main action of a screen: "Place order", "Save". Use one per view. */
export function PrimaryButton(props: NamedButtonProps) {
  return <Button variant="primary" {...props} />;
}

/** A supporting action next to a primary one. */
export function SecondaryButton(props: NamedButtonProps) {
  return <Button variant="secondary" {...props} />;
}

/** A neutral action: "Cancel", "Back", "Filter". */
export function OutlineButton(props: NamedButtonProps) {
  return <Button variant="outline" {...props} />;
}

/** An action that deletes something or cannot be undone. */
export function DangerButton(props: NamedButtonProps) {
  return <Button variant="danger" {...props} />;
}
