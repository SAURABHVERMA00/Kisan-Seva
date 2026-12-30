import type { LucideIcon } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface TrustFeatureCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  className?: string;
}

/** One reason to trust the marketplace: an icon, a title and a sentence. */
export function TrustFeatureCard({
  icon: Icon,
  title,
  description,
  className,
}: TrustFeatureCardProps) {
  return (
    <div className={cn('flex items-start gap-4', className)}>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-card bg-primary-soft text-primary">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <h3 className="type-card-title text-ink">{title}</h3>
        <p className="mt-1 type-small text-ink-muted">{description}</p>
      </div>
    </div>
  );
}
