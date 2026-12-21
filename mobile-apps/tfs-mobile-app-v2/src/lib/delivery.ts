import type { Branch, DeliveryAddress } from '@/lib/store';

/**
 * Delivery rules, kept the same as the existing customer app:
 *  - one flat fee for every address inside the delivery zone
 *  - the zone radius comes from the branch (deliveryPricing.farRadius), 15 km if it isn't set
 */
export const FLAT_DELIVERY_FEE = 35;
export const DEFAULT_MAX_RADIUS_KM = 15;
export const DEFAULT_STORE = { lat: -27.763912, lng: 30.798969 };

export type AddressBase = Omit<DeliveryAddress, 'deliveryFee' | 'distance' | 'outsideZone'>;

export function storeLocationOf(branch: Branch | null | undefined) {
  return {
    lat: branch?.settings?.storeLocation?.lat ?? DEFAULT_STORE.lat,
    lng: branch?.settings?.storeLocation?.lng ?? DEFAULT_STORE.lng,
  };
}

export function maxRadiusOf(branch: Branch | null | undefined): number {
  return branch?.settings?.deliveryPricing?.farRadius ?? DEFAULT_MAX_RADIUS_KM;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Adds distance / fee / zone flag for the given branch. */
export function quoteAddress(base: AddressBase, branch: Branch | null | undefined): DeliveryAddress {
  const store = storeLocationOf(branch);
  const distance = parseFloat(haversineKm(store.lat, store.lng, base.lat, base.lng).toFixed(2));
  return { ...base, deliveryFee: FLAT_DELIVERY_FEE, distance, outsideZone: distance > maxRadiusOf(branch) };
}
