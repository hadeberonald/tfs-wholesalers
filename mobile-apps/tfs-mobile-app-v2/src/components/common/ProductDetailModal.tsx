import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Product } from '@/lib/types';
import { useAddToCart } from '@/state/AddToCartProvider';
import { useFormatPrice, useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';
import { RemoteImage } from './RemoteImage';

type Props = { visible: boolean; product?: Product; initialOptionId?: string; onClose: () => void };

/** Bottom-sheet style product detail: big image, full description, variants, quantity, add to cart. */
export function ProductDetailModal({ visible, product, initialOptionId, onClose }: Props) {
  const { theme } = useTenant();
  const formatPrice = useFormatPrice();
  const insets = useSafeAreaInsets();
  const { requestAdd } = useAddToCart();
  const [optionId, setOptionId] = useState<string | undefined>(initialOptionId);
  const [qty, setQty] = useState(1);

  if (!product) return null;
  const hasOptions = product.options.length > 0;
  const option = product.options.find((o) => o.id === optionId);
  const needsOption = hasOptions && !option;

  const price = option?.price ?? product.price;
  const originalPrice = option ? option.originalPrice : product.originalPrice;
  const stock = option?.stock ?? product.stock;
  const image = option?.image ?? product.image;
  const maxQty = stock > 0 ? stock : 99;

  const add = () => {
    if (needsOption) return;
    onClose();
    // The "consider an alternative" modal may follow; wait for this sheet to finish closing first
    // (iOS can't present two modals at once).
    setTimeout(() => requestAdd(product, qty, option), 350);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismiss} onPress={onClose} accessibilityLabel="Close product details" />
        <View style={[styles.sheet, { backgroundColor: theme.white, paddingBottom: insets.bottom + 16 }]}>
          <Pressable onPress={onClose} hitSlop={10} style={[styles.close, { backgroundColor: theme.ink }]} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={20} color={theme.white} />
          </Pressable>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <View style={styles.imageWrap}>
              <RemoteImage uri={image} style={styles.image} placeholderSize={64} />
            </View>

            <Text style={[styles.name, type.bold, { color: theme.ink }]}>{product.name}</Text>

            <View style={styles.priceRow}>
              <Text style={[styles.price, type.bold, { color: theme.ink }]}>{formatPrice(price)}</Text>
              {originalPrice !== undefined && originalPrice > price && (
                <Text style={[styles.was, type.regular, { color: theme.muted }]}>{formatPrice(originalPrice)}</Text>
              )}
              {!hasOptions && !!product.unitLabel && (
                <View style={[styles.chip, { backgroundColor: theme.primary }]}>
                  <Text style={[styles.chipText, type.medium]}>{product.unitLabel}</Text>
                </View>
              )}
            </View>

            {stock > 0 && stock <= 10 && (
              <Text style={[styles.low, type.medium, { color: theme.primary }]}>Only {stock} left</Text>
            )}

            {hasOptions && (
              <View style={styles.optionBlock}>
                <Text style={[styles.sectionLabel, type.bold, { color: theme.ink }]}>Choose an option</Text>
                <View style={styles.optionWrap}>
                  {product.options.map((o) => {
                    const selected = o.id === optionId;
                    return (
                      <Pressable
                        key={o.id}
                        onPress={() => {
                          setOptionId(o.id);
                          setQty(1);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Option ${o.name}`}
                        accessibilityState={{ selected }}
                        style={[
                          styles.option,
                          { borderColor: selected ? theme.primary : theme.border, backgroundColor: selected ? theme.primary : theme.white },
                        ]}
                      >
                        <Text style={[styles.optionText, type.medium, { color: selected ? theme.white : theme.ink }]}>{o.name}</Text>
                        <Text style={[styles.optionPrice, type.regular, { color: selected ? theme.white : theme.muted }]}>
                          {formatPrice(o.price)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            {!!product.description && (
              <View style={styles.descBlock}>
                <Text style={[styles.sectionLabel, type.bold, { color: theme.ink }]}>Description</Text>
                <Text style={[styles.desc, type.regular, { color: theme.ink }]}>{product.description}</Text>
              </View>
            )}
            {!!(option?.sku ?? product.sku) && (
              <Text style={[styles.sku, type.regular, { color: theme.muted }]}>SKU: {option?.sku ?? product.sku}</Text>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <View style={[styles.stepper, { backgroundColor: theme.primary }]}>
              <Pressable onPress={() => setQty((q) => Math.max(1, q - 1))} hitSlop={8} accessibilityLabel="Decrease quantity">
                <Ionicons name="remove" size={20} color="#fff" />
              </Pressable>
              <Text style={[styles.qty, type.bold]}>{qty}</Text>
              <Pressable onPress={() => setQty((q) => Math.min(maxQty, q + 1))} hitSlop={8} accessibilityLabel="Increase quantity">
                <Ionicons name="add" size={20} color="#fff" />
              </Pressable>
            </View>
            <Pressable
              onPress={add}
              disabled={needsOption}
              accessibilityRole="button"
              accessibilityLabel="Add to cart from details"
              style={[styles.addBtn, { backgroundColor: needsOption ? theme.border : theme.primary }]}
            >
              <Ionicons name="cart-outline" size={20} color={needsOption ? theme.muted : '#fff'} />
              <Text style={[styles.addText, type.bold, { color: needsOption ? theme.muted : '#fff' }]} numberOfLines={1}>
                {needsOption ? 'Choose an option' : `Add to cart · ${formatPrice(price * qty)}`}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  dismiss: { flex: 1 },
  sheet: { maxHeight: '88%', borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  close: { position: 'absolute', top: 14, right: 14, zIndex: 2, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: layout.screenPadding, paddingTop: 20, paddingBottom: 12 },
  imageWrap: { height: 240, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  image: { width: '100%', height: '100%' },
  name: { fontSize: 22 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, flexWrap: 'wrap' },
  price: { fontSize: 20 },
  was: { fontSize: 14, textDecorationLine: 'line-through' },
  chip: { borderRadius: 999, paddingHorizontal: 10, height: 24, justifyContent: 'center' },
  chipText: { color: '#fff', fontSize: 12 },
  low: { fontSize: 13, marginTop: 4 },
  sectionLabel: { fontSize: 15, marginBottom: 8 },
  optionBlock: { marginTop: 16 },
  optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { borderWidth: 2, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 },
  optionText: { fontSize: 14 },
  optionPrice: { fontSize: 12, marginTop: 1 },
  descBlock: { marginTop: 18 },
  desc: { fontSize: 14, lineHeight: 21 },
  sku: { fontSize: 12, marginTop: 14 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: layout.screenPadding, paddingTop: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 50, borderRadius: 999, paddingHorizontal: 16 },
  qty: { color: '#fff', fontSize: 16, minWidth: 18, textAlign: 'center' },
  addBtn: { flex: 1, height: 50, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12 },
  addText: { fontSize: 15, flexShrink: 1 },
});
