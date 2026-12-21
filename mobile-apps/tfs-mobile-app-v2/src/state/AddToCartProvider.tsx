import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AlternativeModal } from '@/components/common/AlternativeModal';
import { shouldPromptAlternative } from '@/config/alternatives';
import { fetchAlternative } from '@/lib/queries';
import { branchIdOf, CartItem, useStore } from '@/lib/store';
import type { Product, ProductOption } from '@/lib/types';

type Pending = { product: Product; qty: number; option?: ProductOption; alternative: Product; onDone?: () => void };
type Ctx = { requestAdd: (product: Product, qty: number, option?: ProductOption, onDone?: () => void) => void };

const AddToCartContext = createContext<Ctx | null>(null);

export function toCartItem(product: Product, qty: number, option?: ProductOption): CartItem {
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
  };
}

/**
 * Every "add to cart" goes through requestAdd. When the product qualifies, a forced modal offers a
 * similar product (fetched from the API) first; the item is only added once the user chooses.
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

      const alternative = await fetchAlternative(product, branchIdOf(useStore.getState().branch));
      if (!alternative) return addOriginal(); // nothing to suggest (or the lookup failed): just add it
      setPending({ product, qty, option, alternative, onDone });
    },
    [addItem],
  );

  const finish = (useAlternative: boolean) => {
    if (!pending) return;
    if (useAlternative) {
      const alt = pending.alternative;
      addItem(toCartItem(alt, pending.qty, alt.options[0]));
    } else {
      addItem(toCartItem(pending.product, pending.qty, pending.option));
    }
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
        alternative={pending?.alternative}
        onKeepOriginal={() => finish(false)}
        onUseAlternative={() => finish(true)}
      />
    </AddToCartContext.Provider>
  );
}

export function useAddToCart() {
  const ctx = useContext(AddToCartContext);
  if (!ctx) throw new Error('useAddToCart must be used inside <AddToCartProvider>');
  return ctx;
}
