import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTenant } from '@/tenant/TenantProvider';
import { type } from '@/theme/typography';

type Props = {
  label: string;
  onPress: () => void;
  /** 'center' = centred on its own row (Home). 'inline' = sits next to a heading. */
  align?: 'center' | 'inline';
};

/** Orange "View all ... →" text link. */
export function ViewAllLink({ label, onPress, align = 'center' }: Props) {
  const { theme } = useTenant();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.wrap, align === 'center' && styles.center, pressed && { opacity: 0.6 }]}
    >
      <Text style={[styles.text, type.bold, { color: theme.primary }]}>{label}</Text>
      <Ionicons name="arrow-forward" size={16} color={theme.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  center: { alignSelf: 'center' },
  text: { fontSize: 14 },
});
