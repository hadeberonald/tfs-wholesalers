import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useShopNav } from '@/state/ShopNavProvider';
import { useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Route name -> icon. Titles come from each screen's `options.title`. */
const ICONS: Record<string, IconName> = {
  index: 'home',
  shop: 'storefront',
  cart: 'cart',
  profile: 'person',
};

const SPRING = { damping: 18, stiffness: 170, mass: 0.9 };
const ACTIVE_GROW = 1.9;
const ICON = 24;
const ICON_ACTIVE_SCALE = 0.88;

function bottomOffset(insetBottom: number) {
  // +3 lifts the bar clear of the system navigation buttons / gesture area.
  return Math.max(insetBottom - 6, layout.nav.bottomGap) + 3;
}

/** Extra bottom padding screens need so content never hides behind the floating nav. */
export function useFloatingNavInset() {
  const insets = useSafeAreaInsets();
  return layout.nav.height + bottomOffset(insets.bottom) + 24;
}

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { theme } = useTenant();
  const { resetShop } = useShopNav();

  return (
    <View
      pointerEvents="box-none"
      style={[styles.outer, { left: layout.nav.sideMargin, right: layout.nav.sideMargin, bottom: bottomOffset(insets.bottom) }]}
    >
      <View style={[styles.bar, { backgroundColor: theme.black }]}>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const label = descriptors[route.key].options.title ?? route.name;
          const onPress = () => {
            // Pressing the Shop tab always shows the overview (not a previously opened category).
            if (route.name === 'shop') resetShop();
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <NavItem
              key={route.key}
              label={label}
              icon={ICONS[route.name] ?? 'ellipse'}
              focused={focused}
              onPress={onPress}
              primary={theme.primary}
              onPrimary={theme.black}
            />
          );
        })}
      </View>
    </View>
  );
}

function NavItem({
  label,
  icon,
  focused,
  onPress,
  primary,
  onPrimary,
}: {
  label: string;
  icon: IconName;
  focused: boolean;
  onPress: () => void;
  primary: string;
  onPrimary: string;
}) {
  const p = useSharedValue(focused ? 1 : 0);
  const press = useSharedValue(0);

  useEffect(() => {
    p.value = withSpring(focused ? 1 : 0, SPRING);
  }, [focused, p]);

  // Rough label width so the text can be revealed without measuring.
  const labelWidth = Math.ceil(label.length * 8.4) + 8;

  const itemStyle = useAnimatedStyle(() => ({
    flexGrow: interpolate(p.value, [0, 1], [1, ACTIVE_GROW]),
    transform: [{ scale: interpolate(press.value, [0, 1], [1, 0.94]) }],
  }));
  const pillStyle = useAnimatedStyle(() => ({ opacity: Math.min(Math.max(p.value, 0), 1) }));
  const iconWrap = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(p.value, [0, 1], [1, ICON_ACTIVE_SCALE]) }],
  }));
  const iconOrange = useAnimatedStyle(() => ({ opacity: 1 - Math.min(Math.max(p.value, 0), 1) }));
  const iconBlack = useAnimatedStyle(() => ({ opacity: Math.min(Math.max(p.value, 0), 1) }));
  const labelWrap = useAnimatedStyle(() => ({
    width: Math.max(0, interpolate(p.value, [0, 1], [0, labelWidth])),
    marginLeft: Math.max(0, interpolate(p.value, [0, 1], [0, 6])),
    opacity: Math.min(Math.max(p.value, 0), 1),
  }));

  return (
    <Animated.View style={[styles.item, itemStyle]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => (press.value = withSpring(1, { damping: 20, stiffness: 300 }))}
        onPressOut={() => (press.value = withSpring(0, { damping: 20, stiffness: 300 }))}
        style={styles.pressable}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.activePill, { backgroundColor: primary }, pillStyle]} />
        <Animated.View style={[styles.iconBox, iconWrap]}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.center, iconOrange]}>
            <Ionicons name={icon} size={ICON} color={primary} />
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, styles.center, iconBlack]}>
            <Ionicons name={icon} size={ICON} color={onPrimary} />
          </Animated.View>
        </Animated.View>
        <Animated.View style={[styles.labelWrap, labelWrap]}>
          <Text style={[styles.label, type.bold, { color: onPrimary }]}>
            {label}
          </Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const PAD = 8;
const styles = StyleSheet.create({
  outer: { position: 'absolute' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: layout.nav.height,
    padding: PAD,
    borderRadius: layout.nav.radius,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  item: { flexBasis: 0, flexShrink: 1, height: layout.nav.height - PAD * 2 },
  pressable: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 999 },
  activePill: { borderRadius: 999 },
  iconBox: { width: ICON, height: ICON },
  center: { alignItems: 'center', justifyContent: 'center' },
  labelWrap: { height: 20, overflow: 'hidden', justifyContent: 'center' },
  label: { position: 'absolute', left: 0, width: 120, fontSize: 13 },
});
