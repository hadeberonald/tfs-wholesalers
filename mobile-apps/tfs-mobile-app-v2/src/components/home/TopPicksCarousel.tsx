import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Animated, {
  Extrapolation,
  interpolate,
  interpolateColor,
  SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import type { Product } from '@/lib/types';
import { ProductCard } from '@/components/common/ProductCard';
import { useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

const PER_PAGE = 2;
const AUTO_MS = 4000;

type Props = { title: string; products: Product[] };

/** Called by the host screen so the carousel knows about touches/scrolling that happen outside it. */
export type TopPicksHandle = {
  /** Fires for EVERY touch on the screen (capture phase); the carousel works out if it was its own. */
  onScreenTouch: () => void;
  /** Vertical scroll position of the host ScrollView + its viewport height. */
  onHostScroll: (scrollY: number, viewportHeight: number) => void;
};

/**
 * Two cards per page, pages auto-advance every few seconds, dots show position.
 * Once the customer touches the carousel it stays still ("held") until they touch somewhere else on
 * the screen, scroll it out of view, or leave the screen.
 */
export const TopPicksCarousel = forwardRef<TopPicksHandle, Props>(function TopPicksCarousel({ title, products }, handle) {
  const { theme } = useTenant();
  const { width } = useWindowDimensions();
  const cardW = (width - layout.screenPadding * 2 - layout.cardGap) / PER_PAGE;

  const pages = useMemo(() => {
    const out: Product[][] = [];
    for (let i = 0; i < products.length; i += PER_PAGE) out.push(products.slice(i, i + PER_PAGE));
    return out;
  }, [products]);

  const ref = useRef<Animated.ScrollView>(null);
  const held = useRef(false);
  const touchedInside = useRef(false);
  const box = useRef({ top: 0, bottom: 0 });

  useImperativeHandle(
    handle,
    () => ({
      onScreenTouch: () => {
        touchedInside.current = false;
        // The carousel's own onTouchStart (bubble phase) runs synchronously after this capture-phase
        // call in the same dispatch, so by the time this microtask runs we know whose touch it was.
        Promise.resolve().then(() => {
          if (!touchedInside.current) held.current = false;
        });
      },
      onHostScroll: (y, viewportHeight) => {
        if (!held.current) return;
        if (y > box.current.bottom || y + viewportHeight < box.current.top) held.current = false;
      },
    }),
    [],
  );
  // Leaving the screen releases the hold, so it is moving again when they come back.
  useFocusEffect(
    useCallback(
      () => () => {
        held.current = false;
      },
      [],
    ),
  );
  const onLayout = (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    box.current = { top: y, bottom: y + height };
  };
  const scrollX = useSharedValue(0);
  const dragging = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollX.value = e.contentOffset.x;
    },
    onBeginDrag: () => {
      dragging.value = 1;
    },
    onEndDrag: () => {
      dragging.value = 0;
    },
  });

  useEffect(() => {
    if (pages.length < 2) return;
    const id = setInterval(() => {
      if (dragging.value === 1 || held.current) return;
      const current = Math.round(scrollX.value / width);
      const next = (current + 1) % pages.length;
      ref.current?.scrollTo({ x: next * width, animated: true });
    }, AUTO_MS);
    return () => clearInterval(id);
  }, [pages.length, width, dragging, scrollX]);

  return (
    <View
      onLayout={onLayout}
      onTouchStart={() => {
        touchedInside.current = true;
        held.current = true;
      }}
    >
      <Text style={[styles.title, type.bold, { color: theme.ink }]}>{title}</Text>
      <Animated.ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {pages.map((page, i) => (
          <View key={i} style={[styles.page, { width }]}>
            {page.map((p) => (
              <ProductCard key={p.id} product={p} variant="featured" width={cardW} />
            ))}
          </View>
        ))}
      </Animated.ScrollView>
      <View style={styles.dots}>
        {pages.map((_, i) => (
          <Dot key={i} index={i} width={width} scrollX={scrollX} active={theme.primary} inactive={theme.border} />
        ))}
      </View>
    </View>
  );
});

function Dot({
  index,
  width,
  scrollX,
  active,
  inactive,
}: {
  index: number;
  width: number;
  scrollX: SharedValue<number>;
  active: string;
  inactive: string;
}) {
  const style = useAnimatedStyle(() => {
    const input = [(index - 1) * width, index * width, (index + 1) * width];
    return {
      width: interpolate(scrollX.value, input, [8, 22, 8], Extrapolation.CLAMP),
      backgroundColor: interpolateColor(
        interpolate(scrollX.value, input, [0, 1, 0], Extrapolation.CLAMP),
        [0, 1],
        [inactive, active],
      ),
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

const styles = StyleSheet.create({
  title: { fontSize: 20, paddingHorizontal: layout.screenPadding, marginBottom: 12 },
  page: { flexDirection: 'row', gap: layout.cardGap, paddingHorizontal: layout.screenPadding },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 12 },
  dot: { height: 8, borderRadius: 4 },
});
