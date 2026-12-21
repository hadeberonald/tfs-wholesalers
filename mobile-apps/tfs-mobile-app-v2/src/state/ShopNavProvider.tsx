import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';

/** What the Shop tab is showing. Anything but 'all' is a filtered view. */
export type ShopFilter =
  | { type: 'all' }
  | { type: 'specials'; from?: 'home' | 'shop' }
  | { type: 'category'; categoryId: string; categoryName: string; from?: 'home' | 'shop' };

type Ctx = {
  filter: ShopFilter;
  /** Show the Shop tab with a given view (overview, specials or one category). */
  openShop: (filter: ShopFilter) => void;
  /** Reset to the overview (used when the Shop tab itself is pressed). */
  resetShop: () => void;
  /** Back arrow behaviour for the Shop screen. */
  goBack: () => void;
  goHome: () => void;
};

const ShopNavContext = createContext<Ctx | null>(null);

export function ShopNavProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [filter, setFilter] = useState<ShopFilter>({ type: 'all' });

  const openShop = useCallback(
    (f: ShopFilter) => {
      setFilter(f);
      router.navigate('/shop');
    },
    [router],
  );
  const resetShop = useCallback(() => setFilter({ type: 'all' }), []);
  const goHome = useCallback(() => router.navigate('/'), [router]);
  const goBack = useCallback(() => {
    // Came from the shop overview: go back to it. Otherwise go home.
    if (filter.type !== 'all' && filter.from === 'shop') {
      setFilter({ type: 'all' });
    } else {
      setFilter({ type: 'all' });
      router.navigate('/');
    }
  }, [filter, router]);

  const value = useMemo(() => ({ filter, openShop, resetShop, goBack, goHome }), [filter, openShop, resetShop, goBack, goHome]);
  return <ShopNavContext.Provider value={value}>{children}</ShopNavContext.Provider>;
}

export function useShopNav() {
  const ctx = useContext(ShopNavContext);
  if (!ctx) throw new Error('useShopNav must be used inside <ShopNavProvider>');
  return ctx;
}
