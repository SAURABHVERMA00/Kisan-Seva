import { Card } from '@/components/ui';
import { PreviewGroup, PreviewSection } from './PreviewSection';
import { COLOR_GROUPS, TYPE_SAMPLES } from './tokens';

export function FoundationsPreview() {
  return (
    <>
      <PreviewSection
        id="colors"
        title="Color palette"
        description="Defined once in src/index.css. Components use the token names, never hex values."
      >
        {COLOR_GROUPS.map((group) => (
          <PreviewGroup key={group.title} label={group.title}>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {group.swatches.map((swatch) => (
                <li
                  key={swatch.token}
                  className="overflow-hidden rounded-card border border-line bg-surface"
                >
                  <div className={`h-16 border-b border-line ${swatch.className}`} />
                  <div className="p-3">
                    <p className="type-label text-ink">{swatch.name}</p>
                    <p className="mt-0.5 font-mono text-xs text-ink-muted">{swatch.token}</p>
                    <p className="font-mono text-xs text-ink-muted">{swatch.value}</p>
                  </div>
                </li>
              ))}
            </ul>
          </PreviewGroup>
        ))}
      </PreviewSection>

      <PreviewSection
        id="typography"
        title="Typography"
        description="Inter, with one utility class per kind of text."
      >
        <Card padding="none">
          <ul className="divide-y divide-line">
            {TYPE_SAMPLES.map((type) => (
              <li
                key={type.className}
                className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-[14rem_1fr] sm:gap-6 sm:p-5"
              >
                <div>
                  <p className="type-label text-ink">{type.name}</p>
                  <p className="font-mono text-xs text-ink-muted">{type.className}</p>
                  <p className="mt-1 text-xs text-ink-muted">{type.usage}</p>
                </div>
                <p className={`min-w-0 text-ink ${type.className}`}>{type.sample}</p>
              </li>
            ))}
          </ul>
        </Card>
      </PreviewSection>
    </>
  );
}
