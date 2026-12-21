export type ProductCategory = string;

export type InterestSource = 'live' | 'sample';

export type GarmentSilhouette =
  | 'oxford-shirt'
  | 'fleece-hoodie'
  | 'merino-jacket'
  | 'jersey-tee'
  | 'tapered-joggers'
  | 'custom-piece';

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  color: string;
  colorTerms: string[];
  colorHex: string;
  price: number;
  currency: 'INR';
  status: 'Coming soon';
  imageUrl?: string;
  silhouette?: GarmentSilhouette;
  fabric: string;
  weight: string;
  fit: string;
  description: string;
  careNote: string;
  sizes: string[];
  keywords: string[];
  isCustom?: boolean;
}

export interface InterestRecord {
  id: string;
  productId: string;
  shopperId: string;
  email?: string;
  sizePreference?: string;
  source: InterestSource;
  createdAt: string;
}

export interface ProductDemandSummary {
  productId: string;
  sku: string;
  name: string;
  category: ProductCategory;
  color: string;
  price: number;
  imageUrl?: string;
  silhouette?: GarmentSilhouette;
  colorHex: string;
  totalUnique: number;
  liveUnique: number;
  sampleUnique: number;
  sharePercent: number;
  isCustom?: boolean;
}

export interface CategoryDemandSummary {
  category: ProductCategory;
  productCount: number;
  totalUnique: number;
  liveUnique: number;
  sampleUnique: number;
  sharePercent: number;
  isCustom?: boolean;
}

export interface DashboardSummary {
  totalUniqueInterests: number;
  totalUniqueShoppers: number;
  liveInterestCount: number;
  sampleInterestCount: number;
  productsWithInterest: number;
  totalCatalogProducts: number;
  leadingProduct: ProductDemandSummary | null;
  leadingCategory: CategoryDemandSummary | null;
  byProduct: ProductDemandSummary[];
  byCategory: CategoryDemandSummary[];
}

export interface CatalogApiResponse {
  currency: 'INR';
  categories: ProductCategory[];
  customCategories: ProductCategory[];
  products: Product[];
}

export interface InterestsApiResponse {
  records: InterestRecord[];
  summary: DashboardSummary;
}

export interface RegisterInterestResult {
  alreadyRegistered: boolean;
  message: string;
  record: InterestRecord;
  summary: DashboardSummary;
  records: InterestRecord[];
}

export interface CreateProductInput {
  name: string;
  category: string;
  color: string;
  colorHex?: string;
  price: number;
  fabric?: string;
  weight?: string;
  fit?: string;
  description?: string;
  careNote?: string;
  imageUrl?: string;
  sizes?: string[];
  keywords?: string[];
}

export interface ParsedSearchConstraints {
  category: ProductCategory | null;
  colors: string[];
  minPrice: number | null;
  maxPrice: number | null;
  priceOperator: 'lt' | 'lte' | 'gt' | 'gte' | null;
  keywords: string[];
  assistantNote: string;
  refinementSuggestion: string | null;
}

export interface AssistantApiResponse {
  query: string;
  parsedConstraints: ParsedSearchConstraints;
  matchedProducts: Product[];
  summaryMessage: string;
  zeroMatchReason: string | null;
  refinementSuggestions: string[];
}
