import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchOrder, OrderSummary } from '@/lib/orders';
import { useFormatPrice, useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

export default function OrderConfirmedScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const router = useRouter();
  const { theme } = useTenant();
  const formatPrice = useFormatPrice();
  const insets = useSafeAreaInsets();
  const [order, setOrder] = useState<OrderSummary | null>(null);

  useEffect(() => {
    setStatusBarStyle('dark');
    if (orderId) fetchOrder(orderId).then(setOrder).catch(() => {});
  }, [orderId]);

  const number = order?.orderNumber ?? (orderId ? `#${String(orderId).slice(-6).toUpperCase()}` : '');
  const collecting = order?.deliveryMethod === 'collection';

  return (
    <View style={[styles.root, { backgroundColor: theme.background, paddingTop: insets.top + 60, paddingBottom: insets.bottom + 24 }]}>
      <View style={[styles.badge, { backgroundColor: theme.primary }]}>
        <Ionicons name="checkmark" size={48} color="#fff" />
      </View>
      <Text style={[styles.title, type.bold, { color: theme.ink }]}>Order confirmed</Text>
      <Text style={[styles.sub, type.regular, { color: theme.muted }]}>
        Thank you! We've received your payment and we're getting your order ready.
      </Text>

      <View style={[styles.card, { borderColor: theme.border }]}>
        <Row label="Order" value={String(number)} />
        {order?.total !== undefined && <Row label="Total paid" value={formatPrice(order.total)} />}
        {!!order?.deliveryMethod && <Row label={collecting ? 'Collection' : 'Delivery'} value={collecting ? 'From the branch' : order.deliveryAddress?.formattedAddress ?? 'To your address'} />}
      </View>

      <Pressable
        onPress={() => router.replace('/')}
        style={[styles.btn, { backgroundColor: theme.primary }]}
        accessibilityRole="button"
        accessibilityLabel="Continue shopping"
      >
        <Text style={[styles.btnText, type.bold, { color: theme.white }]}>Continue shopping</Text>
      </Pressable>
    </View>
  );

  function Row({ label, value }: { label: string; value: string }) {
    return (
      <View style={styles.row}>
        <Text style={[styles.rowLabel, type.regular, { color: theme.muted }]}>{label}</Text>
        <Text style={[styles.rowValue, type.bold, { color: theme.ink }]}>{value}</Text>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', paddingHorizontal: layout.screenPadding * 1.5 },
  badge: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 28, marginTop: 24 },
  sub: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 8 },
  card: { alignSelf: 'stretch', borderWidth: 2, borderRadius: layout.cardRadius, padding: 16, gap: 10, marginTop: 28 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  rowLabel: { fontSize: 14 },
  rowValue: { fontSize: 14, flexShrink: 1, textAlign: 'right' },
  btn: { alignSelf: 'stretch', height: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center', marginTop: 'auto' },
  btnText: { fontSize: 16 },
});
