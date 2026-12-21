import {
  getAppIcon,
  isIconError,
  isSupported,
  setAppIcon,
} from '@howincodes/expo-dynamic-app-icon';
import type { IconKey } from '@/tenant/branchIcons';

/**
 * The ONLY place that touches the native icon API.
 *  - no-op where it can't work (Expo Go, web, a build without the plugin)
 *  - skips the native call when the icon is already right (iOS shows an alert on every change)
 *  - calls are serialised so two switches never race each other
 *  - never throws: a wrong icon is cosmetic, never a reason to break the app
 *
 * Android: the change is applied when the user leaves the app (the library's default `background`
 * mode), so it never kills the app while they are using it. iOS: the system shows its own
 * "You have changed the icon" alert.
 */
let queue: Promise<unknown> = Promise.resolve();

export function switchAppIcon(iconKey: IconKey): Promise<boolean> {
  const run = queue.then(() => doSwitch(iconKey));
  queue = run.catch(() => undefined);
  return run;
}

async function doSwitch(iconKey: IconKey): Promise<boolean> {
  try {
    if (!isSupported()) {
      console.log('[ICON] Not supported here (Expo Go / web / no native setup). Would set:', iconKey ?? 'default');
      return false;
    }
    if ((await getCurrentAppIcon()) === iconKey) return true;
    console.log('[ICON] Switching to', iconKey ?? 'default');
    await setAppIcon(iconKey as any, { apply: 'background' });
    return true;
  } catch (err) {
    // e.g. iOS APP_NOT_ACTIVE, or ICON_CHANGE_IN_PROGRESS: try again on the next branch check.
    console.warn('[ICON] Failed to switch icon:', isIconError(err) ? err.code : err);
    return false;
  }
}

/** Currently shown icon in the same shape as IconKey (null = default). Never throws. */
export async function getCurrentAppIcon(): Promise<IconKey> {
  try {
    if (!isSupported()) return null;
    const current = await getAppIcon();
    return !current || current === 'DEFAULT' ? null : (current as IconKey);
  } catch {
    return null;
  }
}
