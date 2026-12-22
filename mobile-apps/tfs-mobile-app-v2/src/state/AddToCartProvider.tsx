import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AlternativeModal } from '@/components/common/AlternativeModal';
import { shouldPromptAlternative } from '@/config/alternatives';
import { fetchAlternatives } from '@/lib/queries';
import { branchIdOf, CartAlternative, CartItem, useStore } from '@/lib/store';
import type { Product, ProductOption } from '@/lib/types';

type Pending = { product: Product; qty: number; option?: ProductOption; alternatives: Product[]; onDone?: () => void };
type Ctx = { requestAdd: (product: Product, qty: number, option?: ProductOption, onDone?: () => void) => void };

const AddToCartContext = createContext<Ctx | null>(null);

export function toCartAlternative(alt: Product): CartAlternative {
  const opt = alt.options[0];
  return {
    id: alt.id,
    variantId: opt?.id,
    name: alt.name,
    variantName: opt?.name,
    price: opt?.price ?? alt.price,
    image: opt?.image ?? alt.image ?? '',
    sku: opt?.sku ?? alt.sku,
  };
}

export function toCartItem(product: Product, qty: number, option?: ProductOption, alternative?: Product): CartItem {
  return {
    id: product.id,
    variantId: option?.id,
    name: product.name,
    variantName: option?.name,
    price: option?.price ?? product.price,
    originalPrice: option?.originalPrice ?? product.originalPrice,
    image: option?.image ?? product.image ?? '',
    quantity: qty,
    sku: option?.sku ?? product.sku,
    alternative: alternative ? toCartAlternative(alternative) : undefined,
  };
}

/**
 * Every "add to cart" goes through requestAdd. When the product qualifies, a forced modal asks the
 * customer to pick a back-up alternative (fetched from the API) first. The ORIGINAL item is what goes
 * in the cart; the alternative is stored on it and is only delivered if the original has run out when
 * the order is packed. Cancelling adds nothing.
 */
export function AddToCartProvider({ children }: { children: React.ReactNode }) {
  const addItem = useStore((s) => s.addItem);
  const [pending, setPending] = useState<Pending | null>(null);

  const requestAdd = useCallback<Ctx['requestAdd']>(
    async (product, qty, option, onDone) => {
      const addOriginal = () => {
        addItem(toCartItem(product, qty, option));
        onDone?.();
      };
      if (!shouldPromptAlternative(product)) return addOriginal();

      const alternatives = await fetchAlternatives(product, branchIdOf(useStore.getState().branch));
      if (alternatives.length === 0) return addOriginal(); // nothing to suggest (or the lookup failed): just add it
      setPending({ product, qty, option, alternatives, onDone });
    },
    [addItem],
  );

  const confirm = (alternative: Product) => {
    if (!pending) return;
    addItem(toCartItem(pending.product, pending.qty, pending.option, alternative));
    pending.onDone?.();
    setPending(null);
  };

  const value = useMemo(() => ({ requestAdd }), [requestAdd]);
  return (
    <AddToCartContext.Provider value={value}>
      {children}
      <AlternativeModal
        visible={!!pending}
        original={pending?.product}
        alternatives={pending?.alternatives ?? []}
        onConfirm={confirm}
        onCancel={() => setPending(null)}
      />
    </AddToCartContext.Provider>
  );
}

export function useAddToCart() {
  const ctx = useContext(AddToCartContext);
  if (!ctx) throw new Error('useAddToCart must be used inside <AddToCartProvider>');
  return ctx;
}