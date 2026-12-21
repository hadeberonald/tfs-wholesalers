import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ProductOption } from '@/lib/types';
import { useFormatPrice, useTenant } from '@/tenant/TenantProvider';
import { type } from '@/theme/typography';

type Props = {
  visible: boolean;
  title: string;
  options: ProductOption[];
  selectedId?: string;
  onSelect: (option: ProductOption) => void;
  onClose: () => void;
};

/** Bottom sheet used by the "Pick options" pill (product variants). */
export function OptionPickerModal({ visible, title, options, selectedId, onSelect, onClose }: Props) {
  const { theme } = useTenant();
  const formatPrice = useFormatPrice();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: theme.white, paddingBottom: insets.bottom + 16 }]}>
        <Text style={[styles.title, type.bold, { color: theme.ink }]} numberOfLines={1}>
          {title}
        </Text>
        <ScrollView style={{ maxHeight: 380 }}>
          {options.map((o) => {
            const active = o.id === selectedId;
            return (
              <Pressable key={o.id} onPress={() => onSelect(o)} style={styles.row} accessibilityRole="button">
                <Text style={[styles.rowText, active ? type.bold : type.regular, { color: theme.ink }]} numberOfLines={1}>
                  {o.name}
                </Text>
                <View style={styles.right}>
                  <Text style={[styles.price, type.bold, { color: theme.ink }]}>{formatPrice(o.price)}</Text>
                  <Ionicons
                    name={active ? 'radio-button-on' : 'radio-button-off'}
                    size={22}
                    color={active ? theme.primary : theme.border}
                  />
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 20 },
  title: { fontSize: 16, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, gap: 12 },
  rowText: { fontSize: 15, flex: 1 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  price: { fontSize: 14 },
});
