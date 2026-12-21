import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { CreditCard, Trash2 } from '@/components/icons';
import { DrawerScreen } from '@/components/common/DrawerScreen';
import { confirmAction, notify } from '@/lib/dialog';
import { cardBrandLabel, deleteSavedCard, fetchSavedCards, type SavedCard } from '@/lib/saved-cards';
import { useStore } from '@/lib/store';
import { useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

export default function SavedCardsScreen() {
  const router = useRouter();
  const { theme } = useTenant();
  const user = useStore((s) => s.user);
  const [cards, setCards] = useState<SavedCard[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setCards(await fetchSavedCards(user.id));
    setLoading(false);
  }, [user?.id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const remove = (c: SavedCard) =>
    confirmAction({
      title: 'Remove card',
      message: `Remove ${cardBrandLabel(c.brand)} ending ${c.last4}?`,
      confirmText: 'Remove',
      destructive: true,
      onConfirm: async () => {
        try {
          await deleteSavedCard(c.id);
          setCards((list) => list.filter((x) => x.id !== c.id));
        } catch {
          notify('Could not remove card', 'Please try again in a moment.');
        }
      },
    });

  return (
    <DrawerScreen title="Saved cards" onBack={() => router.back()}>
      <View style={styles.wrap}>
        {!user ? (
          <Text style={[styles.empty, type.regular, { color: theme.muted }]}>Sign in to manage your saved cards.</Text>
        ) : loading ? (
          <ActivityIndicator color={theme.primary} />
        ) : cards.length === 0 ? (
          <View style={styles.emptyBox}>
            <CreditCard color="#d1d5db" size={48} />
            <Text style={[styles.emptyTitle, type.bold, { color: theme.ink }]}>No saved cards yet</Text>
            <Text style={[styles.empty, type.regular, { color: theme.muted, textAlign: 'center' }]}>
              Cards you've saved will show up here, and you can pay with one tap at checkout. Your card numbers are never stored on our servers.
            </Text>
          </View>
        ) : (
          cards.map((c) => (
            <View key={c.id} style={[styles.card, { borderColor: theme.border }]}>
              <CreditCard color={theme.ink} size={24} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, type.bold, { color: theme.ink }]}>{cardBrandLabel(c.brand)} •••• {c.last4}</Text>
                {!!c.expMonth && <Text style={[styles.sub, type.regular, { color: theme.muted }]}>Expires {c.expMonth}/{c.expYear.slice(-2)}{c.bank ? ` · ${c.bank}` : ''}</Text>}
              </View>
              <Pressable onPress={() => remove(c)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove card ending ${c.last4}`}>
                <Trash2 color="#ef4444" size={20} />
              </Pressable>
            </View>
          ))
        )}
      </View>
    </DrawerScreen>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: layout.screenPadding, gap: 12 },
  emptyBox: { alignItems: 'center', gap: 10, paddingTop: 12, paddingHorizontal: 12 },
  emptyTitle: { fontSize: 18 },
  empty: { fontSize: 14, lineHeight: 21 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 2, borderRadius: layout.cardRadius, padding: 16 },
  name: { fontSize: 15 },
  sub: { fontSize: 12, marginTop: 2 },
});
