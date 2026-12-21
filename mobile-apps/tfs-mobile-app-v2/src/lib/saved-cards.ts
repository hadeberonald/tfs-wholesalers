import api from '@/lib/api';

/**
 * Saved cards = Paystack "authorizations" kept by the backend after a customer pays with a card.
 * The app never sees card numbers: it lists masked cards and passes the chosen authorization code to
 * POST /api/payment/initialize, which charges it server-side.
 *
 * ASSUMED (not yet confirmed against the backend - adjust here only):
 *   GET    /api/payment/saved-cards?userId=...   -> { cards: [...] } (or authorizations / paymentMethods)
 *   DELETE /api/payment/saved-cards/:id
 * Until those exist the list is simply empty and checkout keeps working with a new card.
 */
export interface SavedCard {
  id: string;
  authorizationCode: string;
  brand: string;
  last4: string;
  expMonth: string;
  expYear: string;
  bank?: string;
}

function normalise(raw: any): SavedCard | null {
  const code = raw?.authorizationCode ?? raw?.authorization_code ?? raw?.code;
  const last4 = raw?.last4 ?? raw?.lastFour;
  if (!code || !last4) return null;
  return {
    id: String(raw?._id ?? raw?.id ?? code),
    authorizationCode: String(code),
    brand: String(raw?.brand ?? raw?.cardType ?? raw?.card_type ?? 'card').trim().toLowerCase(),
    last4: String(last4),
    expMonth: String(raw?.expMonth ?? raw?.exp_month ?? ''),
    expYear: String(raw?.expYear ?? raw?.exp_year ?? ''),
    bank: raw?.bank || undefined,
  };
}

export async function fetchSavedCards(userId: string): Promise<SavedCard[]> {
  try {
    const res = await api.get('/api/payment/saved-cards', { params: { userId } });
    const list = res.data?.cards ?? res.data?.authorizations ?? res.data?.paymentMethods ?? [];
    return (Array.isArray(list) ? list : []).map(normalise).filter((c): c is SavedCard => !!c);
  } catch {
    return [];
  }
}

export async function deleteSavedCard(id: string): Promise<void> {
  await api.delete(`/api/payment/saved-cards/${encodeURIComponent(id)}`);
}

export function cardBrandLabel(brand: string) {
  const b = brand.toLowerCase();
  if (b.includes('visa')) return 'Visa';
  if (b.includes('master')) return 'Mastercard';
  if (b.includes('verve')) return 'Verve';
  if (b.includes('amex') || b.includes('american')) return 'Amex';
  return brand ? brand.charAt(0).toUpperCase() + brand.slice(1) : 'Card';
}
