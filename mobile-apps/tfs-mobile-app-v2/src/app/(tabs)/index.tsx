import React, { useCallback, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { ProductGrid } from '@/components/common/ProductGrid';
import { ErrorBlock, LoadingBlock } from '@/components/common/QueryState';
import { ViewAllLink } from '@/components/common/ViewAllLink';
import { CategoryMosaic } from '@/components/home/CategoryMosaic';
import { CategoryStrip } from '@/components/home/CategoryStrip';
import { HomeHeader } from '@/components/home/HomeHeader';
import { NotificationsModal } from '@/components/home/NotificationsModal';
import { SpecialsBanner } from '@/components/home/SpecialsBanner';
import { TopPicksCarousel, type TopPicksHandle } from '@/components/home/TopPicksCarousel';
import { useFloatingNavInset } from '@/components/nav/FloatingTabBar';
import { initialNotifications, mosaicTiles } from '@/data/mock';
import { useAppBanner, useAppCategories, useMoreProducts, useMosaicImages, useSpecials, useTopPicks } from '@/lib/queries';
import { useShopNav } from '@/state/ShopNavProvider';
import { useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

const HOME_SPECIALS = 6;

export default function HomeScreen() {
  const { theme } = useTenant();
  const { openShop } = useShopNav();
  const navInset = useFloatingNavInset();
  const { width } = useWindowDimensions();
  const queryClient = useQueryClient();
  const topPicks = useRef<TopPicksHandle>(null);

  // Shop/Cart switch the status bar to light (dark header); Home is light-background.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('dark');
    }, []),
  );

  const categories = useAppCategories();
  const featured = useTopPicks();
  const banner = useAppBanner();
  const specials = useSpecials();
  const more = useMoreProducts(12);
  const mosaicImages = useMosaicImages();

  // Titles/copy are fixed in the app; only the photos come from the dashboard (placeholders until one is uploaded).
  const mosaic = useMemo(
    () => mosaicTiles.map((t) => (mosaicImages.data?.[t.id] ? { ...t, image: { uri: mosaicImages.data[t.id] } } : t)) as typeof mosaicTiles,
    [mosaicImages.data],
  );

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await queryClient.refetchQueries({ type: 'active' });
    setRefreshing(false);
  }, [queryClient]);

  // Mock notifications; wire to the backend later.
  const [notifications, setNotifications] = useState(initialNotifications);
  const [open, setOpen] = useState(false);
  const unread = notifications.filter((n) => !n.read).length;
  const markRead = useCallback(
    (id: string) => setNotifications((ns) => ns.map((n) => (n.id === id ? { ...n, read: true } : n))),
    [],
  );
  const markAllRead = useCallback(() => setNotifications((ns) => ns.map((n) => ({ ...n, read: true }))), []);

  const specialList = specials.data ?? [];

  return (
    <View
      style={[styles.root, { backgroundColor: theme.background }]}
      // Any touch on Home (header included) lets the Top picks carousel decide whether to resume.
      onTouchStartCapture={() => topPicks.current?.onScreenTouch()}
    >
      {/* Header lives outside the ScrollView so it is always visible on Home. */}
      <HomeHeader unreadCount={unread} onBellPress={() => setOpen(true)} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={64}
        onScroll={(e) => topPicks.current?.onHostScroll(e.nativeEvent.contentOffset.y, e.nativeEvent.layoutMeasurement.height)}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: navInset }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        {/* Scrolls away with the page, unlike the header. */}
        {categories.isLoading ? (
          <LoadingBlock height={width / 3} />
        ) : categories.isError ? (
          <ErrorBlock message="We couldn't load categories." onRetry={categories.refetch} />
        ) : categories.data && categories.data.length > 0 ? (
          <CategoryStrip
            categories={categories.data}
            onSelect={(c) =>
              c.categoryId
                ? openShop({ type: 'category', categoryId: c.categoryId, categoryName: c.categoryName ?? c.label, from: 'home' })
                : openShop({ type: 'all' })
            }
          />
        ) : null}

        {/* Top picks = products chosen under Top Picks in the dashboard (transparent photo each), max 15 */}
        {featured.isLoading ? (
          <>
            <View style={styles.gap} />
            <LoadingBlock height={300} />
          </>
        ) : featured.isError ? (
          <>
            <View style={styles.gap} />
            <ErrorBlock message="We couldn't load top picks." onRetry={featured.refetch} />
          </>
        ) : featured.data && featured.data.length > 0 ? (
          <>
            <View style={styles.gap} />
            <TopPicksCarousel ref={topPicks} title="Top picks for you" products={featured.data} />
          </>
        ) : null}

        <View style={styles.gap} />
        <SpecialsBanner image={banner.data} loading={banner.isLoading} />

        {specials.isLoading ? (
          <>
            <View style={styles.gap} />
            <LoadingBlock height={300} />
          </>
        ) : specials.isError ? (
          <>
            <View style={styles.gap} />
            <ErrorBlock message="We couldn't load specials." onRetry={specials.refetch} />
          </>
        ) : specialList.length > 0 ? (
          <>
            <View style={styles.gap} />
            <ProductGrid products={specialList.slice(0, HOME_SPECIALS)} />
            <View style={styles.linkGap} />
            <ViewAllLink label="View all specials" onPress={() => openShop({ type: 'specials', from: 'home' })} />
          </>
        ) : null}

        <View style={styles.gap} />
        <CategoryMosaic tiles={mosaic} onPressTile={() => openShop({ type: 'all' })} />

        {more.isLoading ? (
          <>
            <View style={styles.gap} />
            <LoadingBlock height={300} />
          </>
        ) : more.isError ? (
          <>
            <View style={styles.gap} />
            <ErrorBlock message="We couldn't load products." onRetry={more.refetch} />
          </>
        ) : more.data && more.data.length > 0 ? (
          <>
            <View style={styles.gap} />
            <Text style={[styles.sectionTitle, type.bold, { color: theme.ink }]}>You may also like</Text>
            <ProductGrid products={more.data} />
            <View style={styles.linkGap} />
            <ViewAllLink label="View all products" onPress={() => openShop({ type: 'all' })} />
          </>
        ) : null}
      </ScrollView>

      <NotificationsModal
        visible={open}
        notifications={notifications}
        onClose={() => setOpen(false)}
        onMarkAllRead={markAllRead}
        onPressItem={markRead}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  gap: { height: 24 },
  linkGap: { height: 16 },
  sectionTitle: { fontSize: 20, paddingHorizontal: layout.screenPadding, marginBottom: 12 },
});