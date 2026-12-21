import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Info, X } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AssistantDrawer } from './components/AssistantDrawer.tsx';
import { Footer } from './components/Footer.tsx';
import { Header, type ActiveView } from './components/Header.tsx';
import { ProductCard } from './components/ProductCard.tsx';
import { ProductDetailModal } from './components/ProductDetailModal.tsx';
import { CATALOG, CATEGORIES, formatPrice } from './shared/catalog.ts';
import type {
  CatalogApiResponse,
  CreateProductInput,
  DashboardSummary,
  InterestRecord,
  InterestsApiResponse,
  Product,
  ProductCategory,
  RegisterInterestResult,
} from './shared/types.ts';

const HERO_IMAGE = '/src/assets/images/hero_menswear_editorial_1797857759214.jpg';
const SHOPPER_ID_STORAGE_KEY = 'nnstore_shopper_id';

async function safeReadJson<T = Record<string, unknown>>(res: Response): Promise<T | null> {
  try {
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function getOrCreateShopperId(): string {
  try {
    const existing = window.localStorage.getItem(SHOPPER_ID_STORAGE_KEY);
    if (existing && existing.trim()) return existing.trim();
    const generated = 'shopper-a';
    window.localStorage.setItem(SHOPPER_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return 'shopper-a';
  }
}

interface ToastState {
  id: number;
  kind: 'saved' | 'duplicate' | 'error' | 'info';
  message: string;
  showAdminLink?: boolean;
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('storefront');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'All'>('All');
  const [shopperId, setShopperId] = useState<string>(() => getOrCreateShopperId());
  const [products, setProducts] = useState<Product[]>(CATALOG);
  const [categories, setCategories] = useState<ProductCategory[]>(CATEGORIES);
  const [customCategories, setCustomCategories] = useState<ProductCategory[]>([]);
  const [records, setRecords] = useState<InterestRecord[]>([]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [submittingProductId, setSubmittingProductId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [heroImageError, setHeroImageError] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback(
    (kind: ToastState['kind'], message: string, showAdminLink = false) => {
      const id = Date.now();
      setToast({ id, kind, message, showAdminLink });
      window.setTimeout(() => {
        setToast((prev) => (prev && prev.id === id ? null : prev));
      }, 5500);
    },
    []
  );

  const applyCatalogSnapshot = useCallback((catalog: CatalogApiResponse) => {
    setProducts(catalog.products);
    setCategories(catalog.categories);
    setCustomCategories(catalog.customCategories ?? []);
    setSelectedCategory((prev) =>
      prev === 'All' || catalog.categories.includes(prev) ? prev : 'All'
    );
  }, []);

  const fetchInitialData = useCallback(async () => {
    try {
      setIsLoadingData(true);
      const [catalogRes, interestsRes] = await Promise.all([
        fetch('/api/catalog'),
        fetch('/api/interests'),
      ]);
      if (catalogRes.ok) {
        const catalogData = await safeReadJson<CatalogApiResponse>(catalogRes);
        if (catalogData) applyCatalogSnapshot(catalogData);
      }
      if (!interestsRes.ok) throw new Error('Unable to load demand records.');
      const data = await safeReadJson<InterestsApiResponse>(interestsRes);
      if (!data) throw new Error('Server returned an unexpected response.');
      setRecords(data.records);
      setSummary(data.summary);
    } catch {
      showToast('error', 'Could not load saved interest records from the server.');
    } finally {
      setIsLoadingData(false);
    }
  }, [applyCatalogSnapshot, showToast]);

  useEffect(() => {
    void fetchInitialData();
  }, [fetchInitialData]);

  const handleChangeShopperId = useCallback(
    (nextId: string) => {
      const cleaned = nextId.trim() || 'shopper-a';
      setShopperId(cleaned);
      try {
        window.localStorage.setItem(SHOPPER_ID_STORAGE_KEY, cleaned);
      } catch {
        // Ignore storage errors in restricted contexts
      }
      const label =
        cleaned === 'shopper-a'
          ? 'Shopper A'
          : cleaned === 'shopper-b'
            ? 'Shopper B'
            : cleaned === 'shopper-c'
              ? 'Shopper C'
              : cleaned;
      showToast('info', `Switched active shopper ID to ${label}.`);
    },
    [showToast]
  );

  const notifiedProductIds = useMemo(() => {
    const normalized = shopperId.trim().toLowerCase();
    const set = new Set<string>();
    for (const rec of records) {
      if (rec.shopperId.trim().toLowerCase() === normalized) {
        set.add(rec.productId);
      }
    }
    return set;
  }, [records, shopperId]);

  const productCountMap = useMemo(() => {
    const map = new Map<string, number>();
    if (summary) {
      for (const item of summary.byProduct) {
        map.set(item.productId, item.totalUnique);
      }
    }
    return map;
  }, [summary]);

  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'All') return products;
    return products.filter((item) => item.category === selectedCategory);
  }, [products, selectedCategory]);

  const handleNotify = useCallback(
    async (
      product: Product,
      options?: { email?: string; sizePreference?: string }
    ): Promise<{ alreadyRegistered: boolean; message: string } | null> => {
      setSubmittingProductId(product.id);
      try {
        const res = await fetch('/api/interests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productId: product.id,
            shopperId,
            ...(options?.email ? { email: options.email } : {}),
            ...(options?.sizePreference ? { sizePreference: options.sizePreference } : {}),
          }),
        });

        const data = await safeReadJson<RegisterInterestResult & { error?: string }>(res);
        if (!res.ok || !data) {
          throw new Error(data?.error || 'Could not record your interest. Make sure the API is running.');
        }

        const result = data as RegisterInterestResult;
        setRecords(result.records);
        setSummary(result.summary);
        showToast(result.alreadyRegistered ? 'duplicate' : 'saved', result.message, true);
        return {
          alreadyRegistered: result.alreadyRegistered,
          message: result.message,
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to save interest right now.';
        showToast('error', msg);
        return null;
      } finally {
        setSubmittingProductId(null);
      }
    },
    [shopperId, showToast]
  );

  const handleCreateCategory = useCallback(
    async (name: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await fetch('/api/catalog/categories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name }),
        });
        const data = await safeReadJson<{
          error?: string;
          message: string;
          catalog: CatalogApiResponse;
          summary: DashboardSummary;
        }>(res);
        if (!res.ok || !data) {
          return { ok: false, message: data?.error || 'Could not add category.' };
        }
        applyCatalogSnapshot(data.catalog);
        setSummary(data.summary);
        showToast('saved', data.message);
        return { ok: true, message: data.message };
      } catch {
        return { ok: false, message: 'Network error while adding category.' };
      }
    },
    [applyCatalogSnapshot, showToast]
  );

  const handleDeleteCategory = useCallback(
    async (name: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await fetch(`/api/catalog/categories/${encodeURIComponent(name)}`, {
          method: 'DELETE',
        });
        const data = await safeReadJson<{
          error?: string;
          message: string;
          catalog: CatalogApiResponse;
          summary: DashboardSummary;
        }>(res);
        if (!res.ok || !data) {
          return { ok: false, message: data?.error || 'Could not remove category.' };
        }
        applyCatalogSnapshot(data.catalog);
        setSummary(data.summary);
        showToast('info', data.message);
        return { ok: true, message: data.message };
      } catch {
        return { ok: false, message: 'Network error while removing category.' };
      }
    },
    [applyCatalogSnapshot, showToast]
  );

  const handleCreateProduct = useCallback(
    async (input: CreateProductInput): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await fetch('/api/catalog/products', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        const data = await safeReadJson<{
          error?: string;
          message: string;
          catalog: CatalogApiResponse;
          summary: DashboardSummary;
        }>(res);
        if (!res.ok || !data) {
          return { ok: false, message: data?.error || 'Could not add product.' };
        }
        applyCatalogSnapshot(data.catalog);
        setSummary(data.summary);
        showToast('saved', data.message);
        return { ok: true, message: data.message };
      } catch {
        return { ok: false, message: 'Network error while adding product.' };
      }
    },
    [applyCatalogSnapshot, showToast]
  );

  const handleDeleteProduct = useCallback(
    async (productId: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await fetch(`/api/catalog/products/${encodeURIComponent(productId)}`, {
          method: 'DELETE',
        });
        const data = await safeReadJson<{
          error?: string;
          message: string;
          catalog: CatalogApiResponse;
          summary: DashboardSummary;
        }>(res);
        if (!res.ok || !data) {
          return { ok: false, message: data?.error || 'Could not remove product.' };
        }
        applyCatalogSnapshot(data.catalog);
        setSummary(data.summary);
        setSelectedProduct((prev) => (prev?.id === productId ? null : prev));
        showToast('info', data.message);
        return { ok: true, message: data.message };
      } catch {
        return { ok: false, message: 'Network error while removing product.' };
      }
    },
    [applyCatalogSnapshot, showToast]
  );

  const handleSeedSample = useCallback(async () => {
    const res = await fetch('/api/interests/seed-sample', { method: 'POST' });
    const data = await safeReadJson<InterestsApiResponse & { error?: string }>(res);
    if (!res.ok || !data) {
      showToast('error', data?.error || 'Unable to load sample data.');
      return;
    }
    setRecords(data.records);
    setSummary(data.summary);
    showToast('info', 'Sample records loaded and labeled separately from live demo entries.');
  }, [showToast]);

  const handleClearSample = useCallback(async () => {
    const res = await fetch('/api/interests/sample', { method: 'DELETE' });
    const data = await safeReadJson<InterestsApiResponse & { error?: string }>(res);
    if (!res.ok || !data) {
      showToast('error', data?.error || 'Unable to clear sample data.');
      return;
    }
    setRecords(data.records);
    setSummary(data.summary);
    showToast('info', 'Sample data cleared. Live entries remain intact.');
  }, [showToast]);

  const handleResetAll = useCallback(async () => {
    const res = await fetch('/api/interests/all', { method: 'DELETE' });
    const data = await safeReadJson<InterestsApiResponse & { error?: string }>(res);
    if (!res.ok || !data) {
      showToast('error', data?.error || 'Unable to reset records.');
      return;
    }
    setRecords(data.records);
    setSummary(data.summary);
    showToast('info', 'All interest records cleared.');
  }, [showToast]);

  const handleNavigateView = useCallback((view: ActiveView, sectionId?: string) => {
    setActiveView(view);
    if (view === 'storefront' && sectionId) {
      window.setTimeout(() => {
        if (sectionId === 'top') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const priceRangeLabel = useMemo(() => {
    if (products.length === 0) return '—';
    const prices = products.map((p) => p.price);
    return `${formatPrice(Math.min(...prices))} – ${formatPrice(Math.max(...prices))}`;
  }, [products]);

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#FAF9F7] text-[#181816]">
      <Header
        activeView={activeView}
        onNavigateView={handleNavigateView}
        onOpenAssistant={() => setAssistantOpen(true)}
      />

      <main className="flex-1">
        {activeView === 'admin' ? (
          <AdminDashboard
            summary={summary}
            records={records}
            products={products}
            categories={categories}
            customCategories={customCategories}
            isLoading={isLoadingData}
            shopperId={shopperId}
            onChangeShopperId={handleChangeShopperId}
            onSeedSample={handleSeedSample}
            onClearSample={handleClearSample}
            onResetAll={handleResetAll}
            onCreateCategory={handleCreateCategory}
            onDeleteCategory={handleDeleteCategory}
            onCreateProduct={handleCreateProduct}
            onDeleteProduct={handleDeleteProduct}
            onGoToStorefront={() => handleNavigateView('storefront', 'collection')}
          />
        ) : (
          <>
            {/* Editorial Campaign Hero */}
            <section className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8">
              <div className="relative overflow-hidden bg-[#E5E2DC] min-h-[460px] sm:min-h-[540px] lg:min-h-[600px] flex items-end">
                {!heroImageError ? (
                  <img
                    src={HERO_IMAGE}
                    alt="NNStore pre-launch menswear capsule displayed on a minimalist rack against travertine stone walls"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImageError(true)}
                    className="absolute inset-0 h-full w-full object-cover object-center"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#3C3B37] via-[#2A2926] to-[#181816]" />
                )}

                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#181816]/85 via-[#181816]/35 to-transparent"
                  aria-hidden="true"
                />

                <div className="relative z-10 w-full p-6 sm:p-10 lg:p-14 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
                  <div className="max-w-xl text-[#FAF9F7]">
                    <p className="text-xs tracking-[0.14em] uppercase text-[#E5E2DC]">
                      Capsule 01 · Pre-Launch Edition
                    </p>
                    <h1 className="mt-3 font-serif text-[clamp(2.5rem,5vw,4.25rem)] font-normal leading-[1.06] tracking-[-0.01em]">
                      Tailored essentials, produced to real demand.
                    </h1>
                    <p className="mt-4 max-w-md text-sm sm:text-[15px] leading-relaxed text-[#E5E2DC]">
                      Explore our pre-launch menswear collection before we place the first mill
                      order. Register interest on the pieces you would wear.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleNavigateView('storefront', 'collection')}
                      className="inline-flex items-center justify-center gap-2 min-h-[46px] bg-[#FAF9F7] px-6 py-3 text-xs font-medium tracking-wide text-[#181816] hover:bg-[#EAE6DF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Browse collection</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssistantOpen(true)}
                      className="inline-flex items-center justify-center min-h-[46px] border border-[#FAF9F7]/70 bg-[#181816]/30 backdrop-blur-[2px] px-6 py-3 text-xs font-medium tracking-wide text-[#FAF9F7] hover:bg-[#FAF9F7]/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Ask product finder
                    </button>
                  </div>
                </div>
              </div>

              {/* Clean full-width capsule overview strip beneath hero */}
              <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-[#E5E2DC] py-6 gap-y-5 gap-x-6">
                <div>
                  <p className="text-xs text-[#6C6962]">Capsule size</p>
                  <p className="mt-1 font-mono text-sm font-medium text-[#181816] tabular-nums">
                    {products.length} pieces · {categories.length} categories
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6C6962]">Price range</p>
                  <p className="mt-1 font-mono text-sm font-medium text-[#181816] tabular-nums">
                    {priceRangeLabel}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6C6962]">Availability</p>
                  <p className="mt-1 text-sm font-medium text-[#181816]">Coming soon</p>
                </div>
                <div>
                  <p className="text-xs text-[#6C6962]">Recorded interest</p>
                  <button
                    type="button"
                    onClick={() => handleNavigateView('admin')}
                    className="mt-1 font-mono text-sm font-medium text-[#181816] underline decoration-[#D8D4CC] underline-offset-4 hover:decoration-[#181816] tabular-nums cursor-pointer"
                  >
                    {summary ? `${summary.totalUniqueInterests} signals · View admin` : 'View admin'}
                  </button>
                </div>
              </div>
            </section>

            {/* Featured Collection Grid */}
            <section
              id="collection"
              className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 pt-14 sm:pt-18 scroll-mt-20"
            >
              <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 pb-6 border-b border-[#E5E2DC]">
                <div>
                  <h2 className="font-serif text-3xl sm:text-[40px] leading-[1.1] text-[#181816]">
                    The Inaugural Collection
                  </h2>
                  <p className="mt-2 text-sm text-[#52504A]">
                    Browse across {categories.length} categories. All prices listed in INR (₹).
                  </p>
                </div>

                {/* Compact active shopper ID toggle for demo walkthrough */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[#6C6962]">Demo shopper:</span>
                  <div
                    className="inline-flex items-center p-1 bg-[#F2F0EC]"
                    role="group"
                    aria-label="Active demo shopper ID"
                  >
                    {(['shopper-a', 'shopper-b', 'shopper-c'] as const).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleChangeShopperId(preset)}
                        className={`px-3 py-1 text-xs font-mono transition-colors whitespace-nowrap cursor-pointer ${
                          shopperId === preset
                            ? 'bg-white text-[#181816] shadow-[0_1px_2px_rgba(24,24,22,0.06)]'
                            : 'text-[#52504A] hover:text-[#181816]'
                        }`}
                      >
                        {preset === 'shopper-a'
                          ? 'Shopper A'
                          : preset === 'shopper-b'
                            ? 'Shopper B'
                            : 'Shopper C'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Interactive Category Filter Bar */}
              <div
                id="categories"
                className="flex flex-wrap items-center justify-between gap-4 py-6 scroll-mt-20"
              >
                <div
                  className="flex flex-wrap items-center gap-2"
                  role="tablist"
                  aria-label="Filter collection by category"
                >
                  {(['All', ...categories] as const).map((category) => {
                    const count =
                      category === 'All'
                        ? products.length
                        : products.filter((p) => p.category === category).length;
                    const active = selectedCategory === category;

                    return (
                      <button
                        key={category}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedCategory(category)}
                        className={`min-h-[38px] px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                          active
                            ? 'bg-[#181816] text-[#FAF9F7] border-[#181816]'
                            : 'bg-transparent text-[#52504A] border-[#D8D4CC] hover:border-[#181816] hover:text-[#181816]'
                        }`}
                      >
                        {category} <span className="opacity-65 tabular-nums">({count})</span>
                      </button>
                    );
                  })}
                </div>

                <p className="text-xs text-[#6C6962] tabular-nums">
                  Showing {filteredProducts.length} of {products.length} pieces
                </p>
              </div>

              {/* 3-Column Uniform Product Grid */}
              {filteredProducts.length === 0 ? (
                <div className="border border-[#E5E2DC] bg-white px-6 py-14 text-center">
                  <p className="font-serif text-2xl text-[#181816]">
                    No products in {selectedCategory} yet
                  </p>
                  <p className="mt-2 text-sm text-[#52504A]">
                    Add your first item under this category from the Admin workspace.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleNavigateView('admin')}
                    className="mt-5 min-h-[42px] px-5 text-xs font-medium bg-[#181816] text-[#FAF9F7] hover:bg-[#2F2F2B] cursor-pointer"
                  >
                    Open Demand Admin
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-12">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      isNotified={notifiedProductIds.has(product.id)}
                      interestCount={productCountMap.get(product.id) ?? 0}
                      isSubmitting={submittingProductId === product.id}
                      onNotify={(item) => void handleNotify(item)}
                      onOpenDetail={(item) => setSelectedProduct(item)}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Editorial Process / Story Section */}
            <section
              id="process"
              className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 scroll-mt-20"
            >
              <div className="border-t border-[#E5E2DC] pt-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
                <div className="lg:col-span-4 space-y-3">
                  <h2 className="font-serif text-3xl sm:text-[36px] leading-[1.12] text-[#181816]">
                    How pre-launch ordering works
                  </h2>
                  <p className="text-sm leading-relaxed text-[#52504A]">
                    Instead of guessing stock and producing excess garments, NNStore measures real
                    shopper demand before cutting a single bolt of cloth.
                  </p>
                </div>

                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-8">
                  <div className="space-y-2 border-t border-[#E5E2DC] pt-4">
                    <p className="font-mono text-xs text-[#6C6962]">01</p>
                    <h3 className="text-base font-medium text-[#181816]">Explore or ask</h3>
                    <p className="text-sm leading-relaxed text-[#52504A]">
                      Browse by category or ask our AI product finder for a garment type, color, or
                      budget in plain language.
                    </p>
                  </div>

                  <div className="space-y-2 border-t border-[#E5E2DC] pt-4">
                    <p className="font-mono text-xs text-[#6C6962]">02</p>
                    <h3 className="text-base font-medium text-[#181816]">Register interest</h3>
                    <p className="text-sm leading-relaxed text-[#52504A]">
                      Select Notify me on any item. Each shopper counts once per product so demand
                      totals remain accurate.
                    </p>
                  </div>

                  <div className="space-y-2 border-t border-[#E5E2DC] pt-4">
                    <p className="font-mono text-xs text-[#6C6962]">03</p>
                    <h3 className="text-base font-medium text-[#181816]">Review demand data</h3>
                    <p className="text-sm leading-relaxed text-[#52504A]">
                      Open the Demand Admin dashboard to inspect ranked product counts, category
                      totals, and manage catalog items.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      <Footer
        onNavigateView={handleNavigateView}
        onOpenAssistant={() => setAssistantOpen(true)}
      />

      <ProductDetailModal
        product={selectedProduct}
        shopperId={shopperId}
        isNotified={selectedProduct ? notifiedProductIds.has(selectedProduct.id) : false}
        interestCount={selectedProduct ? (productCountMap.get(selectedProduct.id) ?? 0) : 0}
        isSubmitting={selectedProduct ? submittingProductId === selectedProduct.id : false}
        onClose={() => setSelectedProduct(null)}
        onNotify={handleNotify}
      />

      <AssistantDrawer
        isOpen={assistantOpen}
        onOpen={() => setAssistantOpen(true)}
        onClose={() => setAssistantOpen(false)}
        notifiedProductIds={notifiedProductIds}
        submittingProductId={submittingProductId}
        onNotify={(item) => void handleNotify(item)}
        onOpenProduct={(item) => setSelectedProduct(item)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-5 right-5 sm:right-auto z-50 max-w-md border border-[#E5E2DC] bg-[#181816] text-[#FAF9F7] px-4 py-3 shadow-[0_16px_40px_rgba(24,24,22,0.28)] flex items-start gap-3"
        >
          <div className="mt-0.5 shrink-0">
            {toast.kind === 'saved' ? (
              <Check className="h-4 w-4 text-[#A9C9B8]" aria-hidden="true" />
            ) : (
              <Info className="h-4 w-4 text-[#E2C89A]" aria-hidden="true" />
            )}
          </div>
          <div className="flex-1 min-w-0 text-xs leading-relaxed">
            <p>{toast.message}</p>
            {toast.showAdminLink && activeView !== 'admin' && (
              <button
                type="button"
                onClick={() => {
                  setToast(null);
                  handleNavigateView('admin');
                }}
                className="mt-1.5 font-medium underline underline-offset-4 text-[#EAE6DF] hover:text-white cursor-pointer"
              >
                View in Demand Admin
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-[#BDB9B0] hover:text-white shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
