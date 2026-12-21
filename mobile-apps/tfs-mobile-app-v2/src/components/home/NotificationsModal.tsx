import React from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AppNotification } from '@/data/mock';
import { useTenant } from '@/tenant/TenantProvider';
import { type } from '@/theme/typography';

type Props = {
  visible: boolean;
  notifications: AppNotification[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onPressItem: (id: string) => void;
};

/** Dropdown-style panel listing notifications. Data is mocked for now. */
export function NotificationsModal({ visible, notifications, onClose, onMarkAllRead, onPressItem }: Props) {
  const { theme } = useTenant();
  const insets = useSafeAreaInsets();
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close notifications" />
      <View pointerEvents="box-none" style={[styles.anchor, { paddingTop: insets.top + 60 }]}>
        <View style={[styles.panel, { backgroundColor: theme.white, borderColor: theme.border }]}>
          <View style={styles.panelHeader}>
            <Text style={[styles.title, type.bold, { color: theme.ink }]}>Notifications</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={theme.ink} />
            </Pressable>
          </View>

          {notifications.length === 0 ? (
            <Text style={[styles.empty, type.regular, { color: theme.muted }]}>You're all caught up.</Text>
          ) : (
            <FlatList
              data={notifications}
              keyExtractor={(n) => n.id}
              style={styles.list}
              ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: theme.border }]} />}
              renderItem={({ item }) => (
                <Pressable onPress={() => onPressItem(item.id)} style={styles.item}>
                  <View style={[styles.dot, { backgroundColor: item.read ? 'transparent' : theme.primary }]} />
                  <View style={styles.itemBody}>
                    <Text style={[styles.itemTitle, item.read ? type.medium : type.bold, { color: theme.ink }]}>{item.title}</Text>
                    <Text style={[styles.itemText, type.regular, { color: theme.ink }]} numberOfLines={2}>
                      {item.body}
                    </Text>
                    <Text style={[styles.time, type.regular, { color: theme.muted }]}>{item.time}</Text>
                  </View>
                </Pressable>
              )}
            />
          )}

          {unread > 0 && (
            <Pressable onPress={onMarkAllRead} style={styles.footer}>
              <Text style={[type.bold, { color: theme.primary, fontSize: 13 }]}>Mark all as read</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.35)' },
  anchor: { flex: 1, paddingHorizontal: 16 },
  panel: { borderRadius: 20, borderWidth: 2, maxHeight: '65%', paddingTop: 16, overflow: 'hidden' },
  panelHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12 },
  title: { fontSize: 18 },
  list: { flexGrow: 0 },
  sep: { height: 1, marginHorizontal: 16 },
  item: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  itemBody: { flex: 1, gap: 2 },
  itemTitle: { fontSize: 14 },
  itemText: { fontSize: 12, lineHeight: 17 },
  time: { fontSize: 11, marginTop: 2 },
  empty: { padding: 24, textAlign: 'center' },
  footer: { alignItems: 'center', paddingVertical: 14, borderTopWidth: 1, borderTopColor: '#eee' },
});
