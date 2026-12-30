import { Package, Store } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, buttonStyles, OutlineButton, StatusBadge } from '@/components/ui';
import type { AvailabilityStatus } from '@/types/marketplace';
import { cn } from '@/utils/cn';
import { formatCurrency } from '@/utils/formatCurrency';

export interface ProductCardProps {
  name: string;
  brand: string;
  category: string;
  /** The price of one pack, as a number or as the text the backend sends ("1350.25"). */
  price: number | string;
  sellerName: string;
  availability: AvailabilityStatus;
  /** The physical form, e.g. "Granular" or "Wettable powder". Optional. */
  formulation?: string;
  /** e.g. "45 kg bag", "250 ml bottle". Optional. */
  packSize?: string;
  /** A picture of the product. A neutral placeholder is shown without one. */
  imageUrl?: string | null;
  /** The product's page. Renders "View Details" as a link. */
  detailsTo?: string;
  /** Called when "View Details" is pressed. Ignored if `detailsTo` is set. */
  onViewDetails?: () => void;
  className?: string;
}

/**
 * One product as offered by one seller. Purely presentational: it shows what it
 * is given and reports the "View Details" click. It does not fetch anything and
 * knows nothing about the cart.
 */
export function ProductCard({
  name,
  brand,
  category,
  price,
  sellerName,
  availability,
  formulation,
  packSize,
  imageUrl,
  detailsTo,
  onViewDetails,
  className,
}: ProductCardProps) {
  return (
    <article
      className={cn(
        'flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-card',
        className,
      )}
    >
      <div className="relative flex aspect-4/3 w-full shrink-0 items-center justify-center bg-beige">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={`${brand} ${name}`}
            className="absolute inset-0 size-full object-contain p-4"
            loading="lazy"
          />
        ) : (
          <Package className="size-12 text-line-strong" aria-hidden="true" />
        )}
        <StatusBadge status={availability} className="absolute top-3 left-3" />
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className="type-eyebrow text-accent-ink">{category}</p>
        <h3 className="mt-1.5 line-clamp-2 type-card-title text-ink">{name}</h3>
        <p className="mt-0.5 type-small text-ink-muted">{brand}</p>

        {formulation || packSize ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {formulation ? <Badge>{formulation}</Badge> : null}
            {packSize ? <Badge>{packSize}</Badge> : null}
          </div>
        ) : null}

        {/* mt-auto pushes price and action to the bottom, so cards in a row line up. */}
        <div className="mt-auto pt-4">
          <p className="text-xl leading-7 font-semibold text-primary">{formatCurrency(price)}</p>
          <p className="mt-1 flex items-center gap-1.5 type-small text-ink-muted">
            <Store className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">Sold by {sellerName}</span>
          </p>

          {detailsTo ? (
            <Link
              to={detailsTo}
              className={buttonStyles({ variant: 'outline', fullWidth: true, className: 'mt-4' })}
            >
              View Details
            </Link>
          ) : (
            <OutlineButton fullWidth className="mt-4" onClick={onViewDetails}>
              View Details
            </OutlineButton>
          )}
        </div>
      </div>
    </article>
  );
}
