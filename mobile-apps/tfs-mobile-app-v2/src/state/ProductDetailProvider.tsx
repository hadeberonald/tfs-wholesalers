import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { ProductDetailModal } from '@/components/common/ProductDetailModal';
import type { Product } from '@/lib/types';

type Ctx = {
  /** Open the detail sheet for a product (optionally with a variant already chosen on the card). */
  openProduct: (product: Product, optionId?: string) => void;
};

const ProductDetailContext = createContext<Ctx | null>(null);

export function ProductDetailProvider({ children }: { children: React.ReactNode }) {
  // Keep the last product while the sheet slides away so it can animate out.
  const [open, setOpen] = useState<{ product: Product; optionId?: string; visible: boolean } | null>(null);
  const openProduct = useCallback<Ctx['openProduct']>((product, optionId) => setOpen({ product, optionId, visible: true }), []);
  const value = useMemo(() => ({ openProduct }), [openProduct]);
  return (
    <ProductDetailContext.Provider value={value}>
      {children}
      <ProductDetailModal
        key={open?.product.id ?? 'none'}
        visible={!!open?.visible}
        product={open?.product}
        initialOptionId={open?.optionId}
        onClose={() => setOpen((o) => (o ? { ...o, visible: false } : o))}
      />
    </ProductDetailContext.Provider>
  );
}

export function useProductDetail() {
  const ctx = useContext(ProductDetailContext);
  if (!ctx) throw new Error('useProductDetail must be used inside <ProductDetailProvider>');
  return ctx;
}
