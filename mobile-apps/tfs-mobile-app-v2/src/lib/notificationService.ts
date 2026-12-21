/**
 * Push notifications are not ported to v2 yet. Login calls this after sign-in, so it exists as a no-op.
 * TODO: register the device token with the backend and unregister it on logout.
 */
export async function linkPushTokenAfterLogin(_userId: string): Promise<void> {
  return;
}
