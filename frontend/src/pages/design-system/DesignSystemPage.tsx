import { Container } from '@/components/layout/Container';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui';
import { ButtonsPreview } from './ButtonsPreview';
import { DisplayPreview } from './DisplayPreview';
import { FormsPreview } from './FormsPreview';
import { FoundationsPreview } from './FoundationsPreview';
import { MarketplacePreview } from './MarketplacePreview';

const SECTIONS = [
  { id: 'colors', label: 'Colors' },
  { id: 'typography', label: 'Typography' },
  { id: 'buttons', label: 'Buttons' },
  { id: 'forms', label: 'Forms' },
  { id: 'cards', label: 'Cards' },
  { id: 'badges', label: 'Badges' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'feedback', label: 'Loading states' },
  { id: 'category-cards', label: 'Category cards' },
  { id: 'product-cards', label: 'Product cards' },
  { id: 'trust-features', label: 'Trust features' },
];

/**
 * DEVELOPMENT ONLY. A catalogue of the design system, for checking components
 * by eye. It is reachable at /design-system while running `npm run dev`; the
 * route and this file are left out of production builds (see routes/lazyPages.ts).
 */
export default function DesignSystemPage() {
  return (
    <Container className="py-10 sm:py-14">
      <PageHeader
        eyebrow="Development only"
        title="Design system"
        description="Every reusable component of AgroMart in one place, with all of its variants and states."
        actions={<Badge tone="accent">Not part of the production site</Badge>}
      />

      <nav aria-label="Sections" className="mt-8">
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {SECTIONS.map((section) => (
            <li key={section.id}>
              <a href={`#${section.id}`} className="type-nav text-primary hover:underline">
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-10 flex flex-col gap-12">
        <FoundationsPreview />
        <ButtonsPreview />
        <FormsPreview />
        <DisplayPreview />
        <MarketplacePreview />
      </div>
    </Container>
  );
}
