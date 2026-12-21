import React, { useRef } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  SharedValue,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import type { AppCategory } from '@/lib/types';
import { RemoteImage } from '@/components/common/RemoteImage';
import { useTenant } from '@/tenant/TenantProvider';
import { type } from '@/theme/typography';

const VISIBLE = 3;
const RADIUS = 28;

type Props = { categories: AppCategory[]; onSelect?: (c: AppCategory) => void };

/**
 * Full-width strip, 3 equal squares in view. Whichever tile is in the middle
 * turns white; the two on the sides are dark with their inner corners rounded.
 * Everything is driven by the scroll offset so the colours/corners animate as you swipe.
 */
export function CategoryStrip({ categories, onSelect }: Props) {
  const { theme } = useTenant();
  const { width } = useWindowDimensions();
  const itemW = width / VISIBLE;
  const maxX = Math.max(0, (categories.length - VISIBLE) * itemW);

  const scrollRef = useRef<Animated.ScrollView>(null);
  const scrollX = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  const step = (dir: -1 | 1) => {
    const idx = Math.round(scrollX.value / itemW);
    const next = Math.min(Math.max(idx + dir, 0), categories.length - VISIBLE);
    scrollRef.current?.scrollTo({ x: next * itemW, animated: true });
  };

  const leftChevron = useAnimatedStyle(() => ({ opacity: Math.min(1, scrollX.value / (itemW * 0.5)) }));
  const rightChevron = useAnimatedStyle(() => ({ opacity: Math.min(1, (maxX - scrollX.value) / (itemW * 0.5)) }));

  return (
    <View style={{ height: itemW, backgroundColor: theme.background }}>
      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        snapToInterval={itemW}
        decelerationRate="fast"
        disableIntervalMomentum
        contentContainerStyle={{ width: itemW * categories.length }}
      >
        {categories.map((c, i) => (
          <Tile key={c.id} category={c} index={i} itemW={itemW} scrollX={scrollX} onPress={() => onSelect?.(c)} />
        ))}
      </Animated.ScrollView>

      <Animated.View style={[styles.chevron, { left: 4 }, leftChevron]} pointerEvents="box-none">
        <Pressable onPress={() => step(-1)} hitSlop={8} style={styles.chevronBtn} accessibilityLabel="Previous categories">
          <Ionicons name="chevron-back" size={20} color="#fff" />
        </Pressable>
      </Animated.View>
      <Animated.View style={[styles.chevron, { right: 4 }, rightChevron]} pointerEvents="box-none">
        <Pressable onPress={() => step(1)} hitSlop={8} style={styles.chevronBtn} accessibilityLabel="Next categories">
          <Ionicons name="chevron-forward" size={20} color="#fff" />
        </Pressable>
      </Animated.View>
    </View>
  );
}

function Tile({
  category,
  index,
  itemW,
  scrollX,
  onPress,
}: {
  category: AppCategory;
  index: number;
  itemW: number;
  scrollX: SharedValue<number>;
  onPress: () => void;
}) {
  const { theme } = useTenant();

  // d: -1 = left tile, 0 = centre tile, +1 = right tile
  const tileStyle = useAnimatedStyle(() => {
    const d = index - 1 - scrollX.value / itemW;
    const a = Math.min(Math.abs(d), 1);
    return {
      backgroundColor: interpolateColor(a, [0, 1], [theme.white, theme.ink]),
      borderTopRightRadius: d < 0 ? RADIUS * a : 0,
      borderBottomRightRadius: d < 0 ? RADIUS * a : 0,
      borderTopLeftRadius: d > 0 ? RADIUS * a : 0,
      borderBottomLeftRadius: d > 0 ? RADIUS * a : 0,
    };
  });
  const labelStyle = useAnimatedStyle(() => {
    const a = Math.min(Math.abs(index - 1 - scrollX.value / itemW), 1);
    return { color: interpolateColor(a, [0, 1], [theme.ink, theme.white]) };
  });

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={category.label}>
      <Animated.View style={[styles.tile, { width: itemW, height: itemW }, tileStyle]}>
        <RemoteImage uri={category.image} style={{ width: itemW * 0.52, height: itemW * 0.52 }} placeholderSize={32} />
        <Animated.Text style={[styles.label, type.medium, labelStyle]} numberOfLines={1}>
          {category.label}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  label: { fontSize: 13, paddingHorizontal: 6 },
  chevron: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  chevronBtn: { width: 28, height: 40, alignItems: 'center', justifyContent: 'center' },
});