/**
 * A "tone" is the meaning a coloured element carries. Badges, alerts and
 * status labels all pick from this one list, so "warning" looks the same
 * wherever it appears.
 */
export type Tone = 'neutral' | 'primary' | 'accent' | 'success' | 'warning' | 'error' | 'info';

/** Pale background + readable text + matching border, for badges and alerts. */
export const TONE_SOFT_STYLES: Record<Tone, string> = {
  neutral: 'bg-canvas text-ink border-line',
  primary: 'bg-primary-soft text-primary border-primary-line',
  accent: 'bg-accent-soft text-accent-ink border-accent/40',
  success: 'bg-success-soft text-success-ink border-success/25',
  warning: 'bg-warning-soft text-warning-ink border-warning/25',
  error: 'bg-error-soft text-error-ink border-error/25',
  info: 'bg-info-soft text-info-ink border-info/25',
};

/** The solid colour of a tone, as a text colour: for icons and status dots. */
export const TONE_SOLID_TEXT: Record<Tone, string> = {
  neutral: 'text-ink-muted',
  primary: 'text-primary',
  accent: 'text-accent',
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-error',
  info: 'text-info',
};
