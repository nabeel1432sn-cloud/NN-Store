import express, { type Request, type Response } from 'express';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { CATALOG, CATEGORIES, formatPrice } from '../src/shared/catalog.ts';
import type {
  AssistantApiResponse,
  CategoryDemandSummary,
  DashboardSummary,
  InterestRecord,
  ParsedSearchConstraints,
  Product,
  ProductCategory,
  ProductDemandSummary,
} from '../src/shared/types.ts';

const IS_VERCEL = Boolean(process.env.VERCEL);

// On Vercel serverless, the project root (/var/task) is read-only; only os.tmpdir() is writable.
// In AI Studio / Node hosts / local dev, persist to ./data as before.
const DATA_DIR = IS_VERCEL
  ? path.resolve(os.tmpdir(), 'nnstore-data')
  : path.resolve(process.cwd(), 'data');
const DATA_FILE = path.resolve(DATA_DIR, 'interests.json');
const CUSTOM_CATALOG_FILE = path.resolve(DATA_DIR, 'custom-catalog.json');
if (
  !DATA_FILE.startsWith(DATA_DIR + path.sep) ||
  !CUSTOM_CATALOG_FILE.startsWith(DATA_DIR + path.sep)
) {
  throw new Error('Resolved data file path escapes data directory.');
}

interface CustomCatalogStore {
  customCategories: string[];
  customProducts: Product[];
}

interface EffectiveCatalog {
  categories: ProductCategory[];
  customCategories: ProductCategory[];
  products: Product[];
}

// Shared Gemini API client (server-side only)
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '' || apiKey === 'MY_GEMINI_API_KEY') {
    const locationHint = IS_VERCEL
      ? 'Add GEMINI_API_KEY in Vercel Project Settings > Environment Variables and redeploy.'
      : 'Add GEMINI_API_KEY in Settings > Secrets.';
    throw Object.assign(new Error(`GEMINI_API_KEY is not configured on the server. ${locationHint}`), {
      statusCode: 503,
    });
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Serialized file write queue to avoid race conditions during concurrent requests
let writeLock: Promise<void> = Promise.resolve();

async function ensureDataDir(): Promise<void> {
  if (!fsSync.existsSync(DATA_DIR)) {
    await fs.mkdir(DATA_DIR, { recursive: true });
  }
}

async function atomicWriteJson(targetPath: string, data: unknown): Promise<void> {
  const task = writeLock.then(async () => {
    await ensureDataDir();
    const baseName = path.basename(targetPath, '.json');
    const tmpFile = path.resolve(DATA_DIR, `${baseName}.${process.pid}.${Date.now()}.tmp`);
    if (!tmpFile.startsWith(DATA_DIR + path.sep) || !targetPath.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid storage file path.');
    }
    await fs.writeFile(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
    await fs.rename(tmpFile, targetPath);
  });
  writeLock = task.catch(() => {});
  return task;
}

async function readRecords(): Promise<InterestRecord[]> {
  await ensureDataDir();
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is InterestRecord =>
        item &&
        typeof item.id === 'string' &&
        typeof item.productId === 'string' &&
        typeof item.shopperId === 'string' &&
        (item.source === 'live' || item.source === 'sample') &&
        typeof item.createdAt === 'string'
    );
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return [];
    throw err;
  }
}

async function writeRecords(records: InterestRecord[]): Promise<void> {
  await atomicWriteJson(DATA_FILE, records);
}

async function readCustomCatalog(): Promise<CustomCatalogStore> {
  await ensureDataDir();
  try {
    const raw = await fs.readFile(CUSTOM_CATALOG_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<CustomCatalogStore>;
    const customCategories = Array.isArray(parsed?.customCategories)
      ? parsed.customCategories.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      : [];
    const customProducts = Array.isArray(parsed?.customProducts)
      ? parsed.customProducts.filter(
          (p): p is Product =>
            Boolean(p) &&
            typeof p.id === 'string' &&
            typeof p.name === 'string' &&
            typeof p.category === 'string' &&
            typeof p.color === 'string' &&
            typeof p.price === 'number' &&
            Number.isFinite(p.price)
        )
      : [];
    return { customCategories, customProducts };
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return { customCategories: [], customProducts: [] };
    }
    throw err;
  }
}

async function writeCustomCatalog(store: CustomCatalogStore): Promise<void> {
  await atomicWriteJson(CUSTOM_CATALOG_FILE, store);
}

async function getEffectiveCatalog(): Promise<EffectiveCatalog> {
  const custom = await readCustomCatalog();
  const seenLower = new Set<string>(CATEGORIES.map((c) => c.toLowerCase()));
  const uniqueCustomCategories: string[] = [];

  for (const cat of custom.customCategories) {
    const trimmed = cat.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seenLower.has(key)) {
      seenLower.add(key);
      uniqueCustomCategories.push(trimmed);
    }
  }

  for (const prod of custom.customProducts) {
    const trimmed = prod.category.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seenLower.has(key)) {
      seenLower.add(key);
      uniqueCustomCategories.push(trimmed);
    }
  }

  return {
    categories: [...CATEGORIES, ...uniqueCustomCategories],
    customCategories: uniqueCustomCategories,
    products: [...CATALOG, ...custom.customProducts.map((p) => ({ ...p, isCustom: true }))],
  };
}

function buildSampleRecords(): InterestRecord[] {
  const now = Date.now();
  const min = 60_000;
  const hour = 60 * min;

  const entries: Array<{
    productId: string;
    shopperId: string;
    sizePreference?: string;
    offsetMs: number;
  }> = [
    { productId: 'hoodie-01', shopperId: 'sample-arjun', sizePreference: 'L', offsetMs: 18 * hour },
    { productId: 'hoodie-01', shopperId: 'sample-rohan', sizePreference: 'M', offsetMs: 16 * hour },
    { productId: 'hoodie-01', shopperId: 'sample-dev', sizePreference: 'L', offsetMs: 13 * hour },
    { productId: 'hoodie-01', shopperId: 'sample-kabir', sizePreference: 'XL', offsetMs: 10 * hour },
    { productId: 'shirt-01', shopperId: 'sample-arjun', sizePreference: 'M', offsetMs: 17 * hour },
    { productId: 'shirt-01', shopperId: 'sample-neil', sizePreference: 'M', offsetMs: 14 * hour },
    { productId: 'shirt-01', shopperId: 'sample-vikram', sizePreference: 'L', offsetMs: 9 * hour },
    { productId: 'jacket-01', shopperId: 'sample-dev', sizePreference: 'L', offsetMs: 15 * hour },
    { productId: 'jacket-01', shopperId: 'sample-samar', sizePreference: 'M', offsetMs: 8 * hour },
    { productId: 'jacket-01', shopperId: 'sample-rohan', sizePreference: 'L', offsetMs: 6 * hour },
    { productId: 'hoodie-02', shopperId: 'sample-neil', sizePreference: 'M', offsetMs: 12 * hour },
    { productId: 'hoodie-02', shopperId: 'sample-samar', sizePreference: 'S', offsetMs: 5 * hour },
    { productId: 'shirt-02', shopperId: 'sample-kabir', sizePreference: 'L', offsetMs: 11 * hour },
    { productId: 'tshirt-01', shopperId: 'sample-vikram', sizePreference: 'M', offsetMs: 7 * hour },
    { productId: 'tshirt-01', shopperId: 'sample-arjun', sizePreference: 'M', offsetMs: 4 * hour },
    { productId: 'tshirt-02', shopperId: 'sample-rohan', sizePreference: 'L', offsetMs: 3 * hour },
    { productId: 'gym-01', shopperId: 'sample-dev', sizePreference: 'M', offsetMs: 2 * hour },
    { productId: 'gym-02', shopperId: 'sample-samar', sizePreference: 'M', offsetMs: 45 * min },
  ];

  return entries.map((entry, idx) => ({
    id: `sample-rec-${String(idx + 1).padStart(2, '0')}`,
    productId: entry.productId,
    shopperId: entry.shopperId,
    sizePreference: entry.sizePreference,
    source: 'sample',
    createdAt: new Date(now - entry.offsetMs).toISOString(),
  }));
}

function computeSummary(records: InterestRecord[], catalog: EffectiveCatalog): DashboardSummary {
  const productLookup = new Map<string, Product>(catalog.products.map((p) => [p.id, p]));
  const customCategorySet = new Set(catalog.customCategories.map((c) => c.toLowerCase()));

  // Deduplicate strictly by (productId, shopperId)
  const uniqueByProduct = new Map<string, Map<string, InterestRecord>>();
  const uniqueShoppers = new Set<string>();

  for (const record of records) {
    if (!productLookup.has(record.productId)) continue;
    const normalizedShopper = record.shopperId.trim().toLowerCase();
    if (!normalizedShopper) continue;

    uniqueShoppers.add(normalizedShopper);

    let productMap = uniqueByProduct.get(record.productId);
    if (!productMap) {
      productMap = new Map<string, InterestRecord>();
      uniqueByProduct.set(record.productId, productMap);
    }

    const existing = productMap.get(normalizedShopper);
    if (!existing || (existing.source === 'sample' && record.source === 'live')) {
      productMap.set(normalizedShopper, record);
    }
  }

  let totalUniqueInterests = 0;
  let liveInterestCount = 0;
  let sampleInterestCount = 0;

  const rawProducts = catalog.products.map((product) => {
    const productMap = uniqueByProduct.get(product.id);
    let liveUnique = 0;
    let sampleUnique = 0;
    if (productMap) {
      for (const rec of productMap.values()) {
        if (rec.source === 'live') liveUnique += 1;
        else sampleUnique += 1;
      }
    }
    const totalUnique = liveUnique + sampleUnique;
    totalUniqueInterests += totalUnique;
    liveInterestCount += liveUnique;
    sampleInterestCount += sampleUnique;
    return { product, totalUnique, liveUnique, sampleUnique };
  });

  const byProduct: ProductDemandSummary[] = rawProducts
    .map(({ product, totalUnique, liveUnique, sampleUnique }) => ({
      productId: product.id,
      sku: product.sku,
      name: product.name,
      category: product.category,
      color: product.color,
      price: product.price,
      imageUrl: product.imageUrl,
      silhouette: product.silhouette,
      colorHex: product.colorHex,
      totalUnique,
      liveUnique,
      sampleUnique,
      sharePercent:
        totalUniqueInterests > 0 ? Math.round((totalUnique / totalUniqueInterests) * 100) : 0,
      isCustom: product.isCustom,
    }))
    .sort((a, b) => {
      if (b.totalUnique !== a.totalUnique) return b.totalUnique - a.totalUnique;
      if (b.liveUnique !== a.liveUnique) return b.liveUnique - a.liveUnique;
      return a.name.localeCompare(b.name);
    });

  const byCategory: CategoryDemandSummary[] = catalog.categories
    .map((category) => {
      const items = byProduct.filter((p) => p.category === category);
      const totalUnique = items.reduce((sum, p) => sum + p.totalUnique, 0);
      const liveUnique = items.reduce((sum, p) => sum + p.liveUnique, 0);
      const sampleUnique = items.reduce((sum, p) => sum + p.sampleUnique, 0);
      return {
        category,
        productCount: items.length,
        totalUnique,
        liveUnique,
        sampleUnique,
        sharePercent:
          totalUniqueInterests > 0 ? Math.round((totalUnique / totalUniqueInterests) * 100) : 0,
        isCustom: customCategorySet.has(category.toLowerCase()),
      };
    })
    .sort((a, b) => {
      if (b.totalUnique !== a.totalUnique) return b.totalUnique - a.totalUnique;
      return a.category.localeCompare(b.category);
    });

  const productsWithInterest = byProduct.filter((p) => p.totalUnique > 0).length;
  const leadingProduct = byProduct.length > 0 && byProduct[0].totalUnique > 0 ? byProduct[0] : null;
  const leadingCategory =
    byCategory.length > 0 && byCategory[0].totalUnique > 0 ? byCategory[0] : null;

  return {
    totalUniqueInterests,
    totalUniqueShoppers: uniqueShoppers.size,
    liveInterestCount,
    sampleInterestCount,
    productsWithInterest,
    totalCatalogProducts: catalog.products.length,
    leadingProduct,
    leadingCategory,
    byProduct,
    byCategory,
  };
}

function sanitizeCsvCell(value: string | number): string {
  if (typeof value === 'number') return String(value);
  const str = String(value);
  const neutralized = /^\s*[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

function isBlockedHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (lower === 'localhost' || lower.endsWith('.localhost') || lower.endsWith('.local')) {
    return true;
  }
  if (
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80:')
  ) {
    return true;
  }
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function sanitizeImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 500 || /[\u0000-\u001F\u007F]/.test(trimmed)) {
    throw new Error('Image URL is invalid or too long.');
  }
  // Allow safe relative asset paths only (reject traversal and backslashes)
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) {
    if (trimmed.includes('..') || trimmed.includes('\\')) {
      throw new Error('Relative asset path cannot contain traversal sequences.');
    }
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Image URL must use https:// or http://.');
    }
    if (parsed.username || parsed.password) {
      throw new Error('Image URL must not include embedded credentials.');
    }
    if (isBlockedHost(parsed.hostname)) {
      throw new Error('Image URL cannot reference local or private network addresses.');
    }
    return parsed.toString();
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Image URL')) {
      throw err;
    }
  }
  throw new Error('Image URL must start with https://, http://, or /src/assets/.');
}

function safeDecodeParam(raw: unknown): string | null {
  try {
    const decoded = decodeURIComponent(String(raw ?? '')).trim();
    return decoded || null;
  } catch {
    return null;
  }
}

function parseAssistantJson(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  const parsed = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid structured response format.');
  }
  return parsed as Record<string, unknown>;
}

// Lightweight in-memory sliding-window rate limiter (per client IP + bucket)
const rateBuckets = new Map<string, number[]>();
const MAX_CUSTOM_CATEGORIES = 30;
const MAX_CUSTOM_PRODUCTS = 100;
const MAX_INTEREST_RECORDS = 2000;

function createRateLimiter(bucket: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: () => void) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${bucket}:${clientIp}`;
    const now = Date.now();
    const recent = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests in a short time. Please wait a moment and try again.',
      });
      return;
    }
    recent.push(now);
    rateBuckets.set(key, recent);
    if (rateBuckets.size > 500) {
      for (const [entryKey, times] of rateBuckets.entries()) {
        const active = times.filter((ts) => now - ts < windowMs);
        if (active.length === 0) rateBuckets.delete(entryKey);
        else rateBuckets.set(entryKey, active);
      }
    }
    next();
  };
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

function filterCatalogByConstraints(
  products: Product[],
  constraints: ParsedSearchConstraints
): Product[] {
  return products.filter((product) => {
    if (
      constraints.category &&
      product.category.toLowerCase() !== constraints.category.toLowerCase()
    ) {
      return false;
    }

    if (constraints.colors.length > 0) {
      const normalizedQueryColors = constraints.colors.map((c) => c.trim().toLowerCase());
      const colorMatched = normalizedQueryColors.some((qColor) =>
        product.colorTerms.some(
          (term) =>
            term.toLowerCase() === qColor ||
            term.toLowerCase().includes(qColor) ||
            qColor.includes(term.toLowerCase())
        )
      );
      if (!colorMatched) return false;
    }

    if (constraints.maxPrice !== null && Number.isFinite(constraints.maxPrice)) {
      if (constraints.priceOperator === 'lte') {
        if (!(product.price <= constraints.maxPrice)) return false;
      } else {
        if (!(product.price < constraints.maxPrice)) return false;
      }
    }

    if (constraints.minPrice !== null && Number.isFinite(constraints.minPrice)) {
      if (constraints.priceOperator === 'gte') {
        if (!(product.price >= constraints.minPrice)) return false;
      } else {
        if (!(product.price > constraints.minPrice)) return false;
      }
    }

    if (
      constraints.keywords.length > 0 &&
      !constraints.category &&
      constraints.colors.length === 0 &&
      constraints.maxPrice === null &&
      constraints.minPrice === null
    ) {
      const haystack = [
        product.name,
        product.category,
        product.color,
        product.fabric,
        product.fit,
        product.description,
        ...product.keywords,
      ]
        .join(' ')
        .toLowerCase();

      const matchesAnyKeyword = constraints.keywords.some((kw) =>
        haystack.includes(kw.trim().toLowerCase())
      );
      if (!matchesAnyKeyword) return false;
    }

    return true;
  });
}

function buildRefinementSuggestions(
  catalog: EffectiveCatalog,
  constraints: ParsedSearchConstraints,
  matchedCount: number
): string[] {
  if (matchedCount > 0) {
    const base = ['Shirts under 1000', 'Classic hoodie'];
    const customCat = catalog.customCategories[0];
    if (customCat) base.push(customCat);
    else base.push('Jackets');
    base.push('T-shirts under 1000');
    return Array.from(new Set(base)).slice(0, 4);
  }

  const suggestions: string[] = [];
  if (constraints.category) {
    suggestions.push(`Show all ${constraints.category.toLowerCase()}`);
    const sampleInCat = catalog.products.find(
      (p) => p.category.toLowerCase() === constraints.category?.toLowerCase()
    );
    if (sampleInCat) {
      suggestions.push(`${sampleInCat.color} ${sampleInCat.category.toLowerCase()}`);
    }
  }
  if (constraints.maxPrice !== null) {
    suggestions.push('Items under 1000');
  }
  if (suggestions.length < 3) {
    suggestions.push('White shirts under 1000', 'Hoodies');
    if (catalog.customCategories[0]) suggestions.push(catalog.customCategories[0]);
    else suggestions.push('Gym wear');
  }
  return Array.from(new Set(suggestions)).slice(0, 4);
}

function describeZeroMatch(products: Product[], constraints: ParsedSearchConstraints): string {
  const parts: string[] = [];
  if (constraints.colors.length > 0) parts.push(constraints.colors.join(' / '));
  if (constraints.category) parts.push(constraints.category.toLowerCase());
  else parts.push('pieces');

  if (constraints.maxPrice !== null) {
    const opLabel = constraints.priceOperator === 'lte' ? 'at or under' : 'under';
    parts.push(`${opLabel} ${formatPrice(constraints.maxPrice)}`);
  }
  if (constraints.minPrice !== null) {
    const opLabel = constraints.priceOperator === 'gte' ? 'at or above' : 'above';
    parts.push(`${opLabel} ${formatPrice(constraints.minPrice)}`);
  }

  let base = `No catalog pieces matched ${parts.join(' ')}.`;

  if (constraints.category) {
    const inCategory = products.filter(
      (p) => p.category.toLowerCase() === constraints.category?.toLowerCase()
    );
    if (inCategory.length > 0) {
      const minCatPrice = Math.min(...inCategory.map((p) => p.price));
      const availableColors = Array.from(new Set(inCategory.map((p) => p.color))).join(' and ');
      base += ` Our ${constraints.category.toLowerCase()} are available in ${availableColors}, starting at ${formatPrice(minCatPrice)}.`;
    } else {
      base += ` There are currently no products listed under ${constraints.category}.`;
    }
  }

  return base;
}

function buildConstraintSchema(categories: string[]) {
  return {
    type: 'object',
    properties: {
      category: {
        type: 'string',
        enum: [...categories, ''],
        description:
          'Normalized catalog category if the shopper requested one; empty string if unspecified.',
      },
      colors: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Color terms explicitly requested by the shopper in lowercase (e.g., ["white"], ["purple"], ["black"]). Keep exact requested color even if not in stock.',
      },
      minPrice: {
        type: ['number', 'null'],
        description:
          'Minimum price threshold in INR if stated (e.g. "over 2000" -> 2000), else null.',
      },
      maxPrice: {
        type: ['number', 'null'],
        description:
          'Maximum price threshold in INR if stated (e.g. "under 1000" -> 1000, "below 100" -> 100), else null.',
      },
      priceOperator: {
        type: ['string', 'null'],
        enum: ['lt', 'lte', 'gt', 'gte', null],
        description:
          'Use "lt" for "under"/"below"/"less than", "lte" for "at most"/"up to"/"<= "/"under or equal", "gt" for "over"/"above", "gte" for "at least"/"minimum". Null if no price constraint.',
      },
      keywords: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Other meaningful descriptive keywords (e.g. ["formal", "poplin", "running", "linen"]). Exclude stopwords.',
      },
      assistantNote: {
        type: 'string',
        description:
          'A concise, polite 1-sentence stylist response explaining what constraints were applied against the NNStore catalog.',
      },
      refinementSuggestion: {
        type: ['string', 'null'],
        description:
          'One short plain-language suggestion if the shopper might want to broaden their search (or null).',
      },
    },
    required: [
      'category',
      'colors',
      'minPrice',
      'maxPrice',
      'priceOperator',
      'keywords',
      'assistantNote',
      'refinementSuggestion',
    ],
  };
}

function sanitizeShopperId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64);
}

export function createApiApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Defensive HTTP response headers (iframe-safe for preview environments)
  app.use((_req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Skip re-parsing when serverless runtimes have already consumed and parsed req.body
  const jsonParser = express.json({ limit: '64kb' });
  app.use((req: Request, res: Response, next: (e?: unknown) => void) => {
    if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0 && req.readableEnded) {
      next();
      return;
    }
    jsonParser(req, res, next);
  });

  // Clean JSON error response for malformed request bodies
  app.use(
    (
      err: SyntaxError & { status?: number; body?: unknown },
      _req: Request,
      res: Response,
      next: (e?: unknown) => void
    ) => {
      if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        res.status(400).json({ error: 'Malformed JSON request body.' });
        return;
      }
      next(err);
    }
  );

  const assistantLimiter = createRateLimiter('assistant', 20, 60_000);
  const interestLimiter = createRateLimiter('interests', 60, 60_000);
  const catalogWriteLimiter = createRateLimiter('catalog', 30, 60_000);

  // GET /api/catalog — Live merged catalog (core + admin-added categories & products)
  app.get('/api/catalog', async (_req: Request, res: Response) => {
    try {
      const catalog = await getEffectiveCatalog();
      res.json({
        currency: 'INR',
        categories: catalog.categories,
        customCategories: catalog.customCategories,
        products: catalog.products,
      });
    } catch (err) {
      console.error('Failed to read catalog:', err);
      res.status(500).json({ error: 'Unable to load catalog.' });
    }
  });

  // POST /api/catalog/categories — Admin creates a new category
  app.post('/api/catalog/categories', catalogWriteLimiter, async (req: Request, res: Response) => {
    try {
      const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const name = rawName.replace(/\s+/g, ' ').slice(0, 40);

      if (name.length < 2) {
        res.status(400).json({ error: 'Category name must be at least 2 characters.' });
        return;
      }

      const store = await readCustomCatalog();
      if (store.customCategories.length >= MAX_CUSTOM_CATEGORIES) {
        res.status(400).json({
          error: `Maximum of ${MAX_CUSTOM_CATEGORIES} custom categories reached.`,
        });
        return;
      }
      const effective = await getEffectiveCatalog();
      const exists = effective.categories.some((c) => c.toLowerCase() === name.toLowerCase());
      if (exists) {
        res.status(409).json({ error: `Category "${name}" already exists.` });
        return;
      }

      const nextStore: CustomCatalogStore = {
        ...store,
        customCategories: [...store.customCategories, name],
      };
      await writeCustomCatalog(nextStore);

      const updatedCatalog = await getEffectiveCatalog();
      const records = await readRecords();
      res.status(201).json({
        message: `Added category "${name}". It is now live on the storefront and AI product finder.`,
        catalog: {
          currency: 'INR',
          categories: updatedCatalog.categories,
          customCategories: updatedCatalog.customCategories,
          products: updatedCatalog.products,
        },
        summary: computeSummary(records, updatedCatalog),
      });
    } catch (err) {
      console.error('Failed to add category:', err);
      res.status(500).json({ error: 'Unable to add category right now.' });
    }
  });

  // DELETE /api/catalog/categories/:name — Admin deletes an empty custom category
  app.delete('/api/catalog/categories/:name', catalogWriteLimiter, async (req: Request, res: Response) => {
    try {
      const targetName = safeDecodeParam(req.params.name);
      if (!targetName) {
        res.status(400).json({ error: 'A valid category name is required.' });
        return;
      }

      const isCore = CATEGORIES.some((c) => c.toLowerCase() === targetName.toLowerCase());
      if (isCore) {
        res.status(400).json({ error: 'Core capsule categories cannot be removed.' });
        return;
      }

      const store = await readCustomCatalog();
      const hasProducts = store.customProducts.some(
        (p) => p.category.toLowerCase() === targetName.toLowerCase()
      );
      if (hasProducts) {
        res.status(409).json({
          error: `Remove products in "${targetName}" before deleting the category.`,
        });
        return;
      }

      const nextStore: CustomCatalogStore = {
        ...store,
        customCategories: store.customCategories.filter(
          (c) => c.toLowerCase() !== targetName.toLowerCase()
        ),
      };
      await writeCustomCatalog(nextStore);

      const updatedCatalog = await getEffectiveCatalog();
      const records = await readRecords();
      res.json({
        message: `Removed category "${targetName}".`,
        catalog: {
          currency: 'INR',
          categories: updatedCatalog.categories,
          customCategories: updatedCatalog.customCategories,
          products: updatedCatalog.products,
        },
        summary: computeSummary(records, updatedCatalog),
      });
    } catch (err) {
      console.error('Failed to delete category:', err);
      res.status(500).json({ error: 'Unable to remove category.' });
    }
  });

  // POST /api/catalog/products — Admin adds a new product (in existing or brand-new category)
  app.post('/api/catalog/products', catalogWriteLimiter, async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
      const rawCategory =
        typeof body.category === 'string' ? body.category.trim().replace(/\s+/g, ' ').slice(0, 40) : '';
      const color = typeof body.color === 'string' ? body.color.trim().replace(/\s+/g, ' ').slice(0, 32) : '';
      const price = Number(body.price);

      if (name.length < 2) {
        res.status(400).json({ error: 'Product name must be at least 2 characters.' });
        return;
      }
      if (rawCategory.length < 2) {
        res.status(400).json({ error: 'Please select or enter a category (at least 2 characters).' });
        return;
      }
      if (color.length < 2) {
        res.status(400).json({ error: 'Please enter a color name.' });
        return;
      }
      if (!Number.isFinite(price) || price <= 0 || price > 1000000) {
        res.status(400).json({ error: 'Price must be a valid positive number in INR.' });
        return;
      }

      let imageUrl: string | undefined;
      try {
        imageUrl = sanitizeImageUrl(body.imageUrl);
      } catch (urlErr) {
        res.status(400).json({ error: (urlErr as Error).message });
        return;
      }

      const rawColorHex = typeof body.colorHex === 'string' ? body.colorHex.trim() : '';
      const colorHex = /^#[0-9a-fA-F]{6}$/.test(rawColorHex) ? rawColorHex : '#3C3D3B';

      const fabric =
        typeof body.fabric === 'string' && body.fabric.trim()
          ? body.fabric.trim().slice(0, 80)
          : '100% Combed Natural Blend';
      const weight =
        typeof body.weight === 'string' && body.weight.trim()
          ? body.weight.trim().slice(0, 24)
          : '240 GSM';
      const fit =
        typeof body.fit === 'string' && body.fit.trim()
          ? body.fit.trim().slice(0, 40)
          : 'Tailored Regular';
      const description =
        typeof body.description === 'string' && body.description.trim()
          ? body.description.trim().slice(0, 360)
          : `${name} in ${color}. Pre-launch addition to the NNStore ${rawCategory.toLowerCase()} lineup, opening for interest registration before first production.`;
      const careNote =
        typeof body.careNote === 'string' && body.careNote.trim()
          ? body.careNote.trim().slice(0, 120)
          : 'Cold gentle wash or dry clean depending on fabric care label.';

      const allowedSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
      const sizes: string[] = Array.isArray(body.sizes)
        ? body.sizes
            .filter((s: unknown): s is string => typeof s === 'string')
            .map((s: string) => s.trim().toUpperCase())
            .filter((s: string) => allowedSizes.includes(s))
        : [];
      const finalSizes: string[] = sizes.length > 0 ? Array.from(new Set(sizes)) : ['S', 'M', 'L', 'XL'];

      const store = await readCustomCatalog();
      if (store.customProducts.length >= MAX_CUSTOM_PRODUCTS) {
        res.status(400).json({
          error: `Maximum of ${MAX_CUSTOM_PRODUCTS} custom products reached.`,
        });
        return;
      }
      const effective = await getEffectiveCatalog();

      const matchedCat = effective.categories.find(
        (c) => c.toLowerCase() === rawCategory.toLowerCase()
      );
      const canonicalCategory = matchedCat ?? rawCategory;

      const updatedCustomCategories = matchedCat
        ? store.customCategories
        : [...store.customCategories, canonicalCategory];

      const shortCode = slugify(canonicalCategory).slice(0, 2).toUpperCase() || 'CM';
      const skuNumber = String(store.customProducts.length + 1).padStart(2, '0');
      const idBase = slugify(name) || 'piece';
      const id = `custom-${idBase}-${crypto.randomUUID().slice(0, 4)}`;

      const colorWords = color
        .toLowerCase()
        .split(/[\s/-]+/)
        .filter((w: string) => w.length > 1);
      const colorTerms = Array.from(new Set([color.toLowerCase(), ...colorWords]));

      const extraKeywords: string[] = Array.isArray(body.keywords)
        ? body.keywords
            .filter((k: unknown): k is string => typeof k === 'string' && k.trim().length > 1)
            .map((k: string) => k.trim().toLowerCase())
        : [];

      const keywords = Array.from(
        new Set([
          canonicalCategory.toLowerCase(),
          ...name.toLowerCase().split(/[\s/-]+/).filter((w: string) => w.length > 2),
          ...colorTerms,
          ...fabric.toLowerCase().split(/[\s/-]+/).filter((w: string) => w.length > 3),
          ...extraKeywords,
        ])
      ).slice(0, 20);

      const newProduct: Product = {
        id,
        sku: `MRW-${shortCode}-C${skuNumber}`,
        name,
        category: canonicalCategory,
        color,
        colorTerms,
        colorHex,
        price: Math.round(price),
        currency: 'INR',
        status: 'Coming soon',
        ...(imageUrl ? { imageUrl } : { silhouette: 'custom-piece' }),
        fabric,
        weight,
        fit,
        description,
        careNote,
        sizes: finalSizes,
        keywords,
        isCustom: true,
      };

      const nextStore: CustomCatalogStore = {
        customCategories: updatedCustomCategories,
        customProducts: [...store.customProducts, newProduct],
      };
      await writeCustomCatalog(nextStore);

      const updatedCatalog = await getEffectiveCatalog();
      const records = await readRecords();

      res.status(201).json({
        message: `Added "${newProduct.name}" under ${newProduct.category}. It is now live on the storefront and AI product finder.`,
        product: newProduct,
        catalog: {
          currency: 'INR',
          categories: updatedCatalog.categories,
          customCategories: updatedCatalog.customCategories,
          products: updatedCatalog.products,
        },
        summary: computeSummary(records, updatedCatalog),
      });
    } catch (err) {
      console.error('Failed to add product:', err);
      res.status(500).json({ error: 'Unable to add product right now.' });
    }
  });

  // DELETE /api/catalog/products/:id — Admin removes a custom product
  app.delete('/api/catalog/products/:id', catalogWriteLimiter, async (req: Request, res: Response) => {
    try {
      const targetId = String(req.params.id ?? '').trim();
      if (!targetId) {
        res.status(400).json({ error: 'Product ID is required.' });
        return;
      }

      if (CATALOG.some((p) => p.id === targetId)) {
        res.status(400).json({ error: 'Core ten-piece capsule items cannot be removed.' });
        return;
      }

      const store = await readCustomCatalog();
      const exists = store.customProducts.some((p) => p.id === targetId);
      if (!exists) {
        res.status(404).json({ error: 'Custom product not found.' });
        return;
      }

      const nextStore: CustomCatalogStore = {
        ...store,
        customProducts: store.customProducts.filter((p) => p.id !== targetId),
      };
      await writeCustomCatalog(nextStore);

      const updatedCatalog = await getEffectiveCatalog();
      const records = await readRecords();
      res.json({
        message: 'Removed custom product from the catalog and AI product finder.',
        catalog: {
          currency: 'INR',
          categories: updatedCatalog.categories,
          customCategories: updatedCatalog.customCategories,
          products: updatedCatalog.products,
        },
        summary: computeSummary(records, updatedCatalog),
      });
    } catch (err) {
      console.error('Failed to remove product:', err);
      res.status(500).json({ error: 'Unable to remove product.' });
    }
  });

  // GET /api/interests
  app.get('/api/interests', async (_req: Request, res: Response) => {
    try {
      const [records, catalog] = await Promise.all([readRecords(), getEffectiveCatalog()]);
      const sorted = [...records].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      res.json({
        records: sorted,
        summary: computeSummary(records, catalog),
      });
    } catch (err) {
      console.error('Failed to read interest records:', err);
      res.status(500).json({ error: 'Unable to load interest records right now.' });
    }
  });

  // POST /api/interests
  app.post('/api/interests', interestLimiter, async (req: Request, res: Response) => {
    try {
      const catalog = await getEffectiveCatalog();
      const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim() : '';
      const product = catalog.products.find((p) => p.id === productId);
      if (!product) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }

      const shopperId = sanitizeShopperId(req.body?.shopperId);
      if (!shopperId) {
        res.status(400).json({ error: 'A valid shopper identifier is required.' });
        return;
      }

      let email: string | undefined;
      if (typeof req.body?.email === 'string' && req.body.email.trim() !== '') {
        const trimmedEmail = req.body.email.trim().slice(0, 120);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
          res.status(400).json({ error: 'Please enter a valid email address or leave it blank.' });
          return;
        }
        email = trimmedEmail;
      }

      let sizePreference: string | undefined;
      if (typeof req.body?.sizePreference === 'string' && req.body.sizePreference.trim() !== '') {
        const candidateSize = req.body.sizePreference.trim().toUpperCase();
        if (product.sizes.includes(candidateSize)) {
          sizePreference = candidateSize;
        }
      }

      const records = await readRecords();
      const normalizedShopper = shopperId.toLowerCase();

      const existing = records.find(
        (rec) =>
          rec.productId === product.id &&
          rec.shopperId.trim().toLowerCase() === normalizedShopper
      );

      if (existing) {
        const sorted = [...records].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        res.status(200).json({
          alreadyRegistered: true,
          message: `You're already on the Notify me list for ${product.name}. Demand count remains unchanged.`,
          record: existing,
          records: sorted,
          summary: computeSummary(records, catalog),
        });
        return;
      }

      if (records.length >= MAX_INTEREST_RECORDS) {
        res.status(400).json({
          error: 'Maximum number of stored interest records reached for this demo environment.',
        });
        return;
      }

      const newRecord: InterestRecord = {
        id: `int-${crypto.randomUUID().slice(0, 8)}`,
        productId: product.id,
        shopperId,
        ...(email ? { email } : {}),
        ...(sizePreference ? { sizePreference } : {}),
        source: 'live',
        createdAt: new Date().toISOString(),
      };

      const updated = [...records, newRecord];
      await writeRecords(updated);

      const sorted = [...updated].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      res.status(201).json({
        alreadyRegistered: false,
        message: `Interest recorded for ${product.name}. We'll notify you before the first production run.`,
        record: newRecord,
        records: sorted,
        summary: computeSummary(updated, catalog),
      });
    } catch (err) {
      console.error('Failed to save interest record:', err);
      res.status(500).json({ error: 'Unable to save your interest right now.' });
    }
  });

  // POST /api/interests/seed-sample
  app.post('/api/interests/seed-sample', async (_req: Request, res: Response) => {
    try {
      const [records, catalog] = await Promise.all([readRecords(), getEffectiveCatalog()]);
      const liveRecords = records.filter((r) => r.source === 'live');
      const combined = [...liveRecords, ...buildSampleRecords()];
      await writeRecords(combined);

      const sorted = [...combined].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      res.json({
        message: 'Sample pre-launch records loaded and labeled separately from live entries.',
        records: sorted,
        summary: computeSummary(combined, catalog),
      });
    } catch (err) {
      console.error('Failed to seed sample data:', err);
      res.status(500).json({ error: 'Unable to load sample data.' });
    }
  });

  // DELETE /api/interests/sample
  app.delete('/api/interests/sample', async (_req: Request, res: Response) => {
    try {
      const [records, catalog] = await Promise.all([readRecords(), getEffectiveCatalog()]);
      const liveOnly = records.filter((r) => r.source === 'live');
      await writeRecords(liveOnly);

      const sorted = [...liveOnly].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      res.json({
        message: 'Sample records cleared. Live demo entries preserved.',
        records: sorted,
        summary: computeSummary(liveOnly, catalog),
      });
    } catch (err) {
      console.error('Failed to clear sample data:', err);
      res.status(500).json({ error: 'Unable to clear sample data.' });
    }
  });

  // DELETE /api/interests/all
  app.delete('/api/interests/all', async (_req: Request, res: Response) => {
    try {
      const catalog = await getEffectiveCatalog();
      await writeRecords([]);
      res.json({
        message: 'All interest records cleared.',
        records: [],
        summary: computeSummary([], catalog),
      });
    } catch (err) {
      console.error('Failed to reset interest data:', err);
      res.status(500).json({ error: 'Unable to reset records.' });
    }
  });

  // GET /api/interests/export
  app.get('/api/interests/export', async (_req: Request, res: Response) => {
    try {
      const [records, catalog] = await Promise.all([readRecords(), getEffectiveCatalog()]);
      const summary = computeSummary(records, catalog);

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
        '\uFEFF' +
        [header, ...rows].map((line) => line.map(sanitizeCsvCell).join(',')).join('\r\n');

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="nnstore-demand-report.csv"');
      res.send(csv);
    } catch (err) {
      console.error('Failed to export CSV:', err);
      res.status(500).json({ error: 'Unable to generate CSV export.' });
    }
  });

  // POST /api/assistant — Uses live merged catalog & categories on every query
  app.post('/api/assistant', assistantLimiter, async (req: Request, res: Response) => {
    try {
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      if (!query) {
        res.status(400).json({ error: 'Please enter a message describing what you are looking for.' });
        return;
      }
      if (query.length > 300) {
        res.status(400).json({ error: 'Query is too long. Please keep it under 300 characters.' });
        return;
      }

      const [ai, catalog] = [getGeminiClient(), await getEffectiveCatalog()];

      const catalogContext = catalog.products.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        color: p.color,
        colorTerms: p.colorTerms,
        price: p.price,
        keywords: p.keywords,
      }));

      const categoryListQuoted = catalog.categories.map((c) => `"${c}"`).join(', ');

      const systemInstruction = `You are the query interpreter for NNStore, a pre-launch luxury menswear catalog.
All catalog prices are strictly in Indian Rupees (INR, ₹).
Valid catalog categories are exactly: ${categoryListQuoted}.
Authoritative live catalog (${catalog.products.length} products): ${JSON.stringify(catalogContext)}

Your job is to extract the shopper's product type/category, requested colors, price limits, and keywords into the strict JSON schema so our server can filter the live catalog deterministically.
Rules:
- Map singular/plural and casual terms accurately to the matching category in [${categoryListQuoted}] (for example, "shirt"/"shirts"/"button-down" -> "Shirts"; "hoodie"/"sweatshirt" -> "Hoodies"; "jacket"/"coat"/"overshirt" -> "Jackets"; "t-shirt"/"tee"/"tshirt" -> "T-shirts"; "gym"/"gym wear"/"workout"/"joggers"/"training"/"activewear" -> "Gym wear"; and map any newly added category name accurately).
- If a shopper asks for a color not present in the catalog (e.g., "purple"), still include "purple" in the colors array so zero-match handling works faithfully! Never drop a user's color or budget filter to force a match.
- For "under 1000" or "below 1000" or "less than 1000", set maxPrice: 1000, priceOperator: "lt".
- For "at most 1000" or "up to 1000" or "1000 or less", set maxPrice: 1000, priceOperator: "lte".
- For "over 1000" or "above 1000", set minPrice: 1000, priceOperator: "gt".
- For "at least 1000" or "1000 and above", set minPrice: 1000, priceOperator: "gte".
- Keep assistantNote brief (1 plain, warm, factual sentence). Never invent prices or items not in the catalog.`;

      const requestParams = {
        input: `Shopper query: "${query}"`,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'minimal' as const,
        },
        response_format: {
          type: 'text' as const,
          mime_type: 'application/json' as const,
          schema: buildConstraintSchema(catalog.categories),
        },
        store: false,
      };

      const isTransientHighDemand = (error: unknown): boolean => {
        const e = error as { status?: number; statusCode?: number; message?: string };
        const code = e?.statusCode || e?.status;
        return code === 503 || /high demand|UNAVAILABLE|overloaded/i.test(String(e?.message || ''));
      };

      let interaction;
      try {
        interaction = await ai.interactions.create({
          model: 'gemini-helium',
          ...requestParams,
        });
      } catch (primaryErr: unknown) {
        if (!isTransientHighDemand(primaryErr)) {
          throw primaryErr;
        }
        await new Promise((resolve) => setTimeout(resolve, 600));
        interaction = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          ...requestParams,
        });
      }

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('The assistant returned an empty response.');
      }

      const rawParsed = parseAssistantJson(rawText);

      const rawCategory =
        typeof rawParsed.category === 'string' ? rawParsed.category.trim().toLowerCase() : '';
      const categoryCandidate = rawCategory
        ? (catalog.categories.find((c) => c.toLowerCase() === rawCategory) ?? null)
        : null;

      const parsedConstraints: ParsedSearchConstraints = {
        category: categoryCandidate,
        colors: Array.isArray(rawParsed.colors)
          ? rawParsed.colors
              .filter((c: unknown): c is string => typeof c === 'string' && c.trim().length > 0)
              .map((c: string) => c.trim().toLowerCase())
              .slice(0, 5)
          : [],
        minPrice:
          typeof rawParsed.minPrice === 'number' &&
          Number.isFinite(rawParsed.minPrice) &&
          rawParsed.minPrice >= 0
            ? rawParsed.minPrice
            : null,
        maxPrice:
          typeof rawParsed.maxPrice === 'number' &&
          Number.isFinite(rawParsed.maxPrice) &&
          rawParsed.maxPrice >= 0
            ? rawParsed.maxPrice
            : null,
        priceOperator:
          rawParsed.priceOperator === 'lt' ||
          rawParsed.priceOperator === 'lte' ||
          rawParsed.priceOperator === 'gt' ||
          rawParsed.priceOperator === 'gte'
            ? rawParsed.priceOperator
            : null,
        keywords: Array.isArray(rawParsed.keywords)
          ? rawParsed.keywords
              .filter((k: unknown): k is string => typeof k === 'string' && k.trim().length > 0)
              .map((k: string) => k.trim().toLowerCase())
              .slice(0, 8)
          : [],
        assistantNote:
          typeof rawParsed.assistantNote === 'string' ? rawParsed.assistantNote.trim() : '',
        refinementSuggestion:
          typeof rawParsed.refinementSuggestion === 'string' &&
          rawParsed.refinementSuggestion.trim()
            ? rawParsed.refinementSuggestion.trim()
            : null,
      };

      const matchedProducts = filterCatalogByConstraints(catalog.products, parsedConstraints);
      const zeroMatchReason =
        matchedProducts.length === 0
          ? describeZeroMatch(catalog.products, parsedConstraints)
          : null;
      const refinementSuggestions = buildRefinementSuggestions(
        catalog,
        parsedConstraints,
        matchedProducts.length
      );

      let summaryMessage: string;
      if (matchedProducts.length > 0) {
        const noun = matchedProducts.length === 1 ? 'piece' : 'pieces';
        summaryMessage =
          parsedConstraints.assistantNote ||
          `Found ${matchedProducts.length} ${noun} matching your request.`;
      } else {
        summaryMessage = zeroMatchReason ?? 'No matching pieces found in our current capsule.';
      }

      const payload: AssistantApiResponse = {
        query,
        parsedConstraints,
        matchedProducts,
        summaryMessage,
        zeroMatchReason,
        refinementSuggestions,
      };

      res.json(payload);
    } catch (err: unknown) {
      const errorObj = err as { status?: number; statusCode?: number; message?: string };
      const status = errorObj?.statusCode || errorObj?.status || 500;
      const msg = errorObj?.message || 'Unable to process your request with the product finder.';
      console.error('Assistant API error:', msg);

      if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
        res.status(401).json({
          error: IS_VERCEL
            ? 'The AI product finder key appears invalid or missing permissions. Check GEMINI_API_KEY in Vercel Environment Variables.'
            : 'The AI product finder key appears invalid or missing permissions. Please check GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(msg)) {
        res.status(429).json({
          error:
            'The AI product finder reached its temporary rate limit. Wait a few seconds and try again (or use a billing-enabled API key for higher quota).',
        });
        return;
      }

      if (status === 503 && /GEMINI_API_KEY/i.test(msg)) {
        res.status(503).json({ error: msg });
        return;
      }

      if (status === 503 || /high demand|UNAVAILABLE|overloaded/i.test(msg)) {
        res.status(503).json({
          error:
            'The AI product finder is temporarily busy due to high demand. Please try again in a few seconds.',
        });
        return;
      }

      res.status(status >= 400 && status < 600 ? status : 500).json({
        error:
          status >= 400 && status < 500
            ? msg
            : 'Unable to process your request with the product finder right now.',
      });
    }
  });

  // Catch unknown /api routes with clean JSON 404
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Final JSON error handler for router-level errors (e.g. malformed percent-encoding)
  app.use(
    (
      err: Error & { status?: number; statusCode?: number },
      req: Request,
      res: Response,
      next: (e?: unknown) => void
    ) => {
      if (req.path.startsWith('/api/')) {
        if (err instanceof URIError) {
          res.status(400).json({ error: 'Malformed URL parameter.' });
          return;
        }
        const status = err.statusCode || err.status || 500;
        if (status === 413) {
          res.status(413).json({ error: 'Request payload is too large.' });
          return;
        }
        console.error('Unhandled API error:', err.message);
        res.status(status >= 400 && status < 500 ? status : 500).json({
          error: status >= 400 && status < 500 ? 'Invalid request.' : 'Internal server error.',
        });
        return;
      }
      next(err);
    }
  );

  return app;
}
