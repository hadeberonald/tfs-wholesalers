import type { Branch } from '@/lib/store';

const EARTH_RADIUS_KM = 6371;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in km. */
export function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export type DeliveryQuote = { fee: number; distance: number; outsideZone: boolean };

/**
 * Tiered delivery pricing from the branch settings: within localRadius -> local, within
 * mediumRadius -> medium, within farRadius -> far, otherwise outside the delivery zone.
 * A branch without a store location or pricing can't be quoted: fee 0, treated as in-zone
 * (the server stays the source of truth for the final total).
 */
export function quoteDelivery(branch: Branch | null, lat: number, lng: number): DeliveryQuote {
  const loc = branch?.settings?.storeLocation;
  const p = branch?.settings?.deliveryPricing;
  if (!loc || !p) return { fee: 0, distance: 0, outsideZone: false };

  const distance = haversineDistanceKm(loc.lat, loc.lng, lat, lng);
  const rounded = Math.round(distance * 10) / 10;
  if (distance <= p.localRadius) return { fee: p.local, distance: rounded, outsideZone: false };
  if (distance <= p.mediumRadius) return { fee: p.medium, distance: rounded, outsideZone: false };
  if (distance <= p.farRadius) return { fee: p.far, distance: rounded, outsideZone: false };
  return { fee: 0, distance: rounded, outsideZone: true };
}
