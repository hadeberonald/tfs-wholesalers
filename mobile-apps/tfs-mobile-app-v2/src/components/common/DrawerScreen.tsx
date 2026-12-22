import React, { useCallback, useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFloatingNavInset } from '@/components/nav/FloatingTabBar';
import { useTenant } from '@/tenant/TenantProvider';
import { type } from '@/theme/typography';

type ScrollViewHandle = NonNullable<React.ComponentProps<typeof ScrollView>['ref']> extends React.Ref<infer T> ? T : never;

type Props = {
  title: string;
  onBack: () => void;
  /** Scroll back to the top whenever this value changes. */
  resetKey?: string;
  /** Called when the user scrolls near the bottom (pagination). */
  onEndReached?: () => void;
  /** Pinned under the scrolling content (e.g. a pay button). When set, the floating-nav spacing is dropped. */
  footer?: React.ReactNode;
  children: React.ReactNode;
};

/**
 * Shared layout for Shop and Cart: dark header (back arrow + title) and a white,
 * top-rounded "drawer" that holds the scrolling content.
 */
export function DrawerScreen({ title, onBack, resetKey, onEndReached, footer, children }: Props) {
  const { theme } = useTenant();
  const insets = useSafeAreaInsets();
  const navInset = useFloatingNavInset();
  const scrollRef = useRef<ScrollViewHandle>(null);

  // Dark header -> light status bar icons. Home sets 'dark' again when it is focused.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
    }, []),
  );
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [resetKey]);

  return (
    <View style={[styles.root, { backgroundColor: theme.ink }]}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={onBack} hitSlop={10} style={styles.back} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={26} color={theme.white} />
        </Pressable>
        <Text style={[styles.title, type.bold, { color: theme.white }]} numberOfLines={1}>
          {title}
        </Text>
      </View>
      <View style={[styles.drawer, { backgroundColor: theme.white }]}>
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          scrollEventThrottle={100}
          onScroll={(e) => {
            if (!onEndReached) return;
            const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
            if (contentSize.height - layoutMeasurement.height - contentOffset.y < 700) onEndReached();
          }}
          contentContainerStyle={{ paddingTop: 24, paddingBottom: footer ? 24 : navInset }}
        >
          {children}
        </ScrollView>
        {footer ? (
          // Keep pinned footers (e.g. the Checkout button) clear of the Android navigation buttons / gesture bar.
          <View style={{ backgroundColor: theme.white, paddingBottom: insets.bottom }}>{footer}</View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 20 },
  back: { width: 36, height: 36, justifyContent: 'center' },
  title: { fontSize: 24, flex: 1 },
  drawer: { flex: 1, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
});