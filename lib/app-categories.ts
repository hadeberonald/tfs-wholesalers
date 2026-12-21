// lib/app-categories.ts
// Shared label rules for app categories. Kept out of the route files because Next.js
// only allows HTTP-method exports (GET, POST, ...) from a route.ts.

export const MAX_LABEL_WORDS = 2;
export const MAX_LABEL_CHARS = 24;

export const LABEL_ERROR = `Label must be 1-${MAX_LABEL_WORDS} words (max ${MAX_LABEL_CHARS} characters)`;

/** Trim + collapse spaces. Returns null when empty, more than 2 words, or too long. */
export function cleanLabel(raw: unknown): string | null {
  const v = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!v || v.length > MAX_LABEL_CHARS || v.split(' ').length > MAX_LABEL_WORDS) return null;
  return v;
}