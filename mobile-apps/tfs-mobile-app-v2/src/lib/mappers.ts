import { API_URL } from './constants';
import type { ApiAppCategory, ApiTopPick, ApiCategory, ApiProduct, ApiSpecial, AppCategory, Category, Product, ProductOption } from './types';

/** Image fields may be absolute URLs or paths relative to the API host. */
export function resolveImageUrl(u?: string | null): string | undefined {
  if (!u || typeof u !== 'string') return undefined;
  const s = u.trim();
  if (!s) return undefined;
  if (/^(https?:)?\/\//i.test(s)) return s.startsWith('//') ? `https:${s}` : s;
  if (s.startsWith('data:')) return s;
  return `${API_URL}${s.startsWith('/') ? '' : '/'}${s}`;
}

const stripHtml = (s?: string) => (s ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

const round2 = (n: number) => Math.round(n * 100) / 100;

function priced(base: number, specialPrice: number | undefined, onSpecial: boolean) {
  if (onSpecial && typeof specialPrice === 'number' && specialPrice > 0 && specialPrice < base) {
    return { price: specialPrice, originalPrice: base };
  }
  return { price: base, originalPrice: undefined as number | undefined };
}

export function mapProduct(p: ApiProduct): Product {
  const threshold = p.lowStockThreshold ?? 0;
  const onSpecial = !!p.onSpecial;

  // Mirror the storefront rule: a variant is purchasable when active and above the stock threshold.
  const visible = p.hasVariants ? (p.variants ?? []).filter((v) => v.active && (v.stockLevel ?? 0) > threshold) : [];

  const options: ProductOption[] = visible.map((v) => {
    const base = typeof v.price === 'number' ? v.price : Number(p.price) || 0;
    const { price, originalPrice } = priced(base, v.specialPrice, onSpecial);
    return {
      id: v._id,
      name: v.name,
      price,
      originalPrice,
      stock: v.stockLevel ?? 0,
      image: resolveImageUrl(v.images?.[0]),
      sku: v.sku,
    };
  });

  const baseProductPrice = Number(p.price) || options[0]?.price || 0;
  const { price, originalPrice } = priced(baseProductPrice, p.specialPrice, onSpecial);

  const unitLabel = [p.unitQuantity, p.unit].filter((x) => x !== undefined && x !== null && x !== '').join(' ').trim();

  return {
    id: String(p._id),
    name: p.name,
    description: stripHtml(p.description),
    price,
    originalPrice,
    image: resolveImageUrl(p.images?.[0] ?? visible[0]?.images?.[0]),
    stock: options.length ? options.reduce((n, o) => n + o.stock, 0) : p.stockLevel ?? 0,
    sku: p.sku,
    unitLabel: unitLabel || undefined,
    categories: (p.categories ?? []).map(String),
    options,
  };
}

export function mapTopPick(t: ApiTopPick): Product | null {
  if (!t.product) return null;
  return { ...mapProduct(t.product), heroImage: resolveImageUrl(t.image) };
}

export function mapAppCategory(c: ApiAppCategory): AppCategory {
  const linked = c.category?._id ?? c.categoryId ?? undefined;
  return {
    id: String(c._id),
    label: c.label,
    image: resolveImageUrl(c.image),
    categoryId: linked ? String(linked) : undefined,
    categoryName: c.category?.name,
  };
}

export function mapCategory(c: ApiCategory): Category {
  // `image` is the artwork for the strip; fall back to `icon` only when it is actually a URL/path.
  const iconIsUrl = typeof c.icon === 'string' && /^(https?:)?\/\/|^\//.test(c.icon);
  return {
    id: String(c._id),
    name: c.name,
    slug: c.slug,
    image: resolveImageUrl(c.image) ?? (iconIsUrl ? resolveImageUrl(c.icon) : undefined),
  };
}

/* ---------------- Specials ---------------- */

/** Price after the three single-product special types. Other types (multibuy, bundles...) are priced by the server. */
function specialPriceFor(price: number, s: ApiSpecial): number | undefined {
  const c = s.conditions ?? {};
  let next: number | undefined;
  switch (s.type) {
    case 'percentage_off': {
      if (!c.discountPercentage) return undefined;
      let discount = (price * c.discountPercentage) / 100;
      if (c.maximumDiscount && c.maximumDiscount > 0) discount = Math.min(discount, c.maximumDiscount);
      next = price - discount;
      break;
    }
    case 'amount_off':
      if (!c.discountAmount) return undefined;
      next = price - c.discountAmount;
      break;
    case 'fixed_price':
      next = c.newPrice;
      break;
    default:
      return undefined;
  }
  return typeof next === 'number' && next > 0 && next < price ? round2(next) : undefined;
}

export function isSpecialCurrent(s: ApiSpecial, now = Date.now()): boolean {
  if (s.active === false) return false;
  if (s.startDate && new Date(s.startDate).getTime() > now) return false;
  if (s.endDate && new Date(s.endDate).getTime() < now) return false;
  return true;
}

/** One card per special; null when the special has no purchasable product or is outside its dates. */
export function mapSpecialToProduct(s: ApiSpecial, now = Date.now()): Product | null {
  if (!s.product || !isSpecialCurrent(s, now)) return null;
  const product = mapProduct(s.product);

  const target = s.variantId ? product.options.find((o) => o.id === s.variantId) : undefined;
  if (target) product.preselectOptionId = target.id;

  if (!product.originalPrice) {
    const sp = specialPriceFor(product.price, s);
    if (sp !== undefined) {
      product.originalPrice = product.price;
      product.price = sp;
    }
  }
  for (const o of product.options) {
    if (o.originalPrice) continue;
    if (s.variantId && o.id !== s.variantId) continue;
    const sp = specialPriceFor(o.price, s);
    if (sp !== undefined) {
      o.originalPrice = o.price;
      o.price = sp;
    }
  }
  return product;
}

export function mapSpecials(specials: ApiSpecial[], now = Date.now()): Product[] {
  const seen = new Set<string>();
  const out: Product[] = [];
  for (const s of specials) {
    const p = mapSpecialToProduct(s, now);
    if (!p || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
  }
  return out;
}