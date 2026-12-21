import type { Product } from '@/lib/types';

/**
 * Alternative-product prompt gate.
 * TODO: only prompt for products that qualify (the "less than 50" rule). Products now carry `stock`,
 * so this can become `product.stock < ALTERNATIVE_PROMPT_THRESHOLD` once that is confirmed.
 * For testing, the prompt is enabled for EVERY product card.
 */
export const ALTERNATIVE_PROMPT_THRESHOLD = 50;

export function shouldPromptAlternative(_product: Product): boolean {
  return true; // TEST ONLY: replace with the real rule once the backend is wired.
}
