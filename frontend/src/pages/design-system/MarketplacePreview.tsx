import { useState } from 'react';
import { CategoryCard, ProductCard, TrustFeatureCard } from '@/components/marketplace';
import { Alert } from '@/components/ui';
import { PreviewSection } from './PreviewSection';
import { SAMPLE_CATEGORIES, SAMPLE_PRODUCTS, SAMPLE_TRUST_FEATURES } from './sampleData';

export function MarketplacePreview() {
  const [lastAction, setLastAction] = useState<string | null>(null);

  return (
    <>
      <Alert tone="info" title="Sample data" className="mt-10">
        The categories, products, brands, sellers and prices below are invented for this preview.
        They do not come from the backend.
      </Alert>

      {lastAction ? (
        <p className="mt-4 type-small text-ink-muted" role="status">
          Last action: {lastAction}
        </p>
      ) : null}

      <PreviewSection
        id="category-cards"
        title="Category cards"
        description="The whole card is one link or button. The last one has no action."
      >
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SAMPLE_CATEGORIES.map((category, index) => (
            <li key={category.name}>
              <CategoryCard
                {...category}
                onClick={
                  index === SAMPLE_CATEGORIES.length - 1
                    ? undefined
                    : () => setLastAction(`opened category "${category.name}"`)
                }
              />
            </li>
          ))}
        </ul>
      </PreviewSection>

      <PreviewSection
        id="product-cards"
        title="Product cards"
        description="One column on phones, two on tablets, four on desktops. Prices and actions line up along the bottom."
      >
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SAMPLE_PRODUCTS.map((product) => (
            <li key={product.name}>
              <ProductCard
                {...product}
                onViewDetails={() => setLastAction(`view details of "${product.name}"`)}
              />
            </li>
          ))}
        </ul>
      </PreviewSection>

      <PreviewSection id="trust-features" title="Trust feature cards">
        <ul className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {SAMPLE_TRUST_FEATURES.map((feature) => (
            <li key={feature.title}>
              <TrustFeatureCard {...feature} />
            </li>
          ))}
        </ul>
      </PreviewSection>
    </>
  );
}
