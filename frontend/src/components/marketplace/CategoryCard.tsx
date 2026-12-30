import { ArrowRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/utils/cn';

export interface CategoryCardProps {
  name: string;
  description?: string;
  /** An icon for the category. Ignored when `imageUrl` is given. */
  icon?: LucideIcon;
  imageUrl?: string;
  /** How many products the category holds. Hidden when not given. */
  productCount?: number;
  /** Where the card leads. Makes the whole card a link. */
  to?: string;
  /** Called when the card is pressed. Makes the whole card a button. Ignored if `to` is set. */
  onClick?: () => void;
  className?: string;
}

const SHELL =
  'group flex h-full w-full items-start gap-4 rounded-card border border-line bg-surface p-5 text-left shadow-card';
const INTERACTIVE = 'transition-shadow hover:border-primary-line hover:shadow-raised';

/**
 * One product category. The whole card is a single link (or button), so it is
 * one stop for keyboard users and one large target on a touch screen.
 */
export function CategoryCard({
  name,
  description,
  icon: Icon,
  imageUrl,
  productCount,
  to,
  onClick,
  className,
}: CategoryCardProps) {
  const interactive = Boolean(to ?? onClick);

  const content: ReactNode = (
    <>
      <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-card bg-primary-soft text-primary">
        {imageUrl ? (
          <img src={imageUrl} alt="" className="size-full object-cover" loading="lazy" />
        ) : Icon ? (
          <Icon className="size-6" aria-hidden="true" />
        ) : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="type-card-title text-ink">{name}</span>
        {description ? (
          <span className="mt-1 line-clamp-2 type-small text-ink-muted">{description}</span>
        ) : null}
        {productCount !== undefined ? (
          <span className="mt-2 text-xs font-medium text-primary">
            {productCount.toLocaleString('en-IN')} {productCount === 1 ? 'product' : 'products'}
          </span>
        ) : null}
      </span>
      {interactive ? (
        <ArrowRight
          className="mt-1 size-4 shrink-0 text-ink-muted transition-colors group-hover:text-primary"
          aria-hidden="true"
        />
      ) : null}
    </>
  );

  if (to) {
    return (
      <Link to={to} className={cn(SHELL, INTERACTIVE, className)}>
        {content}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cn(SHELL, INTERACTIVE, className)}>
        {content}
      </button>
    );
  }
  return <div className={cn(SHELL, className)}>{content}</div>;
}
