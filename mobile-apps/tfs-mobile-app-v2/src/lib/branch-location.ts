import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '@/lib/api';
import type { Branch } from '@/lib/store';
import { DEFAULT_RADIUS_KM } from '@/lib/constants';

export type BranchLocationErrorCode = 'PERMISSION_DENIED' | 'LOCATION_UNAVAILABLE' | 'NO_BRANCHES' | 'NETWORK_ERROR';

export class BranchLocationError extends Error {
  code: BranchLocationErrorCode;
  constructor(code: BranchLocationErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

const CACHED_SLUG_KEY = 'selectedBranch';
const CACHED_AT_KEY = 'selectedBranchCachedAt';

/**
 * Foreground location -> GET /api/mobile/branches/nearest. The server always assigns the nearest
 * active branch; radiusKm only drives the advisory `withinRadius` flag (not used by the UI yet).
 */
export async function locateNearestBranch(
  opts: { radiusKm?: number; /** false = never show the permission prompt (background re-checks) */ prompt?: boolean } = {},
): Promise<Branch> {
  const { radiusKm = DEFAULT_RADIUS_KM, prompt = true } = opts;
  const { status } = prompt
    ? await Location.requestForegroundPermissionsAsync()
    : await Location.getForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new BranchLocationError('PERMISSION_DENIED', 'Location permission was not granted.');
  }

  let position;
  try {
    // High, not Balanced: Balanced can return a stale fix on some Android devices.
    position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  } catch {
    throw new BranchLocationError('LOCATION_UNAVAILABLE', 'Could not determine your location.');
  }

  const { latitude, longitude } = position.coords;

  let data: any;
  try {
    const response = await api.get('/api/mobile/branches/nearest', { params: { lat: latitude, lng: longitude, radiusKm } });
    data = response.data;
  } catch (err: any) {
    if (err?.response?.status === 404) throw new BranchLocationError('NO_BRANCHES', 'No branches with a location were found.');
    throw new BranchLocationError('NETWORK_ERROR', 'Could not reach the server.');
  }

  if (!data?.success || !data?.branch) {
    throw new BranchLocationError('NO_BRANCHES', 'No branches with a location were found.');
  }

  const branch: Branch = data.branch;
  await AsyncStorage.setItem(CACHED_SLUG_KEY, branch.slug);
  await AsyncStorage.setItem(CACHED_AT_KEY, String(Date.now()));
  return branch;
}
