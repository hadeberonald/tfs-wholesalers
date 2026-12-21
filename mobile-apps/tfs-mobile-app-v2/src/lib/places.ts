import type { DeliveryAddress } from '@/lib/store';

/**
 * Google Places / Geocoding over plain HTTPS (no native maps SDK needed).
 * Enable these APIs for the key in Google Cloud: Places API, Geocoding API, Maps Static API.
 * The key lives in .env as EXPO_PUBLIC_GOOGLE_MAPS_KEY (it ships inside the app bundle, so restrict
 * it to those APIs and to the app's bundle id / package name in Google Cloud).
 */
const KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY;
const BASE = 'https://maps.googleapis.com/maps/api';

export const placesConfigured = !!KEY;

export type Prediction = { placeId: string; primary: string; secondary: string };
/** The address parts Google gives us; fees/zone are added by the caller from the branch settings. */
export type ParsedPlace = Pick<
  DeliveryAddress,
  'name' | 'street' | 'city' | 'province' | 'postalCode' | 'country' | 'lat' | 'lng' | 'formattedAddress'
>;

async function call(path: string, params: Record<string, string | undefined>): Promise<any> {
  if (!KEY) throw new Error('Address search is not set up yet (missing EXPO_PUBLIC_GOOGLE_MAPS_KEY).');
  const qs = Object.entries({ ...params, key: KEY })
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`)
    .join('&');
  const res = await fetch(`${BASE}${path}?${qs}`);
  const data = await res.json();
  if (data.status && data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
    throw new Error(data.error_message || `Google ${data.status}`);
  }
  return data;
}

export async function autocompleteAddress(
  input: string,
  opts: { sessionToken: string; near?: { lat: number; lng: number }; country?: string },
): Promise<Prediction[]> {
  const data = await call('/place/autocomplete/json', {
    input,
    types: 'address',
    components: `country:${opts.country ?? 'za'}`,
    sessiontoken: opts.sessionToken,
    // Soft bias towards the customer's branch area (not a hard restriction).
    location: opts.near ? `${opts.near.lat},${opts.near.lng}` : undefined,
    radius: opts.near ? '60000' : undefined,
  });
  return (data.predictions ?? []).map((p: any) => ({
    placeId: p.place_id,
    primary: p.structured_formatting?.main_text ?? p.description,
    secondary: p.structured_formatting?.secondary_text ?? '',
  }));
}

export async function placeDetails(placeId: string, sessionToken: string): Promise<ParsedPlace> {
  const data = await call('/place/details/json', {
    place_id: placeId,
    fields: 'address_component,formatted_address,geometry',
    sessiontoken: sessionToken,
  });
  if (!data.result) throw new Error('We could not load that address.');
  return parseResult(data.result);
}

export async function reverseGeocode(lat: number, lng: number): Promise<ParsedPlace> {
  const data = await call('/geocode/json', { latlng: `${lat},${lng}` });
  const first = data.results?.[0];
  if (!first) throw new Error('We could not find an address at your location.');
  return parseResult(first, { lat, lng });
}

export function staticMapUrl(lat: number, lng: number, width = 600, height = 260): string | null {
  if (!KEY) return null;
  return `${BASE}/staticmap?center=${lat},${lng}&zoom=16&size=${width}x${height}&scale=2&markers=color:0xff5400%7C${lat},${lng}&key=${KEY}`;
}

function parseResult(result: any, fallback?: { lat: number; lng: number }): ParsedPlace {
  const comp = (type: string) => (result.address_components ?? []).find((c: any) => c.types?.includes(type))?.long_name ?? '';
  const street = [comp('street_number'), comp('route')].filter(Boolean).join(' ');
  const loc = result.geometry?.location;
  return {
    name: street || result.formatted_address,
    street: street || result.formatted_address,
    city: comp('locality') || comp('sublocality') || comp('postal_town') || comp('administrative_area_level_2'),
    province: comp('administrative_area_level_1'),
    postalCode: comp('postal_code'),
    country: comp('country') || 'South Africa',
    lat: loc?.lat ?? fallback?.lat ?? 0,
    lng: loc?.lng ?? fallback?.lng ?? 0,
    formattedAddress: result.formatted_address,
  };
}

export function newSessionToken() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
