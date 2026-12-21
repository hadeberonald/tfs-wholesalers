import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import type { Product } from '@/lib/types';
import { layout } from '@/theme/layout';
import { ProductCard } from './ProductCard';

/** Two-column grid of normal product cards. */
export function ProductGrid({ products }: { products: Product[] }) {
  const { width } = useWindowDimensions();
  const cardW = (width - layout.screenPadding * 2 - layout.cardGap) / 2;
  return (
    <View style={styles.grid}>
      {products.map((p) => (
        <ProductCard key={p.id} product={p} variant="normal" width={cardW} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: layout.cardGap, paddingHorizontal: layout.screenPadding },
});
