import { useState } from 'react';
import { Bell, Check } from 'lucide-react';
import { formatPrice } from '../shared/catalog.ts';
import type { Product } from '../shared/types.ts';
import { TextilePlate } from './TextilePlate.tsx';

interface ProductCardProps {
  product: Product;
  isNotified: boolean;
  interestCount: number;
  isSubmitting: boolean;
  onNotify: (product: Product) => void;
  onOpenDetail: (product: Product) => void;
}

export function ProductCard({
  product,
  isNotified,
  interestCount,
  isSubmitting,
  onNotify,
  onOpenDetail,
}: ProductCardProps) {
  const [imageError, setImageError] = useState(false);

  return (
    <article className="group flex flex-col h-full">
      {/* Studio visual frame (3:4 portrait uniform across all 10 products) */}
      <button
        type="button"
        onClick={() => onOpenDetail(product)}
        aria-label={`View details for ${product.name}`}
        className="relative aspect-[3/4] w-full overflow-hidden bg-[#F2F0EC] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181816]"
      >
        {product.imageUrl && !imageError ? (
          <img
            src={product.imageUrl}
            alt={`${product.name} in ${product.color}`}
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
          />
        ) : (
          <TextilePlate
            silhouette={product.silhouette ?? 'oxford-shirt'}
            colorHex={product.colorHex}
            colorName={product.color}
            weight={product.weight}
            sku={product.sku}
          />
        )}
      </button>

      {/* Clean unboxed metadata (Zero-Pill Discipline) */}
      <div className="flex flex-1 flex-col pt-4">
        <div className="flex items-center justify-between gap-2 text-xs text-[#6C6962]">
          <span className="truncate">
            {product.category}
            <span aria-hidden="true" className="mx-1.5">·</span>
            {product.color}
          </span>
          <span className="shrink-0 whitespace-nowrap font-medium text-[#52504A]">
            {product.status}
          </span>
        </div>

        <div className="mt-1.5 flex items-baseline justify-between gap-3">
          <h3 className="text-[16px] font-medium leading-snug text-[#181816]">
            <button
              type="button"
              onClick={() => onOpenDetail(product)}
              className="text-left hover:underline underline-offset-4 decoration-[#181816]/40 cursor-pointer"
            >
              {product.name}
            </button>
          </h3>
          <span className="shrink-0 font-mono text-[15px] font-medium text-[#181816] tabular-nums">
            {formatPrice(product.price)}
          </span>
        </div>

        <p className="mt-1 text-xs text-[#6C6962] truncate">
          {product.fabric} · {product.weight}
        </p>

        {/* Contiguous Notify me action anchored evenly at bottom */}
        <div className="mt-auto pt-4 flex items-center justify-between gap-3 border-t border-[#E5E2DC] mt-4">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onNotify(product)}
            aria-label={
              isNotified
                ? `Already notified for ${product.name}`
                : `Notify me when ${product.name} launches`
            }
            aria-pressed={isNotified}
            className={`inline-flex flex-1 items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-medium tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
              isNotified
                ? 'bg-[#E8EEEB] text-[#24362E] hover:bg-[#DDE6E1]'
                : 'bg-[#181816] text-[#FAF9F7] hover:bg-[#2F2F2B]'
            }`}
          >
            {isNotified ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Interest saved</span>
              </>
            ) : (
              <>
                <Bell className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{isSubmitting ? 'Saving...' : 'Notify me'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenDetail(product)}
            className="min-h-[42px] px-2 text-xs font-medium text-[#52504A] hover:text-[#181816] underline-offset-4 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Details
          </button>
        </div>

        {interestCount > 0 && (
          <p className="mt-2 text-[11px] font-mono text-[#6C6962] tabular-nums">
            {interestCount} {interestCount === 1 ? 'shopper' : 'shoppers'} interested
          </p>
        )}
      </div>
    </article>
  );
}
