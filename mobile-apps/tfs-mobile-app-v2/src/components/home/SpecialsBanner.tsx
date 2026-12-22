import React from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useShopNav } from '@/state/ShopNavProvider';
import { layout } from '@/theme/layout';

type Props = {
  /** Dashboard-managed image. Empty/undefined falls back to the bundled banner. */
  image?: string;
  /** While the image URL is still being fetched, show a neutral block instead of flashing the default. */
  loading?: boolean;
};

/** Clickable promo banner (377 x 174 ratio) that leads to the Specials page. */
export function SpecialsBanner({ image, loading }: Props) {
  const { openShop } = useShopNav();
  return (
    <Pressable
      onPress={() => openShop({ type: 'specials', from: 'home' })}
      accessibilityRole="link"
      accessibilityLabel="View specials"
      style={({ pressed }) => [styles.wrap, pressed && { transform: [{ scale: 0.98 }], opacity: 0.95 }]}
    >
      {loading ? (
        <View style={[styles.image, { backgroundColor: '#eeeeee' }]} />
      ) : (
        <Image
          source={image ? { uri: image } : require('../../../assets/images/specials-banner.png')}
          style={styles.image}
          resizeMode="cover"
        />
      )}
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