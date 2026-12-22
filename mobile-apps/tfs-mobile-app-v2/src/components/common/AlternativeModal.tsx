import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Product } from '@/lib/types';
import { RemoteImage } from './RemoteImage';
import { useFormatPrice, useTenant } from '@/tenant/TenantProvider';
import { type } from '@/theme/typography';

type Props = {
  visible: boolean;
  original?: Product;
  alternatives: Product[];
  /** The customer chose a back-up: add the ORIGINAL to the cart with this alternative attached. */
  onConfirm: (alternative: Product) => void;
  /** Nothing is added. */
  onCancel: () => void;
};

/**
 * Forced prompt: the item only goes in the cart together with a back-up alternative. There is no
 * "keep original" button; the customer either picks an alternative or cancels (nothing is added).
 */
export function AlternativeModal({ visible, original, alternatives, onConfirm, onCancel }: Props) {
  const { theme } = useTenant();
  const formatPrice = useFormatPrice();
  const [selectedId, setSelectedId] = useState<string | undefined>(alternatives[0]?.id);

  // Preselect the first suggestion every time the prompt opens for a new product.
  useEffect(() => {
    if (visible) setSelectedId(alternatives[0]?.id);
  }, [visible, alternatives]);

  const selected = alternatives.find((a) => a.id === selectedId);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.white }]}>
          <Text style={[styles.title, type.bold, { color: theme.ink }]}>Pick an alternative</Text>
          <Text style={[styles.body, type.regular, { color: theme.muted }]}>
            {original ? `${original.name} is popular and we may be running low on stock. ` : 'We may be running low on stock. '}
            Please choose an alternative below.
          </Text>

          <View style={[styles.note, { backgroundColor: '#f6f6f6' }]}>
            <Ionicons name="information-circle-outline" size={18} color={theme.primary} style={{ marginTop: 1 }} />
            <Text style={[styles.noteText, type.regular, { color: theme.ink }]}>
              We'll deliver your first choice if it's still available when we pack your order. If it isn't, we'll send your
              alternative instead.
            </Text>
          </View>

          <ScrollView style={{ maxHeight: 230 }} contentContainerStyle={{ gap: 8 }}>
            {alternatives.map((alt) => {
              const active = alt.id === selectedId;
              const opt = alt.options[0];
              return (
                <Pressable
                  key={alt.id}
                  onPress={() => setSelectedId(alt.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Alternative: ${alt.name}`}
                  style={[styles.altRow, { borderColor: active ? theme.primary : theme.border }]}
                >
                  <RemoteImage uri={opt?.image ?? alt.image} style={styles.altImage} placeholderSize={26} />
                  <View style={styles.altInfo}>
                    <Text style={[styles.altName, type.bold, { color: theme.ink }]} numberOfLines={2}>
                      {alt.name}
                    </Text>
                    <Text style={[styles.altPrice, type.bold, { color: theme.primary }]}>{formatPrice(opt?.price ?? alt.price)}</Text>
                  </View>
                  <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={22} color={active ? theme.primary : theme.border} />
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            onPress={() => selected && onConfirm(selected)}
            disabled={!selected}
            style={[styles.btn, { backgroundColor: theme.primary, opacity: selected ? 1 : 0.5 }]}
            accessibilityRole="button"
            accessibilityLabel="Add to cart with alternative"
          >
            <Text style={[styles.btnText, type.bold, { color: theme.white }]}>Add to cart</Text>
          </Pressable>
          <Pressable onPress={onCancel} style={styles.cancel} accessibilityRole="button" accessibilityLabel="Cancel">
            <Text style={[styles.cancelText, type.medium, { color: theme.muted }]}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380, borderRadius: 24, padding: 20, gap: 12 },
  title: { fontSize: 20 },
  body: { fontSize: 14, lineHeight: 20 },
  note: { flexDirection: 'row', gap: 8, borderRadius: 14, padding: 12 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 18 },
  altRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderRadius: 18, padding: 10 },
  altImage: { width: 56, height: 56 },
  altInfo: { flex: 1, gap: 4 },
  altName: { fontSize: 15 },
  altPrice: { fontSize: 14 },
  btn: { height: 46, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 15 },
  cancel: { alignSelf: 'center', paddingVertical: 4, paddingHorizontal: 12 },
  cancelText: { fontSize: 14 },
});