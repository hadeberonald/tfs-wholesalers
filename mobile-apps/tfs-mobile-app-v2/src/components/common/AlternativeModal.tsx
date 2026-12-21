import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Product } from '@/lib/types';
import { RemoteImage } from './RemoteImage';
import { useFormatPrice, useTenant } from '@/tenant/TenantProvider';
import { type } from '@/theme/typography';

type Props = {
  visible: boolean;
  original?: Product;
  alternative?: Product;
  onKeepOriginal: () => void;
  onUseAlternative: () => void;
};

/**
 * Forced prompt: the user must pick one option (no backdrop dismiss, back button does nothing).
 * Content is placeholder until the backend decides when/what to suggest.
 */
export function AlternativeModal({ visible, original, alternative, onKeepOriginal, onUseAlternative }: Props) {
  const { theme } = useTenant();
  const formatPrice = useFormatPrice();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => {}} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.white }]}>
          <Text style={[styles.title, type.bold, { color: theme.ink }]}>Consider an alternative</Text>
          <Text style={[styles.body, type.regular, { color: theme.muted }]}>
            {original ? `You're adding ${original.name}. ` : ''}Here's a similar product you might prefer.
          </Text>

          {alternative && (
            <View style={[styles.altRow, { borderColor: theme.border }]}>
              <RemoteImage uri={alternative.image} style={styles.altImage} placeholderSize={28} />
              <View style={styles.altInfo}>
                <Text style={[styles.altName, type.bold, { color: theme.ink }]} numberOfLines={2}>
                  {alternative.name}
                </Text>
                <Text style={[styles.altPrice, type.bold, { color: theme.primary }]}>{formatPrice(alternative.price)}</Text>
              </View>
            </View>
          )}

          <Pressable onPress={onUseAlternative} style={[styles.btn, { backgroundColor: theme.primary }]} accessibilityRole="button">
            <Text style={[styles.btnText, type.bold, { color: theme.white }]}>Add alternative instead</Text>
          </Pressable>
          <Pressable onPress={onKeepOriginal} style={[styles.btn, styles.btnOutline, { borderColor: theme.border }]} accessibilityRole="button">
            <Text style={[styles.btnText, type.bold, { color: theme.ink }]}>Keep original</Text>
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
  altRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderRadius: 18, padding: 10 },
  altImage: { width: 64, height: 64 },
  altInfo: { flex: 1, gap: 4 },
  altName: { fontSize: 15 },
  altPrice: { fontSize: 14 },
  btn: { height: 46, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  btnOutline: { borderWidth: 2 },
  btnText: { fontSize: 15 },
});
