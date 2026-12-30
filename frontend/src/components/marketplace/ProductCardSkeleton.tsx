import { SkeletonLoader } from '@/components/ui';

/** The outline of a ProductCard, shown in its place while products load. */
export function ProductCardSkeleton() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface">
      <SkeletonLoader variant="block" className="aspect-4/3 w-full rounded-none" />
      <div className="flex flex-col gap-3 p-4">
        <SkeletonLoader className="w-1/3" />
        <SkeletonLoader lines={2} />
        <SkeletonLoader variant="block" className="mt-2 h-7 w-24" />
        <SkeletonLoader variant="block" className="mt-1 h-11 w-full" />
      </div>
    </div>
  );
}
