import type { Product, ProductOption } from './types';

/** Id of the synthetic row shown for products that have no variants. Never sent to the cart or the API. */
export const BASE_OPTION_ID = '__base__';

/**
 * What the "Pick options" sheet lists. Products with variants list them; a product without variants
 * lists a single row, the product itself (its unit, e.g. "500 g", or "Standard").
 */
export function pickerOptionsFor(product: Product): ProductOption[] {
  if (product.options.length > 0) return product.options;
  return [
    {
      id: BASE_OPTION_ID,
      name: product.unitLabel ?? 'Standard',
      price: product.price,
      originalPrice: product.originalPrice,
      stock: product.stock,
      sku: product.sku,
    },
  ];
}

/** The synthetic base row means "no variant": strip it before it reaches the cart/details. */
export function realOption(option?: ProductOption): ProductOption | undefined {
  return option && option.id !== BASE_OPTION_ID ? option : undefined;
}