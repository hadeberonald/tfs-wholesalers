import api from '@/lib/api';
import { branchIdOf, CartItem, DeliveryAddress, Branch } from '@/lib/store';

/**
 * Checkout API calls, in one file.
 *
 * KNOWN (from the shared backend code):
 *   POST /api/payment/initialize  { orderId, email, authorizationCode? }
 *   GET  /api/orders/:id          -> { order }   (paymentStatus, status, total, paymentReference...)
 *
 * ASSUMED (not shared yet - adjust here if your routes differ):
 *   POST /api/orders              -> creates the order, returns { order: { _id } } (or { orderId })
 *   POST /api/payment/verify      { reference, orderId }   (best effort; the order poll is what decides)
 */

export type DeliveryMethod = 'delivery' | 'collection';
export type Contact = { name: string; email: string; phone: string };

export function apiErrorMessage(err: any, fallback = 'Something went wrong. Please try again.'): string {
  return err?.response?.data?.error || err?.response?.data?.message || (err?.code === 'ECONNABORTED' ? 'The request timed out.' : err?.message) || fallback;
}

export type CreateOrderInput = {
  branch: Branch;
  items: CartItem[];
  method: DeliveryMethod;
  address: DeliveryAddress | null;
  contact: Contact;
  notes?: string;
};

export async function createOrder(input: CreateOrderInput): Promise<{ orderId: string; total?: number }> {
  const { branch, items, method, address, contact, notes } = input;
  const subtotal = items.reduce((n, i) => n + i.price * i.quantity, 0);
  const deliveryFee = method === 'delivery' ? address?.deliveryFee ?? 0 : 0;

  const { data } = await api.post('/api/orders', {
    branchId: branchIdOf(branch),
    source: 'mobile',
    items: items.map((i) => ({
      productId: i.id,
      variantId: i.variantId,
      name: i.name,
      variantName: i.variantName,
      sku: i.sku,
      price: i.price,
      quantity: i.quantity,
      image: i.image,
    })),
    deliveryMethod: method,
    deliveryAddress: method === 'delivery' ? address : undefined,
    deliveryFee,
    subtotal,
    total: subtotal + deliveryFee, // informational: the server prices the order itself
    customer: contact,
    notes: notes || undefined,
  });

  const orderId = data?.order?._id ?? data?.order?.id ?? data?.orderId ?? data?.id;
  if (!orderId) throw new Error('The order could not be created.');
  return { orderId: String(orderId), total: data?.order?.total };
}

export type PaymentInit =
  | { charged: true; reference: string }
  | { charged: false; reference: string; authorizationUrl: string; accessCode?: string };

export async function initializePayment(orderId: string, email: string): Promise<PaymentInit> {
  const { data } = await api.post('/api/payment/initialize', { orderId, email });
  if (data.charged) return { charged: true, reference: data.reference };
  if (!data.authorization_url) throw new Error('Payment could not be started.');
  return { charged: false, reference: data.reference, authorizationUrl: data.authorization_url, accessCode: data.access_code };
}

export async function verifyPayment(reference: string, orderId: string): Promise<void> {
  try {
    await api.post('/api/payment/verify', { reference, orderId });
  } catch {
    // The webhook / order poll settles the order either way.
  }
}

export type OrderSummary = {
  _id: string;
  orderNumber?: string;
  status?: string;
  paymentStatus?: string;
  total?: number;
  deliveryFee?: number;
  deliveryMethod?: string;
  deliveryAddress?: { formattedAddress?: string };
  items?: { name: string; variantName?: string; quantity: number; price: number }[];
};

export async function fetchOrder(orderId: string): Promise<OrderSummary> {
  const { data } = await api.get(`/api/orders/${orderId}`);
  return data.order;
}

export type PaymentOutcome = 'paid' | 'failed' | 'timeout';

/** Poll the order until the server (webhook/verify) marks it paid. */
export async function waitForPayment(
  orderId: string,
  opts: { timeoutMs?: number; intervalMs?: number; isCancelled?: () => boolean } = {},
): Promise<PaymentOutcome> {
  const { timeoutMs = 45000, intervalMs = 2000, isCancelled } = opts;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (isCancelled?.()) return 'timeout';
    try {
      const order = await fetchOrder(orderId);
      if (order.paymentStatus === 'paid') return 'paid';
      if (order.status === 'cancelled' || order.paymentStatus === 'failed') return 'failed';
    } catch {
      // transient network error: keep polling until the deadline
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return 'timeout';
}
