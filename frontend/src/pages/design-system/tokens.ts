/**
 * The swatches shown on the preview page. `className` paints the swatch with
 * the real token, so the colour you see is always the one from index.css.
 * `value` is only printed next to it for reference; keep it in step by hand.
 */
export interface ColorSwatch {
  name: string;
  token: string;
  className: string;
  value: string;
}

export interface ColorGroup {
  title: string;
  swatches: ColorSwatch[];
}

export const COLOR_GROUPS: ColorGroup[] = [
  {
    title: 'Primary',
    swatches: [
      { name: 'Forest Green', token: 'primary', className: 'bg-primary', value: '#14532D' },
      {
        name: 'Deep Green',
        token: 'primary-hover',
        className: 'bg-primary-hover',
        value: '#166534',
      },
      { name: 'Fresh Green', token: 'fresh', className: 'bg-fresh', value: '#22C55E' },
      { name: 'Green tint', token: 'primary-soft', className: 'bg-primary-soft', value: '#ECF5EE' },
    ],
  },
  {
    title: 'Secondary',
    swatches: [
      { name: 'Earthy Gold', token: 'accent', className: 'bg-accent', value: '#D4A843' },
      { name: 'Gold text', token: 'accent-ink', className: 'bg-accent-ink', value: '#7A5C12' },
      { name: 'Warm Beige', token: 'beige', className: 'bg-beige', value: '#F7F5EF' },
    ],
  },
  {
    title: 'Neutral',
    swatches: [
      { name: 'White', token: 'surface', className: 'bg-surface', value: '#FFFFFF' },
      { name: 'Light Background', token: 'canvas', className: 'bg-canvas', value: '#F8FAF8' },
      { name: 'Border', token: 'line', className: 'bg-line', value: '#E5E7EB' },
      { name: 'Text Primary', token: 'ink', className: 'bg-ink', value: '#1F2937' },
      { name: 'Text Secondary', token: 'ink-muted', className: 'bg-ink-muted', value: '#6B7280' },
    ],
  },
  {
    title: 'Semantic',
    swatches: [
      { name: 'Success', token: 'success', className: 'bg-success', value: '#16A34A' },
      { name: 'Warning', token: 'warning', className: 'bg-warning', value: '#D97706' },
      { name: 'Error', token: 'error', className: 'bg-error', value: '#DC2626' },
      { name: 'Info', token: 'info', className: 'bg-info', value: '#2563EB' },
    ],
  },
];

export interface TypeSample {
  name: string;
  className: string;
  usage: string;
  sample: string;
}

export const TYPE_SAMPLES: TypeSample[] = [
  {
    name: 'Page heading',
    className: 'type-page-title',
    usage: 'One per page (h1)',
    sample: 'Everything Your Farm Needs.',
  },
  {
    name: 'Section heading',
    className: 'type-section-title',
    usage: 'Sections of a page (h2)',
    sample: 'Shop by category',
  },
  {
    name: 'Card heading',
    className: 'type-card-title',
    usage: 'Cards and list items (h3)',
    sample: 'Urea 46% N',
  },
  {
    name: 'Body',
    className: 'type-body',
    usage: 'Paragraphs',
    sample: 'Buy farm inputs from verified local shops, with clear prices from each seller.',
  },
  {
    name: 'Small',
    className: 'type-small',
    usage: 'Descriptions and help text',
    sample: 'Sold by Sample Agro Centre',
  },
  { name: 'Label', className: 'type-label', usage: 'Form labels', sample: 'Mobile number' },
  { name: 'Button', className: 'type-button', usage: 'Buttons', sample: 'View Details' },
  {
    name: 'Navigation',
    className: 'type-nav',
    usage: 'Menus and links in the header',
    sample: 'Categories',
  },
  {
    name: 'Eyebrow',
    className: 'type-eyebrow',
    usage: 'Small line above a heading',
    sample: 'Fertilizers',
  },
];
