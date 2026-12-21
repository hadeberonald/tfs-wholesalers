import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { DrawerScreen } from '@/components/common/DrawerScreen';
import { ProductGrid } from '@/components/common/ProductGrid';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/common/QueryState';
import { ViewAllLink } from '@/components/common/ViewAllLink';
import { useCategoryPreview, useAllCategories, useCategoryProducts, useSpecials } from '@/lib/queries';
import type { Category } from '@/lib/types';
import { useShopNav } from '@/state/ShopNavProvider';
import { useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

/**
 * One tab, three views (driven by useShopNav().filter):
 *  - specials          -> every current special
 *  - category          -> every product in that category (paginated)
 *  - all (default/tab) -> first 4 products of every category, each with a "View all" link
 */
export default function ShopScreen() {
  const { filter } = useShopNav();
  if (filter.type === 'specials') return <SpecialsView />;
  if (filter.type === 'category') return <CategoryView categoryId={filter.categoryId} name={filter.categoryName} />;
  return <OverviewView />;
}

function SpecialsView() {
  const { goBack } = useShopNav();
  const q = useSpecials();
  return (
    <DrawerScreen title="Specials" onBack={goBack}>
      {q.isLoading ? (
        <LoadingBlock height={240} />
      ) : q.isError ? (
        <ErrorBlock onRetry={q.refetch} />
      ) : q.data && q.data.length > 0 ? (
        <ProductGrid products={q.data} />
      ) : (
        <EmptyBlock message="No specials right now. Check back soon." />
      )}
    </DrawerScreen>
  );
}

function CategoryView({ categoryId, name }: { categoryId: string; name: string }) {
  const { goBack } = useShopNav();
  const { theme } = useTenant();
  const q = useCategoryProducts(categoryId);
  const products = q.data?.pages.flatMap((p) => p.products) ?? [];

  return (
    <DrawerScreen
      title={name}
      onBack={goBack}
      resetKey={categoryId}
      onEndReached={() => {
        if (q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage();
      }}
    >
      {q.isLoading ? (
        <LoadingBlock height={240} />
      ) : q.isError ? (
        <ErrorBlock onRetry={q.refetch} />
      ) : products.length === 0 ? (
        <EmptyBlock message="No products in this category yet." />
      ) : (
        <>
          <ProductGrid products={products} />
          {q.isFetchingNextPage && <ActivityIndicator color={theme.primary} style={{ marginTop: 20 }} />}
        </>
      )}
    </DrawerScreen>
  );
}

function OverviewView() {
  const { goBack } = useShopNav();
  const q = useAllCategories();
  return (
    <DrawerScreen title="Shop" onBack={goBack}>
      {q.isLoading ? (
        <LoadingBlock height={240} />
      ) : q.isError ? (
        <ErrorBlock onRetry={q.refetch} />
      ) : !q.data || q.data.length === 0 ? (
        <EmptyBlock message="No categories to show yet." />
      ) : (
        <View style={styles.sections}>
          {q.data.map((c) => (
            <CategorySection key={c.id} category={c} />
          ))}
        </View>
      )}
    </DrawerScreen>
  );
}

/** Heading + first 4 products. Fetches on its own; hides itself when the category has no products. */
function CategorySection({ category }: { category: Category }) {
  const { theme } = useTenant();
  const { openShop } = useShopNav();
  const q = useCategoryPreview(category.id, 4);

  if (!q.isLoading && !q.isError && (q.data?.products.length ?? 0) === 0) return null;

  return (
    <View>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, type.bold, { color: theme.ink }]} numberOfLines={1}>
          {category.name}
        </Text>
        <ViewAllLink
          align="inline"
          label="View all"
          onPress={() => openShop({ type: 'category', categoryId: category.id, categoryName: category.name, from: 'shop' })}
        />
      </View>
      {q.isLoading ? (
        <LoadingBlock height={160} />
      ) : q.isError ? (
        <ErrorBlock onRetry={q.refetch} />
      ) : (
        <ProductGrid products={q.data!.products} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sections: { gap: 28 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.screenPadding,
    marginBottom: 12,
    gap: 12,
  },
  sectionTitle: { fontSize: 20, flex: 1 },
});