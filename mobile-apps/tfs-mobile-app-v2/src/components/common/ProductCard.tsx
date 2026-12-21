import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { Product, ProductOption } from '@/lib/types';
import { useAddToCart } from '@/state/AddToCartProvider';
import { useProductDetail } from '@/state/ProductDetailProvider';
import { useFormatPrice, useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';
import { OptionPickerModal } from './OptionPickerModal';
import { RemoteImage } from './RemoteImage';

export type ProductCardVariant = 'featured' | 'normal';

type Props = {
  product: Product;
  /** 'featured' = orange to black gradient with white text (Top picks). 'normal' = white card, dark text. */
  variant?: ProductCardVariant;
  width: number;
};

/**
 * The one product card. Variants only differ in background + text colour (and the
 * featured card has no border); pills, sizing and structure are identical.
 */
export function ProductCard({ product, variant = 'normal', width }: Props) {
  const { theme } = useTenant();
  const formatPrice = useFormatPrice();
  const { requestAdd } = useAddToCart();
  const { openProduct } = useProductDetail();

  const hasOptions = product.options.length > 0;
  const [option, setOption] = useState<ProductOption | undefined>(() =>
    product.options.find((o) => o.id === product.preselectOptionId),
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [qty, setQty] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(false), 1200);
    return () => clearTimeout(t);
  }, [justAdded]);

  const featured = variant === 'featured';
  const textColor = featured ? theme.white : theme.ink;
  const height = width / layout.productCardAspect;

  const price = option?.price ?? product.price;
  const originalPrice = option ? option.originalPrice : product.originalPrice;
  const stock = option?.stock ?? product.stock;
  const image = option?.image ?? product.image;

  const handleAdd = () => {
    if (hasOptions && !option) {
      setPickerOpen(true);
      return;
    }
    // May show the "consider an alternative" modal before actually adding.
    requestAdd(product, qty, option, () => {
      setQty(1);
      setJustAdded(true);
    });
  };

  return (
    // The whole card opens the product details; the pills/buttons inside handle their own taps.
    <Pressable
      onPress={() => openProduct(product, option?.id)}
      accessibilityRole="button"
      accessibilityLabel={`${product.name} details`}
      style={[
        styles.card,
        {
          width,
          height,
          // Featured (Top picks) cards have no border. Padding is bumped by the border width so
          // the content sits exactly where it does on normal cards.
          borderWidth: featured ? 0 : layout.cardBorder,
          padding: featured ? 10 + layout.cardBorder : 10,
          borderColor: theme.border,
          backgroundColor: featured ? theme.primary : theme.white,
        },
      ]}
    >
      {featured && (
        <LinearGradient
          // 135deg: orange top-left -> black bottom-right
          colors={[theme.primary, theme.black]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}

      <View style={styles.imageWrap}>
        <RemoteImage uri={image} style={styles.image} placeholderSize={36} />
      </View>

      {hasOptions ? (
        <Pressable
          onPress={() => setPickerOpen(true)}
          style={[styles.pill, styles.optionPill, { backgroundColor: theme.primary }]}
          accessibilityRole="button"
          accessibilityLabel="Pick options"
        >
          <Text style={[styles.pillText, type.medium]} numberOfLines={1}>
            {option?.name ?? 'Pick options'}
          </Text>
          <Ionicons name="chevron-down" size={14} color="#fff" />
        </Pressable>
      ) : (
        // Simple product: nothing to pick, so the pill just shows the unit (same size/colour as the picker pill).
        <View style={[styles.pill, styles.optionPill, { backgroundColor: theme.primary }]}>
          <Text style={[styles.pillText, type.medium]} numberOfLines={1}>
            {product.unitLabel ?? 'Standard'}
          </Text>
        </View>
      )}

      <Text style={[styles.name, type.bold, { color: textColor }]} numberOfLines={1}>
        {product.name}
      </Text>
      <Text style={[styles.desc, type.regular, { color: textColor }]} numberOfLines={2}>
        {product.description}
      </Text>

      <View style={styles.bottomRow}>
        <View style={styles.priceCol}>
          <Text style={[styles.price, type.bold, { color: textColor }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {formatPrice(price)}
          </Text>
          {originalPrice !== undefined && originalPrice > price && (
            <Text style={[styles.was, type.regular, { color: textColor }]} numberOfLines={1}>
              {formatPrice(originalPrice)}
            </Text>
          )}
        </View>
        <View style={styles.actions}>
          <View style={[styles.pill, styles.stepper, { backgroundColor: theme.primary }]}>
            <Pressable onPress={() => setQty((q) => Math.max(1, q - 1))} hitSlop={6} accessibilityLabel="Decrease quantity">
              <Ionicons name="remove" size={14} color="#fff" />
            </Pressable>
            <Text style={[styles.qty, type.bold]}>{qty}</Text>
            <Pressable
              onPress={() => setQty((q) => (stock > 0 ? Math.min(stock, q + 1) : q + 1))}
              hitSlop={6}
              accessibilityLabel="Increase quantity"
            >
              <Ionicons name="add" size={14} color="#fff" />
            </Pressable>
          </View>
          <Pressable
            onPress={handleAdd}
            style={[styles.pill, styles.cartPill, { backgroundColor: theme.primary }]}
            accessibilityRole="button"
            accessibilityLabel="Add to cart"
          >
            <Ionicons name={justAdded ? 'checkmark' : 'cart-outline'} size={16} color="#fff" />
          </Pressable>
        </View>
      </View>

      {hasOptions && (
        <OptionPickerModal
          visible={pickerOpen}
          title={product.name}
          options={product.options}
          selectedId={option?.id}
          onSelect={(o) => {
            setOption(o);
            setQty(1);
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: layout.cardRadius, overflow: 'hidden' },
  imageWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  image: { width: '100%', height: '100%' },
  pill: { borderRadius: 999 },
  optionPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
    paddingHorizontal: 10,
    maxWidth: '100%',
  },
  pillText: { color: '#fff', fontSize: 11, flexShrink: 1 },
  name: { fontSize: 14, marginTop: 6 },
  desc: { fontSize: 10, lineHeight: 13, marginTop: 2, minHeight: 26 },
  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, gap: 6 },
  priceCol: { flexShrink: 1 },
  price: { fontSize: 12 },
  was: { fontSize: 9, lineHeight: 11, textDecorationLine: 'line-through', opacity: 0.7 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', height: 26, paddingHorizontal: 6, gap: 4 },
  qty: { color: '#fff', fontSize: 12, minWidth: 9, textAlign: 'center' },
  cartPill: { height: 26, width: 32, alignItems: 'center', justifyContent: 'center' },
});
