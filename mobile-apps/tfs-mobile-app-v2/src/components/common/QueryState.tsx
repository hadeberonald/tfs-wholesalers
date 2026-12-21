import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

export function LoadingBlock({ height = 120 }: { height?: number }) {
  const { theme } = useTenant();
  return (
    <View style={[styles.center, { height }]}>
      <ActivityIndicator color={theme.primary} />
    </View>
  );
}

export function ErrorBlock({ message = "We couldn't load this.", onRetry }: { message?: string; onRetry: () => void }) {
  const { theme } = useTenant();
  return (
    <View style={styles.error}>
      <Text style={[type.regular, { color: theme.ink, fontSize: 14 }]}>{message}</Text>
      <Pressable onPress={onRetry} hitSlop={8} accessibilityRole="button">
        <Text style={[type.bold, { color: theme.primary, fontSize: 14 }]}>Retry</Text>
      </Pressable>
    </View>
  );
}

export function EmptyBlock({ message }: { message: string }) {
  const { theme } = useTenant();
  return <Text style={[styles.empty, type.regular, { color: theme.muted }]}>{message}</Text>;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  error: { alignItems: 'center', gap: 8, paddingVertical: 24, paddingHorizontal: layout.screenPadding },
  empty: { fontSize: 15, paddingHorizontal: layout.screenPadding, paddingVertical: 24, textAlign: 'center' },
});
