import { useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, Database, Download, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { formatPrice } from '../shared/catalog.ts';
import type {
  CreateProductInput,
  DashboardSummary,
  InterestRecord,
  Product,
} from '../shared/types.ts';
import { TextilePlate } from './TextilePlate.tsx';

interface AdminDashboardProps {
  summary: DashboardSummary | null;
  records: InterestRecord[];
  products: Product[];
  categories: string[];
  customCategories: string[];
  isLoading: boolean;
  shopperId: string;
  onChangeShopperId: (nextId: string) => void;
  onSeedSample: () => Promise<void>;
  onClearSample: () => Promise<void>;
  onResetAll: () => Promise<void>;
  onCreateCategory: (name: string) => Promise<{ ok: boolean; message: string }>;
  onDeleteCategory: (name: string) => Promise<{ ok: boolean; message: string }>;
  onCreateProduct: (input: CreateProductInput) => Promise<{ ok: boolean; message: string }>;
  onDeleteProduct: (productId: string) => Promise<{ ok: boolean; message: string }>;
  onGoToStorefront: () => void;
}

const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const NEW_CATEGORY_SENTINEL = '__new_category__';

function formatTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AdminDashboard({
  summary,
  records,
  products,
  categories,
  customCategories,
  isLoading,
  shopperId,
  onChangeShopperId,
  onSeedSample,
  onClearSample,
  onResetAll,
  onCreateCategory,
  onDeleteCategory,
  onCreateProduct,
  onDeleteProduct,
  onGoToStorefront,
}: AdminDashboardProps) {
  const [adminTab, setAdminTab] = useState<'overview' | 'catalog'>('overview');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'live' | 'sample'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [thumbErrors, setThumbErrors] = useState<Record<string, boolean>>({});

  // Catalog management state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryFeedback, setCategoryFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [prodName, setProdName] = useState('');
  const [prodCategoryChoice, setProdCategoryChoice] = useState(categories[0] ?? 'Shirts');
  const [prodCustomCategory, setProdCustomCategory] = useState('');
  const [prodColor, setProdColor] = useState('');
  const [prodColorHex, setProdColorHex] = useState('#2E3A46');
  const [prodPrice, setProdPrice] = useState('');
  const [prodFabric, setProdFabric] = useState('');
  const [prodWeight, setProdWeight] = useState('');
  const [prodFit, setProdFit] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodSizes, setProdSizes] = useState<string[]>(['S', 'M', 'L', 'XL']);
  const [productFeedback, setProductFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<string | null>(null);

  const productMap = useMemo(
    () => new Map<string, Product>(products.map((p) => [p.id, p])),
    [products]
  );

  const customProducts = useMemo(() => products.filter((p) => p.isCustom), [products]);
  const customCategorySet = useMemo(
    () => new Set(customCategories.map((c) => c.toLowerCase())),
    [customCategories]
  );

  const maxCategoryCount = summary
    ? Math.max(1, ...summary.byCategory.map((c) => c.totalUnique))
    : 1;

  const filteredRecords = records.filter((rec) => {
    if (sourceFilter !== 'all' && rec.source !== sourceFilter) return false;
    if (searchQuery.trim() !== '') {
      const q = searchQuery.trim().toLowerCase();
      const prod = productMap.get(rec.productId);
      const hay = `${rec.shopperId} ${prod?.name ?? ''} ${prod?.category ?? ''} ${rec.email ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const handleAction = async (key: string, fn: () => Promise<void>) => {
    setActionBusy(key);
    try {
      await fn();
      setConfirmResetAll(false);
    } finally {
      setActionBusy(null);
    }
  };

  const handleExportCsv = () => {
    if (!summary) return;
    const formatCell = (value: string | number): string => {
      if (typeof value === 'number') return String(value);
      const neutralized = /^\s*[=+\-@\t\r]/.test(value) ? `'${value}` : value;
      if (/[",\r\n]/.test(neutralized)) {
        return `"${neutralized.replace(/"/g, '""')}"`;
      }
      return neutralized;
    };

    const header = [
      'Rank',
      'SKU',
      'Product Name',
      'Category',
      'Color',
      'Price (INR)',
      'Total Unique Interests',
      'Live Interests',
      'Sample Interests',
      'Share (%)',
    ];
    const rows = summary.byProduct.map((p, index) => [
      index + 1,
      p.sku,
      p.name,
      p.category,
      p.color,
      p.price,
      p.totalUnique,
      p.liveUnique,
      p.sampleUnique,
      p.sharePercent,
    ]);
    const csv =
      '\uFEFF' + [header, ...rows].map((line) => line.map(formatCell).join(',')).join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'nnstore-demand-report.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (trimmed.length < 2) {
      setCategoryFeedback({ ok: false, text: 'Enter at least 2 characters for the category name.' });
      return;
    }
    setActionBusy('add-cat');
    setCategoryFeedback(null);
    try {
      const result = await onCreateCategory(trimmed);
      setCategoryFeedback({ ok: result.ok, text: result.message });
      if (result.ok) {
        setNewCategoryName('');
        setProdCategoryChoice(trimmed);
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleToggleSize = (size: string) => {
    setProdSizes((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]
    );
  };

  const handleAddProduct = async (e: FormEvent) => {
    e.preventDefault();
    setProductFeedback(null);

    const resolvedCategory =
      prodCategoryChoice === NEW_CATEGORY_SENTINEL
        ? prodCustomCategory.trim()
        : prodCategoryChoice.trim();
    const parsedPrice = Number(prodPrice);

    if (prodName.trim().length < 2) {
      setProductFeedback({ ok: false, text: 'Enter a product name (at least 2 characters).' });
      return;
    }
    if (resolvedCategory.length < 2) {
      setProductFeedback({ ok: false, text: 'Select or enter a category name.' });
      return;
    }
    if (prodColor.trim().length < 2) {
      setProductFeedback({ ok: false, text: 'Enter a color name (e.g., Navy, Sand, Forest).' });
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setProductFeedback({ ok: false, text: 'Enter a valid price above 0 in INR.' });
      return;
    }

    setActionBusy('add-prod');
    try {
      const result = await onCreateProduct({
        name: prodName.trim(),
        category: resolvedCategory,
        color: prodColor.trim(),
        colorHex: prodColorHex,
        price: parsedPrice,
        fabric: prodFabric.trim() || undefined,
        weight: prodWeight.trim() || undefined,
        fit: prodFit.trim() || undefined,
        imageUrl: prodImageUrl.trim() || undefined,
        description: prodDescription.trim() || undefined,
        sizes: prodSizes.length > 0 ? prodSizes : ['S', 'M', 'L', 'XL'],
      });

      setProductFeedback({ ok: result.ok, text: result.message });
      if (result.ok) {
        setProdName('');
        setProdCustomCategory('');
        setProdCategoryChoice(resolvedCategory);
        setProdColor('');
        setProdPrice('');
        setProdFabric('');
        setProdWeight('');
        setProdFit('');
        setProdImageUrl('');
        setProdDescription('');
        setProdSizes(['S', 'M', 'L', 'XL']);
      }
    } finally {
      setActionBusy(null);
    }
  };

  const isEmpty = !isLoading && (!summary || summary.totalUniqueInterests === 0);

  return (
    <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      {/* Header row */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 pb-8 border-b border-[#E5E2DC]">
        <div>
          <button
            type="button"
            onClick={onGoToStorefront}
            className="inline-flex items-center gap-1.5 text-xs text-[#6C6962] hover:text-[#181816] mb-3 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to storefront</span>
          </button>
          <h1 className="font-serif text-4xl sm:text-[44px] leading-[1.1] text-[#181816]">
            Admin workspace
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#52504A]">
            Inspect deduplicated pre-launch demand signals or add new products and categories that
            publish immediately to the storefront and AI product finder.
          </p>
        </div>

        {/* Admin quick controls */}
        {adminTab === 'overview' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={actionBusy !== null}
              onClick={() => void handleAction('seed', onSeedSample)}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-medium bg-[#181816] text-[#FAF9F7] hover:bg-[#2F2F2B] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{actionBusy === 'seed' ? 'Loading…' : 'Load sample data'}</span>
            </button>

            {summary && summary.sampleInterestCount > 0 && (
              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={() => void handleAction('clear-sample', onClearSample)}
                className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 text-xs font-medium bg-white text-[#52504A] border border-[#D8D4CC] hover:border-[#181816] hover:text-[#181816] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear sample</span>
              </button>
            )}

            {summary && summary.totalUniqueInterests > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 text-xs font-medium bg-white text-[#52504A] border border-[#D8D4CC] hover:border-[#181816] hover:text-[#181816] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            )}

            {summary && summary.totalUniqueInterests > 0 && !confirmResetAll && (
              <button
                type="button"
                onClick={() => setConfirmResetAll(true)}
                className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 text-xs font-medium text-[#6C6962] hover:text-[#8A2C22] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset all</span>
              </button>
            )}

            {confirmResetAll && (
              <div className="inline-flex items-center gap-2 border border-[#E4C2BE] bg-[#FDF4F3] px-3 py-1.5 text-xs">
                <span className="text-[#8A2C22]">Clear all records?</span>
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={() => void handleAction('reset', onResetAll)}
                  className="font-medium text-[#8A2C22] underline underline-offset-2 cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetAll(false)}
                  className="text-[#52504A] hover:text-[#181816] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Primary admin workspace tabs + shopper switcher */}
      <div className="mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#E5E2DC] pb-5">
        <div
          className="inline-flex items-center p-1 bg-[#F2F0EC] self-start"
          role="tablist"
          aria-label="Admin sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'overview'}
            onClick={() => setAdminTab('overview')}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              adminTab === 'overview'
                ? 'bg-white text-[#181816] shadow-[0_1px_2px_rgba(24,24,22,0.06)]'
                : 'text-[#52504A] hover:text-[#181816]'
            }`}
          >
            Demand overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'catalog'}
            onClick={() => setAdminTab('catalog')}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              adminTab === 'catalog'
                ? 'bg-white text-[#181816] shadow-[0_1px_2px_rgba(24,24,22,0.06)]'
                : 'text-[#52504A] hover:text-[#181816]'
            }`}
          >
            Manage catalog ({products.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#6C6962]">Active demo shopper:</span>
          <div className="flex items-center gap-1.5">
            {(['shopper-a', 'shopper-b', 'shopper-c'] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onChangeShopperId(preset)}
                className={`min-h-[34px] px-3 font-mono text-[11px] border transition-colors cursor-pointer ${
                  shopperId === preset
                    ? 'bg-[#181816] text-[#FAF9F7] border-[#181816]'
                    : 'bg-white text-[#52504A] border-[#D8D4CC] hover:border-[#181816]'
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

      {/* TAB 2: MANAGE CATALOG (ADD CATEGORY & ADD PRODUCT) */}
      {adminTab === 'catalog' && (
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left column: Add new product form */}
          <section className="lg:col-span-7 border border-[#E5E2DC] bg-white p-6 sm:p-8">
            <div className="pb-4 border-b border-[#E5E2DC]">
              <h2 className="font-serif text-2xl text-[#181816]">Add a new product</h2>
              <p className="mt-1 text-xs text-[#6C6962]">
                Choose an existing category or create a new one inline. Changes sync immediately to
                the storefront and AI product finder.
              </p>
            </div>

            <form onSubmit={handleAddProduct} className="mt-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="admin-prod-name" className="block text-xs font-medium text-[#181816] mb-1.5">
                    Product name *
                  </label>
                  <input
                    id="admin-prod-name"
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="e.g. Linen Summer Blazer"
                    className="w-full min-h-[42px] px-3 text-sm bg-white border border-[#D8D4CC] text-[#181816] placeholder:text-[#9A968E] focus:border-[#181816] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="admin-prod-category" className="block text-xs font-medium text-[#181816] mb-1.5">
                    Category *
                  </label>
                  <select
                    id="admin-prod-category"
                    value={prodCategoryChoice}
                    onChange={(e) => setProdCategoryChoice(e.target.value)}
                    className="w-full min-h-[42px] px-3 text-sm bg-white border border-[#D8D4CC] text-[#181816] focus:border-[#181816] focus:outline-none"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value={NEW_CATEGORY_SENTINEL}>+ Create new category…</option>
                  </select>
                </div>
              </div>

              {prodCategoryChoice === NEW_CATEGORY_SENTINEL && (
                <div>
                  <label
                    htmlFor="admin-prod-new-category"
                    className="block text-xs font-medium text-[#181816] mb-1.5"
                  >
                    New category name *
                  </label>
                  <input
                    id="admin-prod-new-category"
                    type="text"
                    required
                    value={prodCustomCategory}
                    onChange={(e) => setProdCustomCategory(e.target.value)}
                    placeholder="e.g. Blazers, Knitwear, Trousers"
                    className="w-full min-h-[42px] px-3 text-sm bg-white border border-[#D8D4CC] text-[#181816] placeholder:text-[#9A968E] focus:border-[#181816] focus:outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="admin-prod-color" className="block text-xs font-medium text-[#181816] mb-1.5">
                    Color *
                  </label>
                  <input
                    id="admin-prod-color"
                    type="text"
                    required
                    value={prodColor}
                    onChange={(e) => setProdColor(e.target.value)}
                    placeholder="e.g. Navy"
                    className="w-full min-h-[42px] px-3 text-sm bg-white border border-[#D8D4CC] text-[#181816] placeholder:text-[#9A968E] focus:border-[#181816] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="admin-prod-hex" className="block text-xs font-medium text-[#181816] mb-1.5">
                    Swatch color
                  </label>
                  <div className="flex items-center gap-2 min-h-[42px] px-2.5 border border-[#D8D4CC] bg-white">
                    <input
                      id="admin-prod-hex"
                      type="color"
                      value={prodColorHex}
                      onChange={(e) => setProdColorHex(e.target.value)}
                      className="h-7 w-7 border-0 bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-xs text-[#52504A] uppercase">{prodColorHex}</span>
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-prod-price" className="block text-xs font-medium text-[#181816] mb-1.5">
                    Price (INR ₹) *
                  </label>
                  <input
                    id="admin-prod-price"
                    type="number"
                    required
                    min="1"
                    max="1000000"
                    step="1"
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    placeholder="e.g. 5400"
                    className="w-full min-h-[42px] px-3 text-sm font-mono bg-white border border-[#D8D4CC] text-[#181816] placeholder:text-[#9A968E] focus:border-[#181816] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="admin-prod-fabric" className="block text-xs font-medium text-[#181816] mb-1.5">
                    Fabric (optional)
                  </label>
                  <input
                    id="admin-prod-fabric"
                    type="text"
                    value={prodFabric}
                    onChange={(e) => setProdFabric(e.target.value)}
                    placeholder="100% Irish Linen"
                    className="w-full min-h-[42px] px-3 text-sm bg-white border border-[#D8D4CC] text-[#181816] placeholder:text-[#9A968E] focus:border-[#181816] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="admin-prod-weight" className="block text-xs font-medium text-[#181816] mb-1.5">
                    Weight (optional)
                  </label>
                  <input
                    id="admin-prod-weight"
                    type="text"
                    value={prodWeight}
                    onChange={(e) => setProdWeight(e.target.value)}
                    placeholder="220 GSM"
                    className="w-full min-h-[42px] px-3 text-sm bg-white border border-[#D8D4CC] text-[#181816] placeholder:text-[#9A968E] focus:border-[#181816] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="admin-prod-fit" className="block text-xs font-medium text-[#181816] mb-1.5">
                    Fit (optional)
                  </label>
                  <input
                    id="admin-prod-fit"
                    type="text"
                    value={prodFit}
                    onChange={(e) => setProdFit(e.target.value)}
                    placeholder="Tailored Regular"
                    className="w-full min-h-[42px] px-3 text-sm bg-white border border-[#D8D4CC] text-[#181816] placeholder:text-[#9A968E] focus:border-[#181816] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-prod-img" className="block text-xs font-medium text-[#181816] mb-1.5">
                  Image URL (optional — leave blank for studio swatch plate)
                </label>
                <input
                  id="admin-prod-img"
                  type="url"
                  value={prodImageUrl}
                  onChange={(e) => setProdImageUrl(e.target.value)}
                  placeholder="https://example.com/product.jpg"
                  className="w-full min-h-[42px] px-3 text-sm bg-white border border-[#D8D4CC] text-[#181816] placeholder:text-[#9A968E] focus:border-[#181816] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="admin-prod-desc" className="block text-xs font-medium text-[#181816] mb-1.5">
                  Description (optional)
                </label>
                <textarea
                  id="admin-prod-desc"
                  rows={2}
                  value={prodDescription}
                  onChange={(e) => setProdDescription(e.target.value)}
                  placeholder="Short garment note shown in the product detail modal…"
                  className="w-full px-3 py-2.5 text-sm bg-white border border-[#D8D4CC] text-[#181816] placeholder:text-[#9A968E] focus:border-[#181816] focus:outline-none resize-y"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-[#181816] mb-2">Available sizes</span>
                <div className="flex flex-wrap gap-2">
                  {ALL_SIZES.map((size) => {
                    const active = prodSizes.includes(size);
                    return (
                      <button
                        key={size}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleToggleSize(size)}
                        className={`min-w-[44px] min-h-[38px] px-3 text-xs font-mono border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#181816] text-[#FAF9F7] border-[#181816]'
                            : 'bg-white text-[#52504A] border-[#D8D4CC] hover:border-[#181816]'
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>

              {productFeedback && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`p-3 text-xs leading-relaxed border ${
                    productFeedback.ok
                      ? 'bg-[#E8EEEB] border-[#C7D4CD] text-[#24362E]'
                      : 'bg-[#FDF4F3] border-[#E4C2BE] text-[#8A2C22]'
                  }`}
                >
                  {productFeedback.text}
                </div>
              )}

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={actionBusy !== null}
                  className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 text-xs font-medium bg-[#181816] text-[#FAF9F7] hover:bg-[#2F2F2B] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{actionBusy === 'add-prod' ? 'Publishing…' : 'Add product to catalog'}</span>
                </button>
                <button
                  type="button"
                  onClick={onGoToStorefront}
                  className="min-h-[44px] px-3 text-xs font-medium text-[#52504A] hover:text-[#181816] underline-offset-4 hover:underline cursor-pointer"
                >
                  Preview storefront
                </button>
              </div>
            </form>
          </section>

          {/* Right column: Categories & custom products list */}
          <div className="lg:col-span-5 space-y-8">
            {/* Categories manager */}
            <section className="border border-[#E5E2DC] bg-white p-6">
              <div className="pb-4 border-b border-[#E5E2DC]">
                <h2 className="font-serif text-2xl text-[#181816]">Categories</h2>
                <p className="mt-1 text-xs text-[#6C6962]">
                  Add standalone categories before adding products. Every category is indexed by the
                  AI product finder.
                </p>
              </div>

              <form onSubmit={handleAddCategory} className="mt-5 flex items-center gap-2">
                <label htmlFor="admin-new-cat-input" className="sr-only">
                  New category name
                </label>
                <input
                  id="admin-new-cat-input"
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="e.g. Knitwear"
                  maxLength={40}
                  className="flex-1 min-h-[42px] px-3 text-sm bg-white border border-[#D8D4CC] text-[#181816] placeholder:text-[#9A968E] focus:border-[#181816] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={actionBusy !== null}
                  className="min-h-[42px] px-4 text-xs font-medium bg-[#181816] text-[#FAF9F7] hover:bg-[#2F2F2B] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  Add
                </button>
              </form>

              {categoryFeedback && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`mt-3 p-2.5 text-xs border ${
                    categoryFeedback.ok
                      ? 'bg-[#E8EEEB] border-[#C7D4CD] text-[#24362E]'
                      : 'bg-[#FDF4F3] border-[#E4C2BE] text-[#8A2C22]'
                  }`}
                >
                  {categoryFeedback.text}
                </div>
              )}

              <ul className="mt-5 divide-y divide-[#E5E2DC] text-xs">
                {categories.map((cat) => {
                  const isCustom = customCategorySet.has(cat.toLowerCase());
                  const count = products.filter(
                    (p) => p.category.toLowerCase() === cat.toLowerCase()
                  ).length;

                  return (
                    <li key={cat} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <span className="font-medium text-[#181816]">{cat}</span>
                        <span className="ml-2 text-[#6C6962] tabular-nums">
                          {count} {count === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className={isCustom ? 'text-[#24362E]' : 'text-[#6C6962]'}>
                          {isCustom ? 'Custom' : 'Core'}
                        </span>
                        {isCustom && count === 0 && (
                          <button
                            type="button"
                            disabled={actionBusy !== null}
                            onClick={async () => {
                              setActionBusy(`del-cat-${cat}`);
                              const res = await onDeleteCategory(cat);
                              setCategoryFeedback({ ok: res.ok, text: res.message });
                              if (res.ok && prodCategoryChoice === cat) {
                                setProdCategoryChoice(categories[0] ?? 'Shirts');
                              }
                              setActionBusy(null);
                            }}
                            className="text-[#8A2C22] hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* Custom products list */}
            <section className="border border-[#E5E2DC] bg-white p-6">
              <div className="pb-4 border-b border-[#E5E2DC]">
                <h2 className="font-serif text-2xl text-[#181816]">Added products</h2>
                <p className="mt-1 text-xs text-[#6C6962]">
                  {customProducts.length === 0
                    ? 'No custom products added yet. Core ten capsule items remain locked.'
                    : `${customProducts.length} custom ${customProducts.length === 1 ? 'product' : 'products'} currently live alongside the core ten items.`}
                </p>
              </div>

              {customProducts.length > 0 && (
                <ul className="mt-4 divide-y divide-[#E5E2DC] text-xs">
                  {customProducts.map((prod) => (
                    <li key={prod.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-[#181816] truncate">{prod.name}</p>
                        <p className="text-[#6C6962] font-mono">
                          {prod.category} · {prod.color} · {formatPrice(prod.price)}
                        </p>
                      </div>

                      {confirmDeleteProdId === prod.id ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={actionBusy !== null}
                            onClick={async () => {
                              setActionBusy(`del-prod-${prod.id}`);
                              const res = await onDeleteProduct(prod.id);
                              setProductFeedback({ ok: res.ok, text: res.message });
                              setConfirmDeleteProdId(null);
                              setActionBusy(null);
                            }}
                            className="font-medium text-[#8A2C22] underline cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProdId(null)}
                            className="text-[#52504A] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProdId(prod.id)}
                          className="text-[#6C6962] hover:text-[#8A2C22] shrink-0 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 1: DEMAND OVERVIEW */}
      {adminTab === 'overview' && (
        <>
          {/* Loading skeleton */}
          {isLoading && (
            <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 bg-[#F2F0EC] animate-pulse border border-[#E5E2DC]" />
              ))}
            </div>
          )}

          {/* Clear Empty State (Required when zero interest recorded) */}
          {isEmpty && (
            <section className="mt-12 border border-[#E5E2DC] bg-white px-6 py-16 text-center">
              <h2 className="font-serif text-3xl text-[#181816]">No interest recorded yet</h2>
              <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[#52504A]">
                Once shoppers click <span className="font-medium text-[#181816]">Notify me</span> on
                the storefront or inside the AI product finder, unique product counts and category
                totals will appear here automatically. You can also load clearly labeled sample
                records to preview a populated dashboard.
              </p>
              <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onGoToStorefront}
                  className="min-h-[44px] w-full sm:w-auto px-6 py-2.5 text-xs font-medium bg-[#181816] text-[#FAF9F7] hover:bg-[#2F2F2B] transition-colors cursor-pointer"
                >
                  Explore storefront
                </button>
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={() => void handleAction('seed', onSeedSample)}
                  className="min-h-[44px] w-full sm:w-auto px-6 py-2.5 text-xs font-medium bg-[#FAF9F7] text-[#181816] border border-[#D8D4CC] hover:border-[#181816] transition-colors cursor-pointer"
                >
                  Load labeled sample data
                </button>
              </div>
            </section>
          )}

          {/* Populated Dashboard */}
          {!isLoading && summary && summary.totalUniqueInterests > 0 && (
            <div className="mt-10 space-y-12">
              {/* 4-column KPI strip */}
              <section
                aria-label="Demand summary metrics"
                className="grid grid-cols-2 lg:grid-cols-4 border border-[#E5E2DC] bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#E5E2DC]"
              >
                <div className="p-5 sm:p-6">
                  <p className="text-xs text-[#6C6962]">Total unique interests</p>
                  <p className="mt-2 font-mono text-3xl font-medium text-[#181816] tabular-nums">
                    {summary.totalUniqueInterests}
                  </p>
                  <p className="mt-1.5 text-[11px] text-[#6C6962] tabular-nums">
                    {summary.liveInterestCount} live · {summary.sampleInterestCount} sample data
                  </p>
                </div>

                <div className="p-5 sm:p-6 border-l border-[#E5E2DC] lg:border-l-0">
                  <p className="text-xs text-[#6C6962]">Unique shoppers</p>
                  <p className="mt-2 font-mono text-3xl font-medium text-[#181816] tabular-nums">
                    {summary.totalUniqueShoppers}
                  </p>
                  <p className="mt-1.5 text-[11px] text-[#6C6962] tabular-nums">
                    Across {summary.productsWithInterest} of {summary.totalCatalogProducts} products
                  </p>
                </div>

                <div className="p-5 sm:p-6">
                  <p className="text-xs text-[#6C6962]">Leading category</p>
                  <p className="mt-2 font-serif text-2xl sm:text-[26px] leading-tight text-[#181816]">
                    {summary.leadingCategory ? summary.leadingCategory.category : '—'}
                  </p>
                  <p className="mt-1.5 text-[11px] text-[#6C6962] font-mono tabular-nums">
                    {summary.leadingCategory
                      ? `${summary.leadingCategory.totalUnique} interests (${summary.leadingCategory.sharePercent}%)`
                      : 'No signals yet'}
                  </p>
                </div>

                <div className="p-5 sm:p-6 border-l border-[#E5E2DC] lg:border-l-0">
                  <p className="text-xs text-[#6C6962]">Top product</p>
                  <p className="mt-2 text-base font-medium leading-snug text-[#181816] line-clamp-2">
                    {summary.leadingProduct ? summary.leadingProduct.name : '—'}
                  </p>
                  <p className="mt-1.5 text-[11px] text-[#6C6962] font-mono tabular-nums">
                    {summary.leadingProduct
                      ? `${summary.leadingProduct.totalUnique} unique · ${formatPrice(summary.leadingProduct.price)}`
                      : 'No signals yet'}
                  </p>
                </div>
              </section>

              {/* Interest by category */}
              <section className="border border-[#E5E2DC] bg-white p-6">
                <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 pb-5 border-b border-[#E5E2DC]">
                  <h2 className="font-serif text-2xl text-[#181816]">Interest by category</h2>
                  <div className="flex items-center gap-4 text-[11px] text-[#52504A]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 bg-[#24362E]" aria-hidden="true" />
                      Live demo
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 bg-[#C5A77B]" aria-hidden="true" />
                      Sample data
                    </span>
                  </div>
                </div>

                <div className="mt-6 space-y-5">
                  {summary.byCategory.map((cat) => {
                    const livePct = (cat.liveUnique / maxCategoryCount) * 100;
                    const samplePct = (cat.sampleUnique / maxCategoryCount) * 100;

                    return (
                      <div key={cat.category} className="space-y-2">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <div className="flex items-baseline gap-2">
                            <span className="font-medium text-[#181816]">{cat.category}</span>
                            <span className="text-xs text-[#6C6962]">
                              {cat.productCount} {cat.productCount === 1 ? 'product' : 'products'}
                            </span>
                          </div>
                          <div className="font-mono text-xs text-[#181816] tabular-nums">
                            {cat.totalUnique}{' '}
                            <span className="text-[#6C6962]">
                              ({cat.liveUnique} live / {cat.sampleUnique} sample)
                            </span>
                          </div>
                        </div>
                        <div className="h-3 w-full bg-[#F2F0EC] flex overflow-hidden">
                          {livePct > 0 && (
                            <div
                              className="h-full bg-[#24362E] transition-all duration-300"
                              style={{ width: `${livePct}%` }}
                              title={`Live demo: ${cat.liveUnique}`}
                            />
                          )}
                          {samplePct > 0 && (
                            <div
                              className="h-full bg-[#C5A77B] transition-all duration-300"
                              style={{ width: `${samplePct}%` }}
                              title={`Sample data: ${cat.sampleUnique}`}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Ranked Products Table */}
              <section className="border border-[#E5E2DC] bg-white">
                <div className="px-6 py-5 border-b border-[#E5E2DC] flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
                  <h2 className="font-serif text-2xl text-[#181816]">Ranked products</h2>
                  <p className="text-xs text-[#6C6962]">
                    Sorted by unique shopper interest (descending)
                  </p>
                </div>

                <div className="overflow-x-auto clean-scroll">
                  <table className="w-full text-left border-collapse min-w-[720px]">
                    <thead>
                      <tr className="border-b border-[#E5E2DC] bg-[#FAF9F7] text-[11px] font-medium text-[#6C6962]">
                        <th className="py-3 pl-6 pr-3 w-14">Rank</th>
                        <th className="py-3 px-3">Product</th>
                        <th className="py-3 px-3">Category</th>
                        <th className="py-3 px-3 text-right">Price</th>
                        <th className="py-3 px-3 text-right">Live</th>
                        <th className="py-3 px-3 text-right">Sample</th>
                        <th className="py-3 px-3 text-right">Total unique</th>
                        <th className="py-3 pl-3 pr-6 text-right">Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E2DC] text-sm">
                      {summary.byProduct.map((row, idx) => (
                        <tr
                          key={row.productId}
                          className="hover:bg-[#FAF9F7] transition-colors h-[58px]"
                        >
                          <td className="py-2.5 pl-6 pr-3 font-mono text-xs text-[#6C6962] tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-3">
                              <div className="h-10 w-8 shrink-0 bg-[#F2F0EC] overflow-hidden">
                                {row.imageUrl && !thumbErrors[row.productId] ? (
                                  <img
                                    src={row.imageUrl}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setThumbErrors((prev) => ({
                                        ...prev,
                                        [row.productId]: true,
                                      }))
                                    }
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <TextilePlate
                                    silhouette={row.silhouette ?? 'custom-piece'}
                                    colorHex={row.colorHex}
                                    colorName={row.color}
                                    weight=""
                                    sku={row.sku}
                                    compact
                                  />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium text-[#181816] truncate">{row.name}</p>
                                <p className="text-[11px] text-[#6C6962] font-mono">
                                  {row.sku} · {row.color}
                                  {row.isCustom ? ' · Custom' : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-xs text-[#52504A]">{row.category}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-xs text-[#181816] tabular-nums">
                            {formatPrice(row.price)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-xs text-[#24362E] tabular-nums">
                            {row.liveUnique}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-xs text-[#8A6D46] tabular-nums">
                            {row.sampleUnique}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-sm font-medium text-[#181816] tabular-nums">
                            {row.totalUnique}
                          </td>
                          <td className="py-2.5 pl-3 pr-6 text-right font-mono text-xs text-[#6C6962] tabular-nums">
                            {row.sharePercent}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* First-order reading memo */}
              <section className="border border-[#E5E2DC] bg-[#F2F0EC]/65 p-6 space-y-4">
                <div className="pb-3 border-b border-[#D8D4CC]">
                  <h2 className="font-serif text-2xl text-[#181816]">First-order reading</h2>
                  <p className="mt-1 text-xs text-[#6C6962]">
                    Generated directly from current unique signals
                  </p>
                </div>

                {summary.leadingProduct && summary.leadingCategory && (
                  <p className="text-sm leading-relaxed text-[#181816]">
                    <span className="font-medium">{summary.leadingCategory.category}</span> leads
                    overall category demand with{' '}
                    <span className="font-mono tabular-nums">
                      {summary.leadingCategory.totalUnique}
                    </span>{' '}
                    unique interests ({summary.leadingCategory.sharePercent}% of total). At the
                    item level, <span className="font-medium">{summary.leadingProduct.name}</span>{' '}
                    (
                    <span className="font-mono tabular-nums">
                      {formatPrice(summary.leadingProduct.price)}
                    </span>
                    ) ranks first with{' '}
                    <span className="font-mono tabular-nums">
                      {summary.leadingProduct.totalUnique}
                    </span>{' '}
                    unique {summary.leadingProduct.totalUnique === 1 ? 'shopper' : 'shoppers'}.
                  </p>
                )}

                {summary.sampleInterestCount > 0 && summary.liveInterestCount === 0 && (
                  <p className="text-xs leading-relaxed text-[#6B5430]">
                    Note: Current figures reflect labeled sample data only. Register live interest
                    on the storefront to see live entries distinguished from sample records.
                  </p>
                )}

                <div className="pt-2 space-y-2">
                  <h3 className="text-xs font-medium text-[#181816]">
                    Additional data needed before placing a mill order
                  </h3>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-[#52504A] list-disc pl-4">
                    <li>Size curve breakdown (S / M / L / XL) to avoid dead stock in tail sizes.</li>
                    <li>
                      Conversion intent at the listed price (e.g., email opt-in or refundable
                      deposit).
                    </li>
                    <li>Minimum order quantity (MOQ) and unit margin per fabric mill.</li>
                    <li>
                      Seasonality check for heavyweight fleece versus breathable poplin shirts.
                    </li>
                  </ul>
                </div>
              </section>

              {/* Individual Interest Records Log */}
              <section className="border border-[#E5E2DC] bg-white">
                <div className="px-6 py-5 border-b border-[#E5E2DC] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <h2 className="font-serif text-2xl text-[#181816]">Recorded interest log</h2>
                    <p className="mt-0.5 text-xs text-[#6C6962]">
                      Every unique entry clearly labeled as live demo or sample data
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className="inline-flex items-center p-1 bg-[#F2F0EC]"
                      role="group"
                      aria-label="Filter records by source"
                    >
                      {(['all', 'live', 'sample'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setSourceFilter(tab)}
                          className={`px-3 py-1 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                            sourceFilter === tab
                              ? 'bg-white text-[#181816] shadow-[0_1px_2px_rgba(24,24,22,0.06)]'
                              : 'text-[#52504A] hover:text-[#181816]'
                          }`}
                        >
                          {tab === 'sample' ? 'Sample data' : tab === 'live' ? 'Live' : 'All'}
                        </button>
                      ))}
                    </div>

                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter by shopper or item…"
                      aria-label="Filter recorded interest log"
                      className="min-h-[34px] px-3 text-xs bg-white border border-[#D8D4CC] text-[#181816] placeholder:text-[#9A968E] focus:border-[#181816] focus:outline-none w-52"
                    />
                  </div>
                </div>

                {filteredRecords.length === 0 ? (
                  <div className="px-6 py-10 text-center text-xs text-[#6C6962]">
                    No interest records match the current filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto clean-scroll">
                    <table className="w-full text-left border-collapse min-w-[680px]">
                      <thead>
                        <tr className="border-b border-[#E5E2DC] bg-[#FAF9F7] text-[11px] font-medium text-[#6C6962]">
                          <th className="py-3 pl-6 pr-3">Recorded</th>
                          <th className="py-3 px-3">Shopper ID</th>
                          <th className="py-3 px-3">Product</th>
                          <th className="py-3 px-3">Category</th>
                          <th className="py-3 px-3">Size / Contact</th>
                          <th className="py-3 pl-3 pr-6 text-right">Source</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E2DC] text-xs">
                        {filteredRecords.map((rec) => {
                          const prod = productMap.get(rec.productId);
                          return (
                            <tr key={rec.id} className="hover:bg-[#FAF9F7] h-11">
                              <td className="py-2 pl-6 pr-3 font-mono text-[#6C6962] whitespace-nowrap tabular-nums">
                                {formatTimestamp(rec.createdAt)}
                              </td>
                              <td className="py-2 px-3 font-mono text-[#181816]">{rec.shopperId}</td>
                              <td className="py-2 px-3 font-medium text-[#181816]">
                                {prod?.name ?? rec.productId}
                              </td>
                              <td className="py-2 px-3 text-[#52504A]">{prod?.category ?? '—'}</td>
                              <td className="py-2 px-3 text-[#6C6962]">
                                {[
                                  rec.sizePreference ? `Size ${rec.sizePreference}` : null,
                                  rec.email ?? null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ') || '—'}
                              </td>
                              <td className="py-2 pl-3 pr-6 text-right whitespace-nowrap">
                                <span
                                  className={
                                    rec.source === 'live'
                                      ? 'font-medium text-[#24362E]'
                                      : 'font-medium text-[#8A6D46]'
                                  }
                                >
                                  {rec.source === 'live' ? 'Live demo' : 'Sample data'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
