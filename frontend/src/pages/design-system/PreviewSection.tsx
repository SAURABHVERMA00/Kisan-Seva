import type { ReactNode } from 'react';
import { SectionHeader } from '@/components/layout/SectionHeader';

interface PreviewSectionProps {
  /** Used for the in-page link from the table of contents. */
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}

/** One titled block of the preview page. */
export function PreviewSection({ id, title, description, children }: PreviewSectionProps) {
  return (
    <section id={id} aria-label={title} className="scroll-mt-6 border-t border-line pt-10">
      <SectionHeader title={title} description={description} />
      <div className="mt-6">{children}</div>
    </section>
  );
}

interface PreviewGroupProps {
  label: string;
  children: ReactNode;
}

/** A labelled row of examples inside a section. */
export function PreviewGroup({ label, children }: PreviewGroupProps) {
  return (
    <div className="mt-6 first:mt-0">
      <h3 className="type-eyebrow text-ink-muted">{label}</h3>
      <div className="mt-3">{children}</div>
    </div>
  );
}
