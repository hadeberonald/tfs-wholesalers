import React from 'react';
import { Image, Pressable, StyleSheet } from 'react-native';
import { useShopNav } from '@/state/ShopNavProvider';
import { layout } from '@/theme/layout';

/** Clickable promo banner (377 x 174 ratio) that leads to the Specials page. */
export function SpecialsBanner() {
  const { openShop } = useShopNav();
  return (
    <Pressable
      onPress={() => openShop({ type: 'specials', from: 'home' })}
      accessibilityRole="link"
      accessibilityLabel="View specials"
      style={({ pressed }) => [styles.wrap, pressed && { transform: [{ scale: 0.98 }], opacity: 0.95 }]}
    >
      <Image source={require('../../../assets/images/specials-banner.png')} style={styles.image} resizeMode="cover" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: layout.screenPadding,
    aspectRatio: layout.bannerAspect,
    borderRadius: layout.cardRadius,
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
});
