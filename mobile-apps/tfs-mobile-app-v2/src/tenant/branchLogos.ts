import type { ImageSourcePropType } from 'react-native';
import { DEFAULT_TENANT } from './tenants';

/**
 * In-app header/splash logo per branch slug (separate from the OS home-screen icon, see branchIcons.ts).
 * require() paths must be static string literals, so this is a lookup map.
 *
 * The files in assets/logos are PLACEHOLDERS generated for v2: drop your real artwork over them
 * (same file names) or point the paths somewhere else. Any slug not listed uses the default logo.
 */
const LOGO_BY_SLUG: Record<string, ImageSourcePropType> = {
  dundee: require('../../assets/logos/tfs-dundee-logo.png'),
  vryheid: require('../../assets/logos/tfs-vryheid-logo.png'),
  ladysmith: require('../../assets/logos/tfs-ladysmith-logo.png'),
};

export function getLogoForBranchSlug(slug?: string | null): ImageSourcePropType {
  if (!slug) return DEFAULT_TENANT.logo;
  return LOGO_BY_SLUG[slug] ?? DEFAULT_TENANT.logo;
}
