import { useEffect, useState, type FormEvent } from 'react';
import { Bell, Check, X } from 'lucide-react';
import { formatPrice } from '../shared/catalog.ts';
import type { Product } from '../shared/types.ts';
import { TextilePlate } from './TextilePlate.tsx';

interface ProductDetailModalProps {
  product: Product | null;
  shopperId: string;
  isNotified: boolean;
  interestCount: number;
  isSubmitting: boolean;
  onClose: () => void;
  onNotify: (
    product: Product,
    options?: { email?: string; sizePreference?: string }
  ) => Promise<{ alreadyRegistered: boolean; message: string } | null>;
}

export function ProductDetailModal({
  product,
  shopperId,
  isNotified,
  interestCount,
  isSubmitting,
  onClose,
  onNotify,
}: ProductDetailModalProps) {
  const [selectedSize, setSelectedSize] = useState('M');
  const [email, setEmail] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'saved' | 'duplicate' | 'error'; text: string } | null>(null);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    if (!product) return;
    setSelectedSize(product.sizes.includes('M') ? 'M' : product.sizes[0] ?? 'M');
    setEmail('');
    setFeedback(null);
    setImageError(false);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFeedback({ type: 'error', text: 'Enter a valid email address or leave this field blank.' });
      return;
    }

    const result = await onNotify(product, {
      sizePreference: selectedSize,
      ...(trimmedEmail ? { email: trimmedEmail } : {}),
    });
    if (result) {
      setFeedback({
        type: result.alreadyRegistered ? 'duplicate' : 'saved',
        text: result.message,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#181816]/45 backdrop-blur-[2px] p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-detail-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[920px] max-h-[92vh] overflow-y-auto clean-scroll bg-[#FAF9F7] border border-[#E5E2DC] shadow-[0_24px_60px_rgba(24,24,22,0.18)]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute right-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center bg-[#FAF9F7]/90 border border-[#E5E2DC] text-[#181816] hover:bg-[#F2F0EC] transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          {/* Left Studio Frame */}
          <div className="md:col-span-6 bg-[#F2F0EC] aspect-[3/4] md:aspect-auto md:min-h-[540px] relative overflow-hidden">
            {product.imageUrl && !imageError ? (
              <img
                src={product.imageUrl}
                alt={`${product.name} in ${product.color}`}
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="h-full w-full object-cover object-center"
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
          </div>

          {/* Right Contiguous Purchase / Interest Module */}
          <div className="md:col-span-6 p-6 sm:p-8 flex flex-col">
            <div className="flex items-center gap-2 text-xs text-[#6C6962]">
              <span>{product.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#52504A]">{product.status}</span>
            </div>

            <h2
              id="product-detail-title"
              className="mt-2 font-serif text-3xl sm:text-[34px] leading-[1.15] text-[#181816]"
            >
              {product.name}
            </h2>

            <div className="mt-3 flex items-baseline gap-4">
              <span className="font-mono text-xl font-medium text-[#181816] tabular-nums">
                {formatPrice(product.price)}
              </span>
              <span className="text-xs text-[#6C6962]">
                {interestCount} unique {interestCount === 1 ? 'signal' : 'signals'} recorded
              </span>
            </div>

            <p className="mt-5 text-sm leading-relaxed text-[#52504A]">{product.description}</p>

            {/* Garment specifications */}
            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-b border-[#E5E2DC] py-4 text-xs">
              <div>
                <dt className="text-[#6C6962]">Color</dt>
                <dd className="mt-0.5 flex items-center gap-2 font-medium text-[#181816]">
                  <span
                    className="inline-block h-3 w-3 border border-[#181816]/20"
                    style={{ backgroundColor: product.colorHex }}
                    aria-hidden="true"
                  />
                  {product.color}
                </dd>
              </div>
              <div>
                <dt className="text-[#6C6962]">Fit</dt>
                <dd className="mt-0.5 font-medium text-[#181816]">{product.fit}</dd>
              </div>
              <div>
                <dt className="text-[#6C6962]">Fabric</dt>
                <dd className="mt-0.5 font-medium text-[#181816]">{product.fabric}</dd>
              </div>
              <div>
                <dt className="text-[#6C6962]">Weight</dt>
                <dd className="mt-0.5 font-mono font-medium text-[#181816]">{product.weight}</dd>
              </div>
            </dl>

            {/* Pre-launch Notify me form */}
            <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4 flex-1">
              <div>
                <span className="block text-xs font-medium text-[#181816] mb-2">
                  Preferred size (optional)
                </span>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Preferred size">
                  {product.sizes.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      aria-pressed={selectedSize === size}
                      className={`min-w-[44px] min-h-[40px] px-3 text-xs font-mono border transition-colors cursor-pointer ${
                        selectedSize === size
                          ? 'bg-[#181816] text-[#FAF9F7] border-[#181816]'
                          : 'bg-transparent text-[#52504A] border-[#D8D4CC] hover:border-[#181816]'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="detail-email" className="block text-xs font-medium text-[#181816] mb-1.5">
                  Test email for launch alert (optional)
                </label>
                <input
                  id="detail-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="shopper@example.com"
                  className="w-full min-h-[42px] px-3 text-sm bg-white border border-[#D8D4CC] text-[#181816] placeholder:text-[#9A968E] focus:border-[#181816] focus:outline-none"
                />
                <p className="mt-1.5 text-[11px] text-[#6C6962]">
                  Recording under shopper ID <span className="font-mono text-[#181816]">{shopperId}</span> — counted once per product.
                </p>
              </div>

              {feedback && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`p-3 text-xs leading-relaxed border ${
                    feedback.type === 'error'
                      ? 'bg-[#FDF4F3] border-[#E4C2BE] text-[#8A2C22]'
                      : feedback.type === 'duplicate'
                        ? 'bg-[#F5F2EB] border-[#DDD3C0] text-[#5F4B2A]'
                        : 'bg-[#E8EEEB] border-[#C7D4CD] text-[#24362E]'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={`mt-auto inline-flex w-full items-center justify-center gap-2 min-h-[46px] px-5 py-3 text-xs font-medium tracking-wide transition-colors cursor-pointer disabled:opacity-60 ${
                  isNotified
                    ? 'bg-[#E8EEEB] text-[#24362E] hover:bg-[#DDE6E1]'
                    : 'bg-[#181816] text-[#FAF9F7] hover:bg-[#2F2F2B]'
                }`}
              >
                {isNotified ? (
                  <>
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{isSubmitting ? 'Checking...' : 'Already notified — check again'}</span>
                  </>
                ) : (
                  <>
                    <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{isSubmitting ? 'Saving interest...' : 'Notify me when available'}</span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-[#6C6962]">{product.careNote}</p>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
