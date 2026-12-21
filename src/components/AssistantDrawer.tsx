import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUp, Bell, Check, MessageSquare, X } from 'lucide-react';
import { formatPrice } from '../shared/catalog.ts';
import type { AssistantApiResponse, ParsedSearchConstraints, Product } from '../shared/types.ts';
import { TextilePlate } from './TextilePlate.tsx';

interface AssistantDrawerProps {
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  notifiedProductIds: Set<string>;
  submittingProductId: string | null;
  onNotify: (product: Product) => void;
  onOpenProduct: (product: Product) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  response?: AssistantApiResponse;
}

const EXAMPLE_QUERIES = [
  'White shirt',
  'Shirts under 1000',
  'White shirts under 1000',
  'Purple jacket under 100',
];

function formatConstraintsSummary(constraints: ParsedSearchConstraints): string[] {
  const parts: string[] = [];
  if (constraints.category) parts.push(`Category: ${constraints.category}`);
  if (constraints.colors.length > 0) parts.push(`Color: ${constraints.colors.join(', ')}`);
  if (constraints.maxPrice !== null) {
    const op = constraints.priceOperator === 'lte' ? '≤' : '<';
    parts.push(`Price ${op} ${formatPrice(constraints.maxPrice)}`);
  }
  if (constraints.minPrice !== null) {
    const op = constraints.priceOperator === 'gte' ? '≥' : '>';
    parts.push(`Price ${op} ${formatPrice(constraints.minPrice)}`);
  }
  if (parts.length === 0 && constraints.keywords.length > 0) {
    parts.push(`Keywords: ${constraints.keywords.join(', ')}`);
  }
  return parts;
}

export function AssistantDrawer({
  isOpen,
  onOpen,
  onClose,
  notifiedProductIds,
  submittingProductId,
  onNotify,
  onOpenProduct,
}: AssistantDrawerProps) {
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 120);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const sendQuery = async (rawQuery: string) => {
    const query = rawQuery.trim();
    if (!query || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: query,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });

      const isJson = (res.headers.get('content-type') || '').includes('application/json');
      const data = isJson ? ((await res.json()) as Partial<AssistantApiResponse> & { error?: string }) : null;
      if (!res.ok || !data) {
        throw new Error(data?.error || 'Could not reach the product finder.');
      }

      const assistantPayload = data as AssistantApiResponse;
      setMessages((prev) => [
        ...prev,
        {
          id: `asst-${Date.now()}`,
          role: 'assistant',
          text: assistantPayload.summaryMessage,
          response: assistantPayload,
        },
      ]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Something went wrong while searching.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'error',
          text: msg,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuery(input);
  };

  return (
    <>
      {/* Persistent bottom-right floating trigger button */}
      {!isOpen && (
        <button
          type="button"
          onClick={onOpen}
          aria-label="Open AI product finder"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 min-h-[48px] bg-[#181816] px-5 py-3 text-xs font-medium tracking-wide text-[#FAF9F7] shadow-[0_12px_32px_rgba(24,24,22,0.22)] hover:bg-[#2F2F2B] transition-all cursor-pointer"
        >
          <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Ask product finder</span>
        </button>
      )}

      {/* Slide-over drawer (responsive bottom sheet on mobile, right panel on desktop) */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end items-end sm:items-stretch bg-[#181816]/35 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="assistant-drawer-title"
          onClick={onClose}
        >
          <aside
            className="flex h-[88vh] sm:h-full w-full sm:w-[440px] flex-col bg-[#FAF9F7] border-t sm:border-t-0 sm:border-l border-[#E5E2DC] shadow-[0_20px_50px_rgba(24,24,22,0.2)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[#E5E2DC] px-5 py-4 bg-[#FAF9F7]">
              <div>
                <h2
                  id="assistant-drawer-title"
                  className="font-serif text-2xl leading-none text-[#181816]"
                >
                  Product Finder
                </h2>
                <p className="mt-1.5 text-xs text-[#6C6962]">
                  Describe type, color, or budget in INR (₹)
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close product finder and continue browsing"
                className="inline-flex h-10 w-10 items-center justify-center text-[#52504A] hover:text-[#181816] hover:bg-[#F2F0EC] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Conversation area */}
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto clean-scroll px-5 py-5 space-y-5"
            >
              {/* Welcome state */}
              <div className="space-y-3 border-b border-[#E5E2DC] pb-5">
                <p className="text-sm leading-relaxed text-[#52504A]">
                  Ask in plain language to filter the NNStore capsule. Every result pulls
                  directly from our catalog so prices and availability always match.
                </p>
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-[#6C6962]">
                    Try an example query
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {EXAMPLE_QUERIES.map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        disabled={isLoading}
                        onClick={() => void sendQuery(sample)}
                        className="px-3 py-1.5 text-xs text-[#181816] bg-[#F2F0EC] hover:bg-[#E5E2DC] border border-[#E5E2DC] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Message thread */}
              {messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] bg-[#181816] px-4 py-2.5 text-sm text-[#FAF9F7]">
                        {msg.text}
                      </div>
                    </div>
                  );
                }

                if (msg.role === 'error') {
                  return (
                    <div
                      key={msg.id}
                      role="alert"
                      className="border border-[#E4C2BE] bg-[#FDF4F3] px-4 py-3 text-xs leading-relaxed text-[#8A2C22]"
                    >
                      {msg.text}
                    </div>
                  );
                }

                const resp = msg.response;
                const appliedFilters = resp
                  ? formatConstraintsSummary(resp.parsedConstraints)
                  : [];

                return (
                  <div key={msg.id} className="space-y-3">
                    <div className="space-y-2">
                      <p className="text-sm leading-relaxed text-[#181816]">{msg.text}</p>

                      {appliedFilters.length > 0 && (
                        <p className="text-[11px] font-mono text-[#6C6962]">
                          Interpreted: {appliedFilters.join(' · ')}
                        </p>
                      )}
                    </div>

                    {/* Matched products */}
                    {resp && resp.matchedProducts.length > 0 && (
                      <div className="space-y-3 pt-1">
                        {resp.matchedProducts.map((product) => {
                          const isNotified = notifiedProductIds.has(product.id);
                          const isBusy = submittingProductId === product.id;

                          return (
                            <div
                              key={product.id}
                              className="flex gap-3.5 border border-[#E5E2DC] bg-white p-3"
                            >
                              <button
                                type="button"
                                onClick={() => onOpenProduct(product)}
                                aria-label={`Inspect ${product.name}`}
                                className="h-[88px] w-[68px] shrink-0 bg-[#F2F0EC] overflow-hidden cursor-pointer"
                              >
                                {product.imageUrl && !imageErrors[product.id] ? (
                                  <img
                                    src={product.imageUrl}
                                    alt={product.name}
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setImageErrors((prev) => ({ ...prev, [product.id]: true }))
                                    }
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <TextilePlate
                                    silhouette={product.silhouette ?? 'oxford-shirt'}
                                    colorHex={product.colorHex}
                                    colorName={product.color}
                                    weight={product.weight}
                                    sku={product.sku}
                                    compact
                                  />
                                )}
                              </button>

                              <div className="flex flex-1 min-w-0 flex-col justify-between">
                                <div>
                                  <p className="text-[11px] text-[#6C6962] truncate">
                                    {product.category} · {product.color} · {product.status}
                                  </p>
                                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() => onOpenProduct(product)}
                                      className="text-left text-sm font-medium text-[#181816] hover:underline truncate cursor-pointer"
                                    >
                                      {product.name}
                                    </button>
                                    <span className="shrink-0 font-mono text-xs font-medium text-[#181816] tabular-nums">
                                      {formatPrice(product.price)}
                                    </span>
                                  </div>
                                </div>

                                <div className="mt-2.5 flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => onNotify(product)}
                                    aria-pressed={isNotified}
                                    className={`inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                                      isNotified
                                        ? 'bg-[#E8EEEB] text-[#24362E]'
                                        : 'bg-[#181816] text-[#FAF9F7] hover:bg-[#2F2F2B]'
                                    }`}
                                  >
                                    {isNotified ? (
                                      <>
                                        <Check className="h-3 w-3" aria-hidden="true" />
                                        <span>Interest saved</span>
                                      </>
                                    ) : (
                                      <>
                                        <Bell className="h-3 w-3" aria-hidden="true" />
                                        <span>{isBusy ? 'Saving...' : 'Notify me'}</span>
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onOpenProduct(product)}
                                    className="min-h-[34px] px-2 text-[11px] font-medium text-[#52504A] hover:text-[#181816] underline-offset-4 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    View item
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Zero-match / refinement guidance */}
                    {resp && resp.matchedProducts.length === 0 && (
                      <div className="border border-[#E5E2DC] bg-[#F2F0EC]/70 p-3.5 space-y-2.5">
                        <p className="text-xs text-[#52504A]">
                          {resp.parsedConstraints.refinementSuggestion ||
                            'Try loosening the color or budget filter to explore available pieces:'}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {resp.refinementSuggestions.map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              disabled={isLoading}
                              onClick={() => void sendQuery(suggestion)}
                              className="px-2.5 py-1 text-[11px] font-medium text-[#181816] bg-white border border-[#D8D4CC] hover:border-[#181816] transition-colors cursor-pointer"
                            >
                              {suggestion}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {isLoading && (
                <div className="space-y-2">
                  <p className="text-xs text-[#6C6962]">Checking the catalog against your criteria…</p>
                  <div className="h-20 w-full bg-[#F2F0EC] animate-pulse" />
                </div>
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSubmit}
              className="border-t border-[#E5E2DC] bg-[#FAF9F7] px-5 py-4"
            >
              <label htmlFor="assistant-query-input" className="sr-only">
                Ask for menswear by type, color, or budget
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  id="assistant-query-input"
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="e.g. White shirts under 1000"
                  maxLength={300}
                  disabled={isLoading}
                  className="flex-1 min-h-[44px] bg-white border border-[#D8D4CC] px-3.5 text-sm text-[#181816] placeholder:text-[#9A968E] focus:border-[#181816] focus:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={isLoading || !input.trim()}
                  aria-label="Send query"
                  className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center bg-[#181816] text-[#FAF9F7] hover:bg-[#2F2F2B] transition-colors cursor-pointer disabled:opacity-40"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </div>
              {messages.length > 0 && (
                <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#6C6962]">
                  <span>Catalog prices in INR (₹)</span>
                  <button
                    type="button"
                    onClick={() => setMessages([])}
                    className="hover:text-[#181816] underline underline-offset-2 cursor-pointer"
                  >
                    Clear conversation
                  </button>
                </div>
              )}
            </form>
          </aside>
        </div>
      )}
    </>
  );
}
