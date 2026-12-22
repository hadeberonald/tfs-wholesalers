import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import api from './api';
import { FEATURED_LIMIT } from './constants';
import { mapAppCategory, mapCategory, mapProduct, mapSpecials, mapTopPick, resolveImageUrl } from './mappers';
import { branchIdOf, useStore } from './store';
import type { ApiAppCategory, ApiMosaicTile, ApiTopPick, ApiCategory, ApiProduct, ApiSpecial, AppCategory, Category, Product } from './types';

export function useBranchId() {
  return useStore((s) => branchIdOf(s.branch));
}

const MINUTE = 60 * 1000;

async function getProducts(params: Record<string, string | number | undefined>) {
  const { data } = await api.get('/api/products', { params });
  return {
    products: ((data?.products ?? []) as ApiProduct[]).map(mapProduct),
    total: (data?.total ?? 0) as number,
    page: (data?.page ?? 1) as number,
    totalPages: (data?.totalPages ?? 1) as number,
  };
}

/** Every active category of the branch, in admin order (drives the Shop overview). */
export function useAllCategories() {
  const branchId = useBranchId();
  return useQuery<Category[]>({
    queryKey: ['categories', 'all', branchId],
    enabled: !!branchId,
    staleTime: 5 * MINUTE,
    queryFn: async () => {
      const { data } = await api.get('/api/categories', { params: { branchId } });
      return ((data?.categories ?? []) as ApiCategory[]).map(mapCategory);
    },
  });
}

/** Tiles for the home-screen strip: square image + a one/two-word label, managed under "App Categories" in the dashboard. */
export function useAppCategories() {
  const branchId = useBranchId();
  return useQuery<AppCategory[]>({
    queryKey: ['app-categories', branchId],
    enabled: !!branchId,
    staleTime: 5 * MINUTE,
    queryFn: async () => {
      const { data } = await api.get('/api/app-categories', { params: { branchId } });
      return ((data?.appCategories ?? []) as ApiAppCategory[]).map(mapAppCategory);
    },
  });
}

/**
 * Dashboard-managed images for the three fixed mosaic tiles, keyed by tile id
 * ('butchery' | 'produce' | 'deli'). Missing/failed => the bundled placeholder photo is used.
 */
export function useMosaicImages() {
  const branchId = useBranchId();
  return useQuery<Record<string, string>>({
    queryKey: ['category-mosaic', branchId],
    enabled: !!branchId,
    staleTime: 5 * MINUTE,
    retry: 1,
    queryFn: async () => {
      const { data } = await api.get('/api/category-mosaic', { params: { branchId } });
      const out: Record<string, string> = {};
      for (const t of (data?.tiles ?? []) as ApiMosaicTile[]) {
        const url = resolveImageUrl(t.image);
        if (url) out[t.key] = url;
      }
      return out;
    },
  });
}

/**
 * "Top picks for you" (max 15): products chosen under Top Picks in the dashboard, each with its own
 * transparent photo for the coloured cards. Out-of-stock/inactive picks are dropped server-side.
 */
export function useTopPicks() {
  const branchId = useBranchId();
  return useQuery<Product[]>({
    queryKey: ['top-picks', branchId],
    enabled: !!branchId,
    staleTime: 2 * MINUTE,
    queryFn: async () => {
      const { data } = await api.get('/api/top-picks', { params: { branchId } });
      return ((data?.topPicks ?? []) as ApiTopPick[])
        .map(mapTopPick)
        .filter((p): p is Product => !!p && !!p.heroImage)
        .slice(0, FEATURED_LIMIT);
    },
  });
}

/** The home-screen specials banner image managed under Hero Banners > App Banner ('' = use the bundled default). */
export function useAppBanner() {
  const branchId = useBranchId();
  return useQuery<string>({
    queryKey: ['app-banner', branchId],
    enabled: !!branchId,
    staleTime: 5 * MINUTE,
    retry: 1,
    queryFn: async () => {
      const { data } = await api.get('/api/app-banner', { params: { branchId } });
      return resolveImageUrl(data?.image) ?? '';
    },
  });
}

/** Every current special that resolves to a purchasable product. */
export function useSpecials() {
  const branchId = useBranchId();
  return useQuery<Product[]>({
    queryKey: ['specials', branchId],
    enabled: !!branchId,
    staleTime: 2 * MINUTE,
    queryFn: async () => {
      const { data } = await api.get('/api/specials', { params: { branchId } });
      return mapSpecials((data?.specials ?? []) as ApiSpecial[]);
    },
  });
}

/** "You may also like": a random sample for variety. Cached so it doesn't reshuffle on every render. */
export function useMoreProducts(limit = 6) {
  const branchId = useBranchId();
  return useQuery<Product[]>({
    queryKey: ['products', 'more', branchId, limit],
    enabled: !!branchId,
    staleTime: 10 * MINUTE,
    queryFn: async () => (await getProducts({ branchId, sort: 'random', limit })).products,
  });
}

/** First few products of one category (shop overview). */
export function useCategoryPreview(categoryId: string, limit = 4) {
  const branchId = useBranchId();
  return useQuery({
    queryKey: ['products', 'category-preview', branchId, categoryId, limit],
    enabled: !!branchId,
    staleTime: 2 * MINUTE,
    queryFn: () => getProducts({ branchId, category: categoryId, limit }),
  });
}

/** All products of one category, paginated. */
export function useCategoryProducts(categoryId: string, pageSize = 20) {
  const branchId = useBranchId();
  return useInfiniteQuery({
    queryKey: ['products', 'category', branchId, categoryId, pageSize],
    enabled: !!branchId,
    staleTime: 2 * MINUTE,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => getProducts({ branchId, category: categoryId, page: pageParam, limit: pageSize }),
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
  });
}

/** Up to 3 similar in-stock products for the "pick an alternative" prompt. Never throws; [] when none. */
export async function fetchAlternatives(product: Product, branchId?: string): Promise<Product[]> {
  if (!branchId) return [];
  try {
    const { products } = await getProducts({
      branchId,
      category: product.categories[0],
      excludeId: product.id,
      sort: 'random',
      limit: 4,
    });
    return products.filter((p) => p.id !== product.id).slice(0, 3);
  } catch {
    return [];
  }
}