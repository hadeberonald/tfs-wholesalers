import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTenant } from '@/tenant/TenantProvider';
import { type } from '@/theme/typography';

export default function SpecialsScreen() {
  const { theme } = useTenant();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 8, backgroundColor: theme.background }]}>
      <Pressable onPress={() => router.back()} hitSlop={10} style={styles.back} accessibilityLabel="Go back">
        <Ionicons name="chevron-back" size={26} color={theme.ink} />
      </Pressable>
      <Text style={[styles.title, type.bold, { color: theme.ink }]}>Specials</Text>
      <Text style={[styles.note, type.regular, { color: theme.muted }]}>Weekly deals will be listed here.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 16 },
  back: { width: 40, height: 40, justifyContent: 'center' },
  title: { fontSize: 28, marginTop: 8 },
  note: { fontSize: 14, marginTop: 8 },
});
