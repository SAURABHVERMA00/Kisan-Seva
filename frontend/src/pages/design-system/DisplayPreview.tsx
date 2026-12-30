import { BadgeCheck, Info, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import {
  Alert,
  Avatar,
  Badge,
  Card,
  Divider,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  PrimaryButton,
  SkeletonLoader,
  Spinner,
  StatusBadge,
  Tooltip,
} from '@/components/ui';
import { ProductCardSkeleton } from '@/components/marketplace';
import { PreviewGroup, PreviewSection } from './PreviewSection';

const ROW = 'flex flex-wrap items-center gap-3';

const SAMPLE_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'PLACED',
  'READY_FOR_DISPATCH',
  'SHIPPED',
  'DELIVERED',
  'PARTIALLY_COMPLETED',
  'CANCELLED',
  'UNPAID',
  'PAID',
  'IN_STOCK',
  'LOW_STOCK',
  'OUT_OF_STOCK',
];

export function DisplayPreview() {
  const [alertOpen, setAlertOpen] = useState(true);

  return (
    <>
      <PreviewSection
        id="cards"
        title="Cards"
        description="The surface that groups related content."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <h3 className="type-card-title text-ink">Default card</h3>
            <p className="mt-1 type-small text-ink-muted">Border, subtle shadow, medium padding.</p>
          </Card>
          <Card interactive>
            <h3 className="type-card-title text-ink">Interactive card</h3>
            <p className="mt-1 type-small text-ink-muted">Lifts slightly on hover.</p>
          </Card>
          <Card padding="none">
            <div className="p-5">
              <h3 className="type-card-title text-ink">Card with sections</h3>
              <p className="mt-1 type-small text-ink-muted">
                Padding &ldquo;none&rdquo; and a divider.
              </p>
            </div>
            <Divider />
            <div className="flex items-center gap-3 p-5">
              <Avatar name="Sample Agro Centre" />
              <div className="min-w-0">
                <p className="type-label text-ink">Sample Agro Centre</p>
                <p className="type-small text-ink-muted">Sample seller</p>
              </div>
            </div>
          </Card>
        </div>
      </PreviewSection>

      <PreviewSection id="badges" title="Badges, avatars and dividers">
        <PreviewGroup label="Badge tones">
          <div className={ROW}>
            <Badge>Neutral</Badge>
            <Badge tone="primary">Primary</Badge>
            <Badge tone="accent">Accent</Badge>
            <Badge tone="success" icon={BadgeCheck}>
              Verified
            </Badge>
            <Badge tone="warning">Warning</Badge>
            <Badge tone="error">Error</Badge>
            <Badge tone="info">Info</Badge>
          </div>
        </PreviewGroup>

        <PreviewGroup label="Status badges (codes as the backend sends them)">
          <div className={ROW}>
            {SAMPLE_STATUSES.map((status) => (
              <StatusBadge key={status} status={status} />
            ))}
            <StatusBadge status="CUSTOM" label="Custom label" tone="accent" />
          </div>
        </PreviewGroup>

        <PreviewGroup label="Avatars">
          <div className={ROW}>
            <Avatar name="Ravi Kumar" size="sm" />
            <Avatar name="Ravi Kumar" />
            <Avatar name="Sample Agro Centre" size="lg" />
            <Avatar name="Broken image falls back" src="/does-not-exist.png" />
          </div>
        </PreviewGroup>

        <PreviewGroup label="Dividers and tooltip">
          <div className="max-w-md space-y-4">
            <Divider />
            <Divider label="or" />
            <div className="flex h-10 items-center gap-3">
              <span className="type-small text-ink">Left</span>
              <Divider orientation="vertical" />
              <span className="type-small text-ink">Right</span>
              <Divider orientation="vertical" />
              <Tooltip content="Extra help shown on hover or focus">
                <IconButton icon={Info} label="More information" size="sm" />
              </Tooltip>
            </div>
          </div>
        </PreviewGroup>
      </PreviewSection>

      <PreviewSection id="alerts" title="Alerts">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Alert tone="success" title="Order placed">
            Your order has been sent to the shops.
          </Alert>
          <Alert tone="info" title="Payment window">
            An order must be paid within 30 minutes.
          </Alert>
          <Alert tone="warning" title="Low stock">
            Only a few packs are left with this seller.
          </Alert>
          <Alert tone="error" title="Could not save">
            Check your connection and try again.
          </Alert>
          <Alert tone="info">An alert without a title.</Alert>
          {alertOpen ? (
            <Alert tone="success" title="Dismissible" onDismiss={() => setAlertOpen(false)}>
              Press the close button.
            </Alert>
          ) : (
            <PrimaryButton size="sm" className="self-start" onClick={() => setAlertOpen(true)}>
              Show the dismissible alert again
            </PrimaryButton>
          )}
        </div>
      </PreviewSection>

      <PreviewSection id="feedback" title="Loading, empty and error states">
        <PreviewGroup label="Spinner">
          <div className={`${ROW} text-primary`}>
            <Spinner size="sm" label="Loading" />
            <Spinner size="md" label="Loading" />
            <Spinner size="lg" label="Loading" />
          </div>
        </PreviewGroup>

        <PreviewGroup label="Loading state">
          <Card>
            <LoadingState label="Loading products" />
          </Card>
        </PreviewGroup>

        <PreviewGroup label="Skeleton loaders">
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <div className="flex items-center gap-3">
                <SkeletonLoader variant="circle" className="size-10 shrink-0" />
                <SkeletonLoader lines={2} className="flex-1" />
              </div>
              <SkeletonLoader lines={3} className="mt-5" />
            </Card>
            <ProductCardSkeleton />
          </div>
        </PreviewGroup>

        <PreviewGroup label="Empty and error states">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card padding="none">
              <EmptyState
                icon={Search}
                title="No products found"
                description="Try a different search term or remove a filter."
                action={<PrimaryButton leftIcon={Plus}>Sample action</PrimaryButton>}
              />
            </Card>
            <Card padding="none">
              <ErrorState message="The products could not be loaded." onRetry={() => undefined} />
            </Card>
          </div>
        </PreviewGroup>
      </PreviewSection>
    </>
  );
}
