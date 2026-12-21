import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ChevronRight, Clock, CreditCard, Heart, LogOut, Mail, MapPin, Package, Phone, Settings, ShoppingBag, Tag, Trash2, TrendingUp, User,
} from '@/components/icons';
import { DrawerScreen } from '@/components/common/DrawerScreen';
import PasswordResetModal from '@/components/PasswordResetModal';
import api from '@/lib/api';
import { confirmAction, notify } from '@/lib/dialog';
import { useSavedAddresses, useStore } from '@/lib/store';
import { useShopNav } from '@/state/ShopNavProvider';
import { useFormatPrice, useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

interface Order {
  _id: string; orderNumber: string; items: any[]; total: number; status: string; createdAt: string;
}

const ACTIVE = ['pending', 'payment_pending', 'confirmed', 'preparing', 'picking', 'packaging', 'collecting', 'ready', 'out_for_delivery', 'out-for-delivery'];

function statusColors(status: string): { bg: string; text: string } {
  switch (status) {
    case 'pending': case 'payment_pending': return { bg: '#fef3c7', text: '#92400e' };
    case 'confirmed': return { bg: '#dbeafe', text: '#1e40af' };
    case 'preparing': case 'picking': case 'packaging': return { bg: '#ede9fe', text: '#5b21b6' };
    case 'ready': case 'out-for-delivery': case 'out_for_delivery': case 'delivered': return { bg: '#d1fae5', text: '#065f46' };
    case 'cancelled': return { bg: '#fee2e2', text: '#991b1b' };
    default: return { bg: '#f3f4f6', text: '#6b7280' };
  }
}
const statusLabel = (s: string) =>
  s === 'payment_pending' ? 'Awaiting Payment' : s.replace(/[-_]/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export default function ProfileScreen() {
  const router = useRouter();
  const { theme } = useTenant();
  const formatPrice = useFormatPrice();
  const { goHome, openShop } = useShopNav();
  const user = useStore((s) => s.user);
  const branch = useStore((s) => s.branch);
  const logout = useStore((s) => s.logout);
  const savedAddresses = useSavedAddresses();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ totalOrders: 0, activeOrders: 0, totalSpent: 0 });
  const [deleting, setDeleting] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const fetchOrders = useCallback(async () => {
    if (!user?.id) return;
    try {
      setLoading(true);
      const res = await api.get(`/api/orders?userId=${user.id}`);
      const all: Order[] = res.data.orders || [];
      setOrders(all.slice(0, 3));
      setStats({
        totalOrders: all.length,
        activeOrders: all.filter((o) => ACTIVE.includes(o.status)).length,
        totalSpent: all.reduce((s, o) => s + (o.total || 0), 0),
      });
    } catch (err) {
      console.error('[Profile] fetchOrders error:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      if (user?.id) fetchOrders();
      else setLoading(false);
    }, [user?.id, fetchOrders]),
  );

  const handleLogout = () =>
    confirmAction({
      title: 'Sign Out', message: 'Are you sure you want to sign out?', confirmText: 'Sign Out', destructive: true,
      onConfirm: async () => { await logout(); },
    });

  const handleDeleteAccount = () =>
    confirmAction({
      title: 'Delete Account',
      message: 'This will permanently delete your account and all associated data. This cannot be undone.',
      confirmText: 'Delete My Account',
      destructive: true,
      onConfirm: () =>
        confirmAction({
          title: 'Are you absolutely sure?',
          message: `Your account (${user?.email}) will be permanently deleted.`,
          confirmText: 'Yes, Delete It',
          destructive: true,
          onConfirm: async () => {
            try {
              setDeleting(true);
              await api.delete(`/api/users/${user?.id}`);
              await logout();
            } catch (err: any) {
              notify('Delete Failed', err.response?.data?.error || 'Could not delete account. Please contact support.');
            } finally {
              setDeleting(false);
            }
          },
        }),
    });

  const contactEmail = branch?.settings?.contactEmail;
  const contactPhone = branch?.settings?.contactPhone;

  const row = (icon: React.ReactNode, label: string, subtitle: string, onPress: () => void, a11y: string) => (
    <Pressable onPress={onPress} style={[styles.navRow, { borderColor: theme.border }]} accessibilityRole="button" accessibilityLabel={a11y}>
      <View style={styles.navIcon}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.navLabel, type.bold, { color: theme.ink }]}>{label}</Text>
        <Text style={[styles.navSub, type.regular, { color: theme.muted }]}>{subtitle}</Text>
      </View>
      <ChevronRight color="#d1d5db" size={18} />
    </Pressable>
  );

  if (!user) {
    return (
      <DrawerScreen title="Profile" onBack={goHome}>
        <View style={styles.guest}>
          <View style={styles.guestIcon}><User color={theme.primary} size={38} /></View>
          <Text style={[styles.guestTitle, type.bold, { color: theme.ink }]}>You're not signed in</Text>
          <Text style={[styles.guestSub, type.regular, { color: theme.muted }]}>
            Sign in to view your profile, track orders and manage your addresses and cards.
          </Text>
          <Pressable style={[styles.primaryBtn, { backgroundColor: theme.primary }]} onPress={() => router.push('/login')} accessibilityRole="button" accessibilityLabel="Sign in">
            <Text style={[styles.primaryText, type.bold]}>Sign In</Text>
          </Pressable>
          <Pressable style={[styles.secondaryBtn, { borderColor: theme.border }]} onPress={() => router.push('/register')} accessibilityRole="button" accessibilityLabel="Create account">
            <Text style={[styles.secondaryText, type.bold, { color: theme.ink }]}>Create Account</Text>
          </Pressable>
          <Text style={[styles.branchNote, type.regular, { color: theme.muted }]}>
            Your branch: {branch?.displayName || branch?.name}
          </Text>
        </View>
      </DrawerScreen>
    );
  }

  return (
    <DrawerScreen title="Profile" onBack={goHome}>
      <View style={styles.wrap}>
        <View style={[styles.hero, { borderColor: theme.border }]}>
          <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
            <Text style={[styles.avatarText, type.bold]}>{(user.name || '?').charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={[styles.heroName, type.bold, { color: theme.ink }]}>{user.name}</Text>
          <View style={styles.metaRow}><Mail color={theme.primary} size={13} /><Text style={[styles.meta, type.regular]}>{user.email}</Text></View>
          {!!user.phone && <View style={styles.metaRow}><Phone color={theme.primary} size={13} /><Text style={[styles.meta, type.regular]}>{user.phone}</Text></View>}
          <View style={styles.metaRow}><MapPin color={theme.primary} size={13} /><Text style={[styles.meta, type.regular]}>{branch?.displayName || branch?.name}</Text></View>
        </View>

        {loading ? (
          <ActivityIndicator color={theme.primary} style={{ paddingVertical: 20 }} />
        ) : (
          <View style={styles.statsRow}>
            {[
              { icon: <ShoppingBag color="#3b82f6" size={20} />, label: 'Orders', value: String(stats.totalOrders) },
              { icon: <Clock color="#f59e0b" size={20} />, label: 'Active', value: String(stats.activeOrders) },
              { icon: <TrendingUp color="#10b981" size={20} />, label: 'Spent', value: `R${stats.totalSpent.toFixed(0)}` },
            ].map((s) => (
              <View key={s.label} style={[styles.stat, { borderColor: theme.border }]}>
                {s.icon}
                <Text style={[styles.statValue, type.bold, { color: theme.ink }]}>{s.value}</Text>
                <Text style={[styles.statLabel, type.regular, { color: theme.muted }]}>{s.label}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={[styles.card, { borderColor: theme.border }]}>
          <View style={styles.cardHead}>
            <Text style={[styles.cardTitle, type.bold, { color: theme.ink }]}>Recent Orders</Text>
            <Pressable onPress={() => router.push('/orders')} accessibilityRole="button" accessibilityLabel="View all orders">
              <Text style={[styles.link, type.bold, { color: theme.primary }]}>View All</Text>
            </Pressable>
          </View>
          {!loading && orders.length === 0 ? (
            <View style={styles.emptyOrders}>
              <Package color="#d1d5db" size={36} />
              <Text style={[styles.meta, type.regular]}>No orders yet</Text>
            </View>
          ) : (
            orders.map((o) => {
              const sc = statusColors(o.status);
              return (
                <Pressable key={o._id} onPress={() => router.push('/orders')} style={[styles.orderRow, { borderColor: theme.border }]}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.orderTop}>
                      <Text style={[styles.orderNo, type.bold, { color: theme.ink }]}>{o.orderNumber}</Text>
                      <View style={[styles.badge, { backgroundColor: sc.bg }]}>
                        <Text style={[styles.badgeText, type.bold, { color: sc.text }]}>{statusLabel(o.status)}</Text>
                      </View>
                    </View>
                    <View style={styles.orderTop}>
                      <Text style={[styles.meta, type.regular]}>
                        {o.items.length} item{o.items.length !== 1 ? 's' : ''} · {new Date(o.createdAt).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </Text>
                      <Text style={[styles.orderTotal, type.bold, { color: theme.primary }]}>{formatPrice(o.total || 0)}</Text>
                    </View>
                  </View>
                </Pressable>
              );
            })
          )}
        </View>

        <View style={[styles.card, { borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, type.bold, { color: theme.ink }]}>Account</Text>
          {row(<Package color="#3b82f6" size={20} />, 'My Orders', 'Track and view all your orders', () => router.push('/orders'), 'My orders')}
          {row(<MapPin color="#ff5400" size={20} />, 'Saved Addresses', savedAddresses.length ? `${savedAddresses.length} saved` : 'Deliver faster next time', () => router.push('/saved-addresses'), 'Saved addresses')}
          {row(<CreditCard color="#0ea5e9" size={20} />, 'Saved Cards', 'Pay with one tap', () => router.push('/saved-cards'), 'Saved cards')}
          {row(<Tag color="#8b5cf6" size={20} />, 'Specials & Deals', 'Browse current promotions', () => openShop({ type: 'specials', from: 'shop' }), 'Specials and deals')}
          {row(<Settings color="#6b7280" size={20} />, 'Account Settings', 'Change your password', () => setShowSettings(true), 'Account settings')}
        </View>

        <View style={[styles.card, { borderColor: '#fed7aa', backgroundColor: '#fff7f3' }]}>
          <Text style={[styles.cardTitle, type.bold, { color: theme.ink }]}>Need Help?</Text>
          <Text style={[styles.meta, type.regular, { marginBottom: 12 }]}>Our team is ready to assist you with any questions or concerns.</Text>
          <View style={styles.supportRow}>
            <Pressable
              style={styles.supportBtn}
              onPress={() => (contactEmail ? Linking.openURL(`mailto:${contactEmail}`) : notify('Email', 'No email address is set for this branch yet.'))}
              accessibilityRole="button"
              accessibilityLabel="Email us"
            >
              <Mail color={theme.primary} size={16} />
              <Text style={[styles.supportText, type.bold, { color: theme.primary }]}>Email Us</Text>
            </Pressable>
            <Pressable
              style={styles.supportBtn}
              onPress={() => (contactPhone ? Linking.openURL(`tel:${contactPhone}`) : notify('Call', 'No phone number is set for this branch yet.'))}
              accessibilityRole="button"
              accessibilityLabel="Call us"
            >
              <Phone color={theme.primary} size={16} />
              <Text style={[styles.supportText, type.bold, { color: theme.primary }]}>Call Us</Text>
            </Pressable>
          </View>
        </View>

        <Pressable onPress={handleLogout} style={[styles.card, styles.signOut, { borderColor: theme.border }]} accessibilityRole="button" accessibilityLabel="Sign out">
          <View style={[styles.navIcon, { backgroundColor: '#fee2e2' }]}><LogOut color="#ef4444" size={20} /></View>
          <Text style={[styles.navLabel, type.bold, { color: '#ef4444' }]}>Sign Out</Text>
        </Pressable>

        <Pressable onPress={handleDeleteAccount} disabled={deleting} style={[styles.deleteBtn, deleting && { opacity: 0.5 }]} accessibilityRole="button" accessibilityLabel="Delete account">
          {deleting ? <ActivityIndicator color="#ef4444" size="small" /> : <Trash2 color="#ef4444" size={16} />}
          <Text style={[styles.deleteText, type.bold]}>{deleting ? 'Deleting account…' : 'Delete Account'}</Text>
        </Pressable>
      </View>

      <PasswordResetModal visible={showSettings} onClose={() => setShowSettings(false)} userEmail={user.email} />
    </DrawerScreen>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: layout.screenPadding, gap: 14 },
  guest: { alignItems: 'center', paddingHorizontal: 28, gap: 10 },
  guestIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#fff7f3', borderWidth: 1, borderColor: '#fed7aa', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  guestTitle: { fontSize: 22 },
  guestSub: { fontSize: 14, textAlign: 'center', lineHeight: 21, marginBottom: 14 },
  primaryBtn: { height: 52, borderRadius: 999, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#fff', fontSize: 16 },
  secondaryBtn: { height: 52, borderRadius: 999, borderWidth: 2, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 16 },
  branchNote: { fontSize: 12, marginTop: 10 },
  hero: { borderWidth: 2, borderRadius: layout.cardRadius, padding: 20, alignItems: 'center', gap: 4 },
  avatar: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  avatarText: { color: '#fff', fontSize: 28 },
  heroName: { fontSize: 20, marginBottom: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meta: { fontSize: 13, color: '#6b7280' },
  statsRow: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, borderWidth: 2, borderRadius: 16, padding: 12, alignItems: 'center', gap: 6 },
  statValue: { fontSize: 18 },
  statLabel: { fontSize: 11 },
  card: { borderWidth: 2, borderRadius: layout.cardRadius, padding: 16 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardTitle: { fontSize: 16, marginBottom: 6 },
  link: { fontSize: 13 },
  emptyOrders: { alignItems: 'center', paddingVertical: 18, gap: 8 },
  orderRow: { paddingVertical: 12, borderTopWidth: 1 },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  orderNo: { fontSize: 14 },
  orderTotal: { fontSize: 14 },
  badge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 11 },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderTopWidth: 1 },
  navIcon: { width: 38, height: 38, borderRadius: 10, backgroundColor: '#f3f4f6', alignItems: 'center', justifyContent: 'center' },
  navLabel: { fontSize: 14 },
  navSub: { fontSize: 12, marginTop: 1 },
  supportRow: { flexDirection: 'row', gap: 12 },
  supportBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 999, paddingVertical: 12, borderWidth: 1, borderColor: '#fed7aa' },
  supportText: { fontSize: 14 },
  signOut: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 999, borderWidth: 2, borderColor: '#fecaca' },
  deleteText: { fontSize: 14, color: '#ef4444' },
});
