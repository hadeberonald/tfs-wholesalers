/**
 * Which home-screen icon each branch uses. Keys must match the icon names configured for the
 * @howincodes/expo-dynamic-app-icon plugin in app.json. null = the default (primary) icon.
 *
 * Branch coordinates and radius come live from /api/mobile/branches/nearest; only the
 * slug -> icon mapping lives in app code.
 */
export type IconKey = 'dundee' | 'vryheid' | 'ladysmith' | null;

export const DEFAULT_ICON_KEY: IconKey = null;

const ICON_KEY_BY_SLUG: Record<string, IconKey> = {
  wholesalers: null, // TODO: confirm against the Mongo document - treated as the default/neutral branch
  dundee: 'dundee',
  vryheid: 'vryheid',
  ladysmith: 'ladysmith', // TODO: confirm this slug matches the Mongo document exactly
};

export function getIconKeyForBranchSlug(slug?: string | null): IconKey {
  if (!slug) return DEFAULT_ICON_KEY;
  return ICON_KEY_BY_SLUG[slug] ?? DEFAULT_ICON_KEY;
}
