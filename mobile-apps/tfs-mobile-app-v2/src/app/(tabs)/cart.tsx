import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AlertCircle, Gift, Lock, Minus, Package, Plus, Tag, Trash2 } from '@/components/icons';
import { DrawerScreen } from '@/components/common/DrawerScreen';
import { RemoteImage } from '@/components/common/RemoteImage';
import { useCartValidationMobile } from '@/hooks/useCartValidationMobile';
import { FLAT_DELIVERY_FEE } from '@/lib/delivery';
import { confirmAction, notify } from '@/lib/dialog';
import { useStore, type CartItem } from '@/lib/store';
import { useShopNav } from '@/state/ShopNavProvider';
import { useFormatPrice, useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

export default function CartScreen() {
  const { theme } = useTenant();
  const formatPrice = useFormatPrice();
  const { goHome } = useShopNav();
  const router = useRouter();
  const items = useStore((s) => s.items);
  const user = useStore((s) => s.user);
  const removeItem = useStore((s) => s.removeItem);
  const updateQuantity = useStore((s) => s.updateQuantity);
  const clearCart = useStore((s) => s.clearCart);
  const { validating } = useCartValidationMobile();

  const subtotal = items.reduce((sum, i) => (i.autoAdded ? sum : sum + (i.price || 0) * i.quantity), 0);
  const savings =
    items.reduce((sum, i) => {
      if (!i.originalPrice) return sum;
      const s = (i.originalPrice - (i.price || 0)) * i.quantity;
      return sum + (s > 0 ? s : 0);
    }, 0);
  const deliveryFee = FLAT_DELIVERY_FEE;
  const total = subtotal + deliveryFee;

  const regular = items.filter((i) => !i.autoAdded && !i.isComboItem);
  const combos = items.filter((i) => !i.autoAdded && i.isComboItem);
  const bonus = items.filter((i) => i.autoAdded);

  const remove = (item: CartItem) => {
    if (item.autoAdded) {
      notify('Cannot Remove', 'This item is automatically added by a special and cannot be manually removed.');
      return;
    }
    confirmAction({
      title: 'Remove Item',
      message: 'Remove this item from your cart?',
      confirmText: 'Remove',
      destructive: true,
      onConfirm: () => removeItem(item.id, item.variantId),
    });
  };
  const dec = (item: CartItem) => (item.quantity > 1 ? updateQuantity(item.id, item.quantity - 1, item.variantId) : remove(item));
  const inc = (item: CartItem) => updateQuantity(item.id, item.quantity + 1, item.variantId);

  const checkout = () => {
    if (!user) {
      confirmAction({
        title: 'Sign In Required',
        message: 'Please sign in to continue with checkout',
        confirmText: 'Sign In',
        onConfirm: () => router.push('/login'),
      });
      return;
    }
    router.push('/checkout');
  };

  const line = (l: CartItem, mode: 'regular' | 'combo' | 'bonus') => {
    const locked = mode === 'bonus';
    const lineTotal = (l.price || 0) * l.quantity;
    const wasTotal = (l.originalPrice ?? l.price ?? 0) * l.quantity;
    const showSpecial = !!l.appliedSpecialId && l.meetsSpecialRequirement;
    return (
      <View
        key={`${l.id}:${l.variantId ?? ''}:${mode}`}
        style={[styles.row, { borderColor: theme.border }, mode === 'combo' && styles.rowCombo, locked && styles.rowBonus]}
      >
        <RemoteImage uri={l.image || undefined} style={styles.thumb} placeholderSize={24} />
        <View style={styles.info}>
          {locked && (
            <View style={styles.autoRow}>
              <Gift color="#10b981" size={13} />
              <Text style={styles.autoText}>{l.isMultibuyBonus ? 'Bundle deal' : 'Auto-added bonus'}</Text>
            </View>
          )}
          {mode === 'combo' && (
            <View style={styles.autoRow}>
              <Package color="#7c3aed" size={13} />
              <Text style={[styles.autoText, { color: '#7c3aed' }]}>Combo deal</Text>
            </View>
          )}
          <Text style={[styles.name, type.bold, { color: theme.ink }]} numberOfLines={2}>
            {l.name}
            {l.variantName ? <Text style={[type.regular, { color: theme.muted }]}> — {l.variantName}</Text> : null}
          </Text>
          <View style={styles.priceRow}>
            {l.price === 0 && locked ? (
              <Text style={[styles.price, type.bold, { color: '#10b981' }]}>FREE</Text>
            ) : (
              <Text style={[styles.price, type.bold, { color: theme.primary }]}>{formatPrice(lineTotal)}</Text>
            )}
            {wasTotal > lineTotal && <Text style={styles.was}>{formatPrice(wasTotal)}</Text>}
            {showSpecial && <Tag color="#10b981" size={14} />}
          </View>
          <Text style={[styles.meta, type.regular, { color: theme.muted }]}>
            {l.quantity} × {formatPrice(l.price || 0)} each
          </Text>
          {!!l.alternative && (
            <Text style={[styles.meta, type.regular, { color: theme.muted }]} numberOfLines={2}>
              If unavailable: {l.alternative.name}
              {l.alternative.variantName ? ` — ${l.alternative.variantName}` : ''}
            </Text>
          )}
          {!!l.specialDescription && (showSpecial || locked) && (
            <View style={styles.specialBadge}>
              <Tag color="#059669" size={11} />
              <Text style={styles.specialBadgeText} numberOfLines={2}>{l.specialDescription}</Text>
            </View>
          )}
          {!!l.specialDescription && !!l.appliedSpecialId && !l.meetsSpecialRequirement && !locked && (
            <View style={[styles.specialBadge, { backgroundColor: '#dbeafe' }]}>
              <AlertCircle color="#2563eb" size={11} />
              <Text style={[styles.specialBadgeText, { color: '#2563eb' }]} numberOfLines={2}>{l.specialDescription}</Text>
            </View>
          )}
          {locked ? (
            <View style={styles.lockedRow}>
              <Text style={[styles.meta, { color: theme.muted }]}>Qty: {l.quantity}</Text>
              <Lock color={theme.muted} size={11} />
              <Text style={[styles.meta, { color: theme.muted }]}>Auto-managed</Text>
            </View>
          ) : (
            <View style={styles.stepper}>
              <Pressable onPress={() => dec(l)} style={styles.stepBtn} accessibilityRole="button" accessibilityLabel={`Decrease ${l.name}`}>
                <Minus color={theme.ink} size={16} />
              </Pressable>
              <Text style={[styles.qty, type.bold, { color: theme.ink }]}>{l.quantity}</Text>
              <Pressable onPress={() => inc(l)} style={styles.stepBtn} accessibilityRole="button" accessibilityLabel={`Increase ${l.name}`}>
                <Plus color={theme.ink} size={16} />
              </Pressable>
            </View>
          )}
        </View>
        {!locked && (
          <Pressable onPress={() => remove(l)} hitSlop={8} style={styles.trash} accessibilityRole="button" accessibilityLabel={`Remove ${l.name}`}>
            <Trash2 color="#ef4444" size={20} />
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <DrawerScreen title="Cart" onBack={goHome}>
      {items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={[styles.emptyTitle, type.bold, { color: theme.ink }]}>Your cart is empty</Text>
          <Text style={[styles.emptyText, type.regular, { color: theme.muted }]}>Add some products to get started!</Text>
          <Pressable
            onPress={() => router.navigate('/shop')}
            style={[styles.checkout, { backgroundColor: theme.primary, paddingHorizontal: 32, alignSelf: 'center' }]}
            accessibilityRole="button"
            accessibilityLabel="Start shopping"
          >
            <Text style={[styles.checkoutText, type.bold, { color: theme.white }]}>Start Shopping</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.wrap}>
          {validating && (
            <View style={styles.validating}>
              <ActivityIndicator color={theme.primary} size="small" />
              <Text style={[styles.meta, { color: theme.muted }]}>Checking prices…</Text>
            </View>
          )}
          <View style={styles.headRow}>
            <Text style={[styles.headCount, type.bold, { color: theme.ink }]}>{items.filter((i) => !i.autoAdded).length} item(s)</Text>
            <Pressable
              onPress={() => confirmAction({ title: 'Clear Cart', message: 'Remove all items including special offers?', confirmText: 'Clear', destructive: true, onConfirm: clearCart })}
              accessibilityRole="button"
              accessibilityLabel="Clear cart"
            >
              <Text style={[styles.clear, type.bold]}>Clear all</Text>
            </Pressable>
          </View>

          {regular.map((l) => line(l, 'regular'))}
          {combos.map((l) => line(l, 'combo'))}
          {bonus.map((l) => line(l, 'bonus'))}

          <View style={styles.summary}>
            <View style={styles.sumRow}>
              <Text style={[styles.sumLabel, type.regular, { color: theme.muted }]}>Subtotal</Text>
              <Text style={[styles.sumValue, type.bold, { color: theme.ink }]}>{formatPrice(subtotal)}</Text>
            </View>
            {savings > 0 && (
              <View style={styles.sumRow}>
                <Text style={[styles.sumLabel, { color: '#10b981' }]}>Special savings</Text>
                <Text style={[styles.sumValue, type.bold, { color: '#10b981' }]}>-{formatPrice(savings)}</Text>
              </View>
            )}
            <View style={styles.sumRow}>
              <Text style={[styles.sumLabel, type.regular, { color: theme.muted }]}>Delivery</Text>
              <Text style={[styles.sumValue, type.bold, { color: theme.ink }]}>{formatPrice(deliveryFee)}</Text>
            </View>
            <View style={[styles.sumRow, styles.totalRow, { borderColor: theme.border }]}>
              <Text style={[styles.totalLabel, type.bold, { color: theme.ink }]}>Total</Text>
              <Text style={[styles.totalLabel, type.bold, { color: theme.primary }]}>{formatPrice(total)}</Text>
            </View>
          </View>

          <Pressable onPress={checkout} style={[styles.checkout, { backgroundColor: theme.primary }]} accessibilityRole="button" accessibilityLabel="Checkout">
            <Text style={[styles.checkoutText, type.bold, { color: theme.white }]}>Proceed to Checkout</Text>
          </Pressable>
        </View>
      )}
    </DrawerScreen>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: layout.screenPadding },
  empty: { alignItems: 'center', paddingHorizontal: layout.screenPadding, paddingTop: 24, gap: 8 },
  emptyTitle: { fontSize: 22 },
  emptyText: { fontSize: 15, marginBottom: 12 },
  validating: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8 },
  headCount: { fontSize: 16 },
  clear: { fontSize: 14, color: '#ef4444' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14, borderBottomWidth: 2 },
  rowCombo: { backgroundColor: '#faf5ff', borderRadius: 14, paddingHorizontal: 10, borderBottomWidth: 0, marginBottom: 8 },
  rowBonus: { backgroundColor: '#ecfdf5', borderRadius: 14, paddingHorizontal: 10, borderBottomWidth: 0, marginBottom: 8 },
  thumb: { width: 72, height: 72 },
  info: { flex: 1, gap: 3 },
  name: { fontSize: 14 },
  meta: { fontSize: 12 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  price: { fontSize: 16 },
  was: { fontSize: 13, color: '#9ca3af', textDecorationLine: 'line-through' },
  autoRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  autoText: { fontSize: 10, fontWeight: '800', color: '#059669', textTransform: 'uppercase' },
  specialBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#d1fae5', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start' },
  specialBadgeText: { fontSize: 11, color: '#059669', fontWeight: '600', flexShrink: 1 },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  stepBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#f3f4f6', alignItems: 'center', justifyContent: 'center' },
  qty: { fontSize: 16, minWidth: 22, textAlign: 'center' },
  trash: { padding: 6 },
  summary: { paddingTop: 16 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  sumLabel: { fontSize: 14 },
  sumValue: { fontSize: 14 },
  totalRow: { borderTopWidth: 2, paddingTop: 12, marginTop: 4 },
  totalLabel: { fontSize: 18 },
  checkout: { height: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  checkoutText: { fontSize: 16 },
});