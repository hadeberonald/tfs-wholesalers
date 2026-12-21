import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Queues the post-delivery survey (NPS) for the next app open. The survey screen itself isn't ported yet:
 * this only stores / reads the pending request so order-delivered.tsx works as before.
 */
const KEY = 'tfs_pending_delivery_review';

export interface PendingDeliveryReview {
  orderId: string;
  orderNumber: string;
  branchSlug: string;
  deliveredAt: string;
}

export async function setPendingDeliveryReview(review: PendingDeliveryReview): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(review));
}

export async function getPendingDeliveryReview(): Promise<PendingDeliveryReview | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as PendingDeliveryReview) : null;
  } catch {
    return null;
  }
}

export async function clearPendingDeliveryReview(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}
