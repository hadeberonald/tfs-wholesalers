import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { Product } from '@/data/mock';

export type CartLine = { key: string; product: Product; option?: string; quantity: number };

type CartContextValue = {
  lines: CartLine[];
  count: number;
  total: number;
  add: (product: Product, quantity: number, option?: string) => void;
  remove: (key: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

/** In-memory cart. Swap the internals for the backend later; the shape can stay. */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);

  const add = useCallback((product: Product, quantity: number, option?: string) => {
    const key = `${product.id}:${option ?? ''}`;
    setLines((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) return prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + quantity } : l));
      return [...prev, { key, product, option, quantity }];
    });
  }, []);
  const remove = useCallback((key: string) => setLines((p) => p.filter((l) => l.key !== key)), []);
  const clear = useCallback(() => setLines([]), []);

  const value = useMemo(
    () => ({
      lines,
      add,
      remove,
      clear,
      count: lines.reduce((n, l) => n + l.quantity, 0),
      total: lines.reduce((n, l) => n + l.quantity * l.product.price, 0),
    }),
    [lines, add, remove, clear],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
