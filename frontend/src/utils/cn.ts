type ClassValue = string | false | null | undefined;

/**
 * Joins class names, skipping the falsy ones:
 *
 *   cn('px-4', isActive && 'bg-primary', className)
 */
export function cn(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(' ');
}
