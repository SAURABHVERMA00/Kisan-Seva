import {
  BadgeCheck,
  Bug,
  FlaskConical,
  IndianRupee,
  Leaf,
  PackageCheck,
  ShieldCheck,
  Sprout,
  Truck,
  Wheat,
  type LucideIcon,
} from 'lucide-react';
import sampleProductImage from '@/assets/sample-product.svg';
import type { ProductCardProps } from '@/components/marketplace';

/**
 * SAMPLE DATA for the design-system preview only.
 *
 * Nothing here comes from the backend and nothing here is used by a real page.
 * Brands, sellers, prices and counts are invented to show how the components
 * look with realistic text. Product names are plain composition names; no
 * usage, dosage or safety information is given or implied.
 */

interface SampleCategory {
  name: string;
  description: string;
  icon: LucideIcon;
  productCount: number;
}

export const SAMPLE_CATEGORIES: SampleCategory[] = [
  {
    name: 'Fertilizers',
    description: 'Urea, DAP, NPK, potash and more',
    icon: Sprout,
    productCount: 128,
  },
  {
    name: 'Insecticides',
    description: 'Products for insect pest control',
    icon: Bug,
    productCount: 86,
  },
  {
    name: 'Fungicides',
    description: 'Products for fungal disease control',
    icon: ShieldCheck,
    productCount: 54,
  },
  { name: 'Herbicides', description: 'Products for weed control', icon: Leaf, productCount: 41 },
  {
    name: 'Micronutrients',
    description: 'Zinc, boron, iron and blends',
    icon: FlaskConical,
    productCount: 37,
  },
  { name: 'Seeds', description: 'Field crop and vegetable seeds', icon: Wheat, productCount: 1 },
];

export const SAMPLE_PRODUCTS: ProductCardProps[] = [
  {
    name: 'Urea 46% N',
    brand: 'Sample Brand A',
    category: 'Fertilizers',
    formulation: 'Granular',
    packSize: '45 kg bag',
    price: '266.50',
    sellerName: 'Sample Agro Centre',
    availability: 'IN_STOCK',
    imageUrl: sampleProductImage,
  },
  {
    name: 'Imidacloprid 17.8% SL',
    brand: 'Sample Brand B',
    category: 'Insecticides',
    formulation: 'Soluble liquid',
    packSize: '250 ml bottle',
    price: 485,
    sellerName: 'Sample Krishi Kendra',
    availability: 'LOW_STOCK',
    imageUrl: sampleProductImage,
  },
  {
    name: 'Mancozeb 75% WP, a deliberately long product name to show how two lines are clamped',
    brand: 'Sample Brand C',
    category: 'Fungicides',
    formulation: 'Wettable powder',
    packSize: '500 g pack',
    price: '1350.25',
    sellerName: 'Sample Farm Supplies and Fertilizer Depot',
    availability: 'OUT_OF_STOCK',
    imageUrl: null,
  },
  {
    name: 'Zinc Sulphate 21%',
    brand: 'Sample Brand D',
    category: 'Micronutrients',
    price: 720,
    sellerName: 'Sample Agro Centre',
    availability: 'IN_STOCK',
    imageUrl: sampleProductImage,
  },
];

interface SampleTrustFeature {
  icon: LucideIcon;
  title: string;
  description: string;
}

export const SAMPLE_TRUST_FEATURES: SampleTrustFeature[] = [
  {
    icon: BadgeCheck,
    title: 'Verified Sellers',
    description: 'Every shop is reviewed before it can sell.',
  },
  {
    icon: PackageCheck,
    title: 'Quality Products',
    description: 'Products are listed from a managed catalogue.',
  },
  {
    icon: IndianRupee,
    title: 'Transparent Pricing',
    description: 'Each seller shows its own price up front.',
  },
  {
    icon: Truck,
    title: 'Convenient Ordering',
    description: 'Order from several shops in one checkout.',
  },
];
