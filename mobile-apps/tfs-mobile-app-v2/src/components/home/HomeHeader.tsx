import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

const SIDE = 44;
const ROW = 52;

type Props = { unreadCount: number; onBellPress: () => void };

/** Fixed header (rendered outside the scroll view so it is always visible on Home). */
export function HomeHeader({ unreadCount, onBellPress }: Props) {
  const { tenant, theme } = useTenant();
  const insets = useSafeAreaInsets();
  // The logo fills the full height of the header row; its width follows the image's own proportions.
  const ratio = React.useMemo(() => {
    // resolveAssetSource exists on native only (react-native-web lacks it), so guard it and fall back to a sane ratio.
    try {
      const resolve = (Image as any).resolveAssetSource;
      const src = typeof resolve === 'function' ? resolve(tenant.logo) : (tenant.logo as any);
      if (src?.width && src?.height) return src.width / src.height;
    } catch {
      /* fall through */
    }
    return 3;
  }, [tenant.logo]);

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 6, backgroundColor: theme.background }]}>
      <View style={styles.row}>
        <View style={styles.side} />
        <View style={styles.logoBox}>
          <Image
            source={tenant.logo}
            style={[styles.logo, { aspectRatio: ratio }]}
            resizeMode="contain"
            accessibilityLabel={`${tenant.name} logo`}
          />
        </View>
        <Pressable
          onPress={onBellPress}
          style={[styles.side, styles.bell]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Notifications, ${unreadCount} unread`}
        >
          <Ionicons name="notifications-outline" size={26} color={theme.ink} />
          {unreadCount > 0 && (
            <View style={[styles.badge, { backgroundColor: theme.primary }]}>
              <Text style={[styles.badgeText, type.bold]}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: layout.screenPadding, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: ROW },
  side: { width: SIDE, height: SIDE },
  logoBox: { flex: 1, height: ROW, alignItems: 'center', justifyContent: 'center' },
  logo: { height: '100%', maxWidth: '100%' },
  bell: { alignItems: 'flex-end', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 2,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  badgeText: { color: '#fff', fontSize: 10 },
});
