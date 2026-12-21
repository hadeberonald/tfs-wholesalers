import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BranchLocationError, locateNearestBranch } from '@/lib/branch-location';
import { useStoreHydrated } from '@/lib/hydration';
import { useStore } from '@/lib/store';
import { useTenant } from '@/tenant/TenantProvider';
import { type } from '@/theme/typography';
import { BranchSync } from './BranchSync';

/**
 * Renders children only once a branch is known. The branch is ALWAYS chosen from the device's
 * location (there is deliberately no manual picker); a persisted branch from a previous launch
 * lets the app open straight away, and BranchSync re-checks the location in the background.
 */
export function BranchGate({ children }: { children: React.ReactNode }) {
  const hydrated = useStoreHydrated();
  const branch = useStore((s) => s.branch);
  if (!hydrated) return <Shell><ActivityIndicator /></Shell>;
  if (!branch) return <BranchLocate />;
  return (
    <>
      <BranchSync />
      {children}
    </>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { theme } = useTenant();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.shell, { backgroundColor: theme.background, paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]}>
      {children}
    </View>
  );
}

const MESSAGES: Record<string, string> = {
  PERMISSION_DENIED:
    'TFS needs your location to find your nearest branch and show the right products. Turn location on for TFS in your settings, then come back.',
  LOCATION_UNAVAILABLE: "We couldn't get your location. Make sure location services are on and try again.",
  NO_BRANCHES: 'No branches are available right now. Please try again shortly.',
  NETWORK_ERROR: "We couldn't reach the server. Check your connection and try again.",
};

function BranchLocate() {
  const { tenant, theme } = useTenant();
  const setBranch = useStore((s) => s.setBranch);
  const [failed, setFailed] = useState<string | null>(null);
  const running = useRef(false);

  const locate = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setFailed(null);
    try {
      setBranch(await locateNearestBranch());
    } catch (err) {
      setFailed(err instanceof BranchLocationError ? err.code : 'LOCATION_UNAVAILABLE');
    } finally {
      running.current = false;
    }
  }, [setBranch]);

  useEffect(() => {
    locate();
  }, [locate]);

  // Coming back from the system settings (where location was just enabled): try again by itself.
  useEffect(() => {
    if (!failed) return;
    const sub = AppState.addEventListener('change', (s) => s === 'active' && locate());
    return () => sub.remove();
  }, [failed, locate]);

  return (
    <Shell>
      <Image source={tenant.logo} style={styles.logo} resizeMode="contain" />
      {!failed ? (
        <>
          <ActivityIndicator color={theme.primary} size="large" style={{ marginTop: 32 }} />
          <Text style={[styles.body, type.regular, { color: theme.ink }]}>Finding your nearest branch…</Text>
        </>
      ) : (
        <>
          <Text style={[styles.body, type.regular, { color: theme.ink, marginTop: 32 }]}>{MESSAGES[failed]}</Text>
          {failed === 'PERMISSION_DENIED' && (
            <Pressable onPress={() => Linking.openSettings()} style={[styles.btn, { backgroundColor: theme.primary }]} accessibilityRole="button">
              <Text style={[styles.btnText, type.bold, { color: theme.white }]}>Open settings</Text>
            </Pressable>
          )}
          <Pressable
            onPress={locate}
            style={[styles.btn, failed === 'PERMISSION_DENIED' ? [styles.btnOutline, { borderColor: theme.border }] : { backgroundColor: theme.primary }]}
            accessibilityRole="button"
          >
            <Text style={[styles.btnText, type.bold, { color: failed === 'PERMISSION_DENIED' ? theme.ink : theme.white }]}>Try again</Text>
          </Pressable>
        </>
      )}
    </Shell>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, alignItems: 'center', paddingHorizontal: 32 },
  logo: { width: 180, height: 60 },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 20 },
  btn: { height: 48, borderRadius: 999, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  btnOutline: { borderWidth: 2 },
  btnText: { fontSize: 15 },
});
