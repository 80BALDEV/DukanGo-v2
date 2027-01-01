import React from 'react';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'hero';
}

/**
 * Reusable GPU-accelerated shimmer block (DukanGo left-to-right gradient wave).
 * Adapts automatically to Light Mode, Dark Mode, and Coral Dark Glossy Admin theme.
 */
export const Skeleton: React.FC<SkeletonProps> = ({
  className = '',
  variant = 'default',
  ...rest
}) => {
  const base = variant === 'hero' ? 'dg-shimmer-hero' : 'dg-shimmer';
  return <div aria-hidden="true" className={`${base} ${className}`} {...rest} />;
};

/** Zero-layout-shift grid of shop cards for Customer home feed. */
export const ShopCardSkeletonGrid: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div
    role="status"
    aria-label="Loading shops"
    className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="flex flex-col overflow-hidden rounded-3xl border border-neutral-200 bg-white dark:border-white/10 dark:bg-[#161b19]"
      >
        <Skeleton className="aspect-[16/9] w-full" />
        <div className="space-y-2.5 p-4">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-3/5 rounded-md" />
            <Skeleton className="h-5 w-12 rounded-lg" />
          </div>
          <Skeleton className="h-3 w-4/5 rounded-md" />
          <div className="flex items-center justify-between pt-1">
            <Skeleton className="h-3 w-20 rounded-md" />
            <Skeleton className="h-3 w-16 rounded-md" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

/** Zero-layout-shift product/inventory list rows for Customer & Partner portals. */
export const ProductListSkeleton: React.FC<{ count?: number }> = ({ count = 5 }) => (
  <div
    role="status"
    aria-label="Loading products"
    className="overflow-hidden rounded-3xl border border-neutral-200 bg-white divide-y divide-neutral-100 dark:border-white/10 dark:bg-[#161b19] dark:divide-white/10"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="flex items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <Skeleton className="h-16 w-16 shrink-0 rounded-2xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2 rounded-md" />
            <Skeleton className="h-3 w-3/4 rounded-md" />
            <Skeleton className="h-3.5 w-20 rounded-md" />
          </div>
        </div>
        <Skeleton className="h-9 w-20 shrink-0 rounded-xl" />
      </div>
    ))}
  </div>
);

/** Zero-layout-shift order/request cards for Customer, Shopkeeper, and Rider apps. */
export const OrderCardSkeletonList: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div
    role="status"
    aria-label="Loading orders"
    className="grid grid-cols-1 gap-4 lg:grid-cols-2"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="rounded-3xl border border-neutral-200 bg-white p-5 space-y-4 dark:border-white/10 dark:bg-[#161b19]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2 flex-1">
            <Skeleton className="h-3 w-28 rounded-md" />
            <Skeleton className="h-5 w-44 rounded-md" />
            <Skeleton className="h-3 w-3/4 rounded-md" />
          </div>
          <Skeleton className="h-12 w-20 shrink-0 rounded-2xl" />
        </div>
        <Skeleton className="h-16 w-full rounded-2xl" />
        <div className="flex gap-2.5">
          <Skeleton className="h-11 flex-1 rounded-xl" />
          <Skeleton className="h-11 flex-1 rounded-xl" />
        </div>
      </div>
    ))}
  </div>
);

/** Zero-layout-shift chat/ticket list rows for Admin Support & Help Chat. */
export const ChatListSkeleton: React.FC<{ count?: number }> = ({ count = 5 }) => (
  <div role="status" aria-label="Loading conversations" className="space-y-2.5">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="dg-admin-surface flex items-start gap-3 rounded-2xl p-3.5"
      >
        <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3.5 w-2/5 rounded-md" />
            <Skeleton className="h-4 w-14 rounded-md" />
          </div>
          <Skeleton className="h-3 w-3/5 rounded-md" />
          <Skeleton className="h-2.5 w-4/5 rounded-md" />
        </div>
      </div>
    ))}
  </div>
);

/** Zero-layout-shift table rows for Admin Riders, Customers, Shopkeepers, and Payouts. */
export const TableRowSkeletonList: React.FC<{ count?: number; heightClass?: string }> = ({
  count = 4,
  heightClass = 'h-16',
}) => (
  <div role="status" aria-label="Loading table rows" className="space-y-2.5">
    {Array.from({ length: count }).map((_, i) => (
      <Skeleton key={i} className={`${heightClass} w-full rounded-2xl`} />
    ))}
  </div>
);
