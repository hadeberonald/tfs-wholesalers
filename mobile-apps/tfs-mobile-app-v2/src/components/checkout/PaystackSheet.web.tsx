import React, { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTenant } from '@/tenant/TenantProvider';
import { type } from '@/theme/typography';

type Props = { visible: boolean; url: string | null; onCancel: () => void; onFinished: (reference?: string) => void };

/** Web preview only (react-native-webview has no web build): pay in a new tab, then confirm here. */
export function PaystackSheet({ visible, url, onCancel, onFinished }: Props) {
  const { theme } = useTenant();
  useEffect(() => {
    if (visible && url && typeof window !== 'undefined') window.open(url, '_blank');
  }, [visible, url]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: theme.white }]}>
          <Text style={[styles.title, type.bold, { color: theme.ink }]}>Complete your payment</Text>
          <Text style={[styles.body, type.regular, { color: theme.muted }]}>
            Paystack opened in a new tab. Come back here when you have finished paying.
          </Text>
          <Pressable onPress={() => onFinished()} style={[styles.btn, { backgroundColor: theme.primary }]} accessibilityRole="button">
            <Text style={[styles.btnText, type.bold, { color: theme.white }]}>I've paid</Text>
          </Pressable>
          <Pressable onPress={onCancel} style={[styles.btn, { borderWidth: 2, borderColor: theme.border }]} accessibilityRole="button">
            <Text style={[styles.btnText, type.bold, { color: theme.ink }]}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: { width: '100%', maxWidth: 420, borderRadius: 28, padding: 24, gap: 12 },
  title: { fontSize: 20 },
  body: { fontSize: 14, lineHeight: 20 },
  btn: { height: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 15 },
});
