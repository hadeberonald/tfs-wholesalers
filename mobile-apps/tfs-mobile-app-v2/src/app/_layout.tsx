import React from 'react';
import { StyleSheet } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BranchGate } from '@/components/branch/BranchGate';
import { AddToCartProvider } from '@/state/AddToCartProvider';
import { ProductDetailProvider } from '@/state/ProductDetailProvider';
import { ShopNavProvider } from '@/state/ShopNavProvider';
import { TenantProvider } from '@/tenant/TenantProvider';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnReconnect: true } },
});

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <QueryClientProvider client={queryClient}>
        {/* Tenant identity (name + logo) follows the selected branch. */}
        <TenantProvider>
          <StatusBar style="dark" />
          {/* Nothing below renders until a branch is selected (nearest-branch lookup or manual pick). */}
          <BranchGate>
            <ShopNavProvider>
              <AddToCartProvider>
                <ProductDetailProvider>
                  <Stack screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen name="login" />
                    <Stack.Screen name="register" />
                    <Stack.Screen name="checkout" />
                    <Stack.Screen name="address-picker" />
                    <Stack.Screen name="payment" options={{ gestureEnabled: false }} />
                    <Stack.Screen name="orders" />
                    <Stack.Screen name="saved-addresses" />
                    <Stack.Screen name="saved-cards" />
                    <Stack.Screen name="order-preparing" options={{ gestureEnabled: false }} />
                    <Stack.Screen name="order-being-picked" options={{ gestureEnabled: false }} />
                    <Stack.Screen name="order-ready" />
                    <Stack.Screen name="order-on-the-way" />
                    <Stack.Screen name="order-delivered" options={{ gestureEnabled: false }} />
                  </Stack>
                </ProductDetailProvider>
              </AddToCartProvider>
            </ShopNavProvider>
          </BranchGate>
        </TenantProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
