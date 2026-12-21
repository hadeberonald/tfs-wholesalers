import React from 'react';
import { Tabs } from 'expo-router/js-tabs';
import { FloatingTabBar } from '@/components/nav/FloatingTabBar';
import { useTenant } from '@/tenant/TenantProvider';

export default function TabsLayout() {
  const { theme } = useTenant();
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        sceneStyle: { backgroundColor: theme.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="shop" options={{ title: 'Shop' }} />
      <Tabs.Screen name="cart" options={{ title: 'Cart' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
