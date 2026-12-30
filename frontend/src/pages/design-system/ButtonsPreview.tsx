import { ArrowRight, Pencil, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  DangerButton,
  IconButton,
  OutlineButton,
  PrimaryButton,
  SecondaryButton,
  Tooltip,
} from '@/components/ui';
import { PreviewGroup, PreviewSection } from './PreviewSection';

const ROW = 'flex flex-wrap items-center gap-3';

export function ButtonsPreview() {
  const [loading, setLoading] = useState(false);

  // Pretends to wait for a request, to show the loading state in motion.
  const simulateRequest = () => {
    setLoading(true);
    window.setTimeout(() => setLoading(false), 1500);
  };

  return (
    <PreviewSection
      id="buttons"
      title="Buttons"
      description="Four named variants plus the icon button. All share sizes, states and focus ring."
    >
      <PreviewGroup label="Variants">
        <div className={ROW}>
          <PrimaryButton>Primary</PrimaryButton>
          <SecondaryButton>Secondary</SecondaryButton>
          <OutlineButton>Outline</OutlineButton>
          <DangerButton>Danger</DangerButton>
        </div>
      </PreviewGroup>

      <PreviewGroup label="Sizes">
        <div className={ROW}>
          <PrimaryButton size="sm">Small</PrimaryButton>
          <PrimaryButton size="md">Medium</PrimaryButton>
          <PrimaryButton size="lg">Large</PrimaryButton>
        </div>
      </PreviewGroup>

      <PreviewGroup label="With icons">
        <div className={ROW}>
          <PrimaryButton leftIcon={Plus}>Add product</PrimaryButton>
          <SecondaryButton rightIcon={ArrowRight}>Continue</SecondaryButton>
          <OutlineButton leftIcon={Pencil}>Edit</OutlineButton>
          <DangerButton leftIcon={Trash2}>Delete</DangerButton>
        </div>
      </PreviewGroup>

      <PreviewGroup label="Disabled">
        <div className={ROW}>
          <PrimaryButton disabled>Primary</PrimaryButton>
          <SecondaryButton disabled>Secondary</SecondaryButton>
          <OutlineButton disabled>Outline</OutlineButton>
          <DangerButton disabled>Danger</DangerButton>
        </div>
      </PreviewGroup>

      <PreviewGroup label="Loading">
        <div className={ROW}>
          <PrimaryButton loading>Saving</PrimaryButton>
          <OutlineButton loading>Loading</OutlineButton>
          <PrimaryButton loading={loading} onClick={simulateRequest}>
            {loading ? 'Working' : 'Click to load'}
          </PrimaryButton>
        </div>
      </PreviewGroup>

      <PreviewGroup label="Full width">
        <div className="max-w-sm">
          <PrimaryButton fullWidth leftIcon={ShoppingBag}>
            Full-width button
          </PrimaryButton>
        </div>
      </PreviewGroup>

      <PreviewGroup label="Icon buttons (hover or focus for the tooltip)">
        <div className={ROW}>
          <Tooltip content="Edit item">
            <IconButton icon={Pencil} label="Edit item" />
          </Tooltip>
          <Tooltip content="Add item">
            <IconButton icon={Plus} label="Add item" variant="primary" />
          </Tooltip>
          <Tooltip content="Add to list">
            <IconButton icon={ShoppingBag} label="Add to list" variant="outline" />
          </Tooltip>
          <Tooltip content="Delete item" side="bottom">
            <IconButton icon={Trash2} label="Delete item" variant="danger" />
          </Tooltip>
          <IconButton icon={Pencil} label="Edit item (small)" size="sm" variant="outline" />
          <IconButton icon={Pencil} label="Edit item (large)" size="lg" variant="outline" />
          <IconButton icon={Pencil} label="Edit item (disabled)" variant="outline" disabled />
          <IconButton icon={Pencil} label="Saving" variant="outline" loading />
        </div>
      </PreviewGroup>
    </PreviewSection>
  );
}
