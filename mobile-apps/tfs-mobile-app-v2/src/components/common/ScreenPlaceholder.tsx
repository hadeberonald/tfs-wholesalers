import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTenant } from '@/tenant/TenantProvider';
import { type } from '@/theme/typography';

export function ScreenPlaceholder({ title, note }: { title: string; note: string }) {
  const { theme } = useTenant();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 24, backgroundColor: theme.background }]}>
      <Text style={[styles.title, type.bold, { color: theme.ink }]}>{title}</Text>
      <Text style={[styles.note, type.regular, { color: theme.muted }]}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 16 },
  title: { fontSize: 28 },
  note: { fontSize: 14, marginTop: 8 },
});
