import React, { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Check, MapPin, Plus, Trash2 } from '@/components/icons';
import { DrawerScreen } from '@/components/common/DrawerScreen';
import { confirmAction } from '@/lib/dialog';
import { useSavedAddresses, useStore } from '@/lib/store';
import { useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

export default function SavedAddressesScreen() {
  const router = useRouter();
  const { theme } = useTenant();
  const user = useStore((s) => s.user);
  const saved = useSavedAddresses();
  const pending = useStore((s) => s.pendingDeliveryAddress);
  const setPending = useStore((s) => s.setPendingDeliveryAddress);
  const saveAddress = useStore((s) => s.saveAddress);
  const removeSavedAddress = useStore((s) => s.removeSavedAddress);
  const setDefaultAddress = useStore((s) => s.setDefaultAddress);

  // Coming back from the picker with an address: keep it here instead of leaving it queued for checkout.
  useFocusEffect(
    useCallback(() => {
      if (pending) {
        saveAddress(pending);
        setPending(null);
      }
    }, [pending]), // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <DrawerScreen title="Saved addresses" onBack={() => router.back()}>
      <View style={styles.wrap}>
        {!user ? (
          <Text style={[styles.empty, type.regular, { color: theme.muted }]}>Sign in to save addresses.</Text>
        ) : (
          <>
            {saved.length === 0 && (
              <Text style={[styles.empty, type.regular, { color: theme.muted }]}>
                No saved addresses yet. Add one and checkout will pick it for you.
              </Text>
            )}
            {saved.map((a) => (
              <View key={a.id} style={[styles.card, { borderColor: a.isDefault ? theme.primary : theme.border }]}>
                <View style={styles.icon}><MapPin color={theme.primary} size={18} /></View>
                <View style={{ flex: 1 }}>
                  <View style={styles.titleRow}>
                    <Text style={[styles.label, type.bold, { color: theme.ink }]} numberOfLines={1}>{a.label}</Text>
                    {a.isDefault && (
                      <View style={[styles.pill, { backgroundColor: theme.primary }]}>
                        <Text style={[styles.pillText, type.bold]}>Default</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.addr, type.regular, { color: theme.muted }]} numberOfLines={2}>{a.formattedAddress}</Text>
                  {!a.isDefault && (
                    <Pressable onPress={() => setDefaultAddress(a.id)} style={styles.defaultBtn} accessibilityRole="button" accessibilityLabel={`Make ${a.label} default`}>
                      <Check color={theme.primary} size={13} />
                      <Text style={[styles.defaultText, type.bold, { color: theme.primary }]}>Make default</Text>
                    </Pressable>
                  )}
                </View>
                <Pressable
                  onPress={() =>
                    confirmAction({ title: 'Remove address', message: `Remove "${a.label}"?`, confirmText: 'Remove', destructive: true, onConfirm: () => removeSavedAddress(a.id) })
                  }
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${a.label}`}
                >
                  <Trash2 color="#ef4444" size={20} />
                </Pressable>
              </View>
            ))}
            <Pressable
              onPress={() => router.push('/address-picker')}
              style={[styles.add, { backgroundColor: theme.primary }]}
              accessibilityRole="button"
              accessibilityLabel="Add new address"
            >
              <Plus color="#fff" size={18} />
              <Text style={[styles.addText, type.bold]}>Add new address</Text>
            </Pressable>
          </>
        )}
      </View>
    </DrawerScreen>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: layout.screenPadding, gap: 12 },
  empty: { fontSize: 15, lineHeight: 22 },
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderWidth: 2, borderRadius: layout.cardRadius, padding: 14 },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff7f3', alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontSize: 15, flexShrink: 1 },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  pillText: { color: '#fff', fontSize: 10 },
  addr: { fontSize: 13, marginTop: 2, lineHeight: 18 },
  defaultBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  defaultText: { fontSize: 12 },
  add: { height: 52, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
  addText: { color: '#fff', fontSize: 16 },
});
