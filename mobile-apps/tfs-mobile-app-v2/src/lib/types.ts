/* ------------------------------------------------------------------ */
/* Backend (API) shapes: only the fields the app reads.                */
/* ------------------------------------------------------------------ */

export interface ApiVariant {
  _id: string;
  name: string;
  sku?: string;
  price?: number;
  specialPrice?: number;
  stockLevel?: number;
  images?: string[];
  active?: boolean;
}

export interface ApiProduct {
  _id: string;
  name: string;
  slug?: string;
  description?: string;
  price: number;
  specialPrice?: number;
  compareAtPrice?: number;
  images?: string[];
  stockLevel?: number;
  lowStockThreshold?: number;
  onSpecial?: boolean;
  featured?: boolean;
  active?: boolean;
  hasVariants?: boolean;
  variants?: ApiVariant[];
  categories?: string[];
  sku?: string;
  unit?: string;
  unitQuantity?: number;
}

export interface ApiCategory {
  _id: string;
  name: string;
  slug: string;
  image?: string;
  icon?: string;
  order?: number;
  listed?: boolean;
  featured?: boolean;
  parentId?: string | null;
}

export type ApiSpecialType =
  | 'percentage_off'
  | 'amount_off'
  | 'fixed_price'
  | 'multibuy'
  | 'buy_x_get_y'
  | 'bundle'
  | 'conditional_add_on_price';

export interface ApiSpecial {
  _id: string;
  name: string;
  description?: string;
  type: ApiSpecialType;
  badgeText?: string;
  conditions: {
    discountPercentage?: number;
    maximumDiscount?: number;
    discountAmount?: number;
    newPrice?: number;
  };
  active?: boolean;
  startDate?: string;
  endDate?: string;
  variantId?: string;
  /** Enriched by GET /api/specials; null when out of stock / inactive. */
  product?: ApiProduct | null;
}

/* ------------------------------------------------------------------ */
/* App shapes: what the UI renders.                                    */
/* ------------------------------------------------------------------ */

export interface ProductOption {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  stock: number;
  image?: string;
  sku?: string;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  /** Price the customer pays (special price already applied when there is one). */
  price: number;
  /** Struck-through "was" price, only when price is a special price. */
  originalPrice?: number;
  image?: string;
  stock: number;
  sku?: string;
  /** e.g. "500 g" - shown in the pill for products without variants. */
  unitLabel?: string;
  categories: string[];
  /** Purchasable variants (empty for simple products). */
  options: ProductOption[];
  /** Option to preselect (a special that targets one variant). */
  preselectOptionId?: string;
  /** Transparent photo for the coloured Top Picks card. Always wins over option/product images on that card. */
  heroImage?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  image?: string;
}

/** A "Top pick": a product plus the transparent photo uploaded for it in the dashboard. */
export interface ApiTopPick {
  _id: string;
  /** Transparent PNG/WebP shown on the coloured card. */
  image?: string;
  order?: number;
  product?: ApiProduct | null;
}

/** One of the three fixed home-screen mosaic tiles; the dashboard only controls its image. */
export interface ApiMosaicTile {
  key: string;
  image?: string;
}

/** A tile in the home-screen strip, managed in the dashboard's "App Categories" section. */
export interface ApiAppCategory {
  _id: string;
  label: string;
  image?: string;
  /** Optional link to a real category; the API also inlines it as `category`. */
  categoryId?: string | null;
  category?: { _id: string; name: string; slug?: string } | null;
  order?: number;
}

export interface AppCategory {
  id: string;
  /** One or two words, shown under the image. */
  label: string;
  /** Square image. */
  image?: string;
  /** Real category this tile opens in the Shop. Undefined = opens the Shop overview. */
  categoryId?: string;
  categoryName?: string;
}