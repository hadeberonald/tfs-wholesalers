import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  publicKey: string;
  email: string;
  amountKobo: number;
  reference: string;
  onSuccess: (reference: string) => void;
  onClosed: () => void;
  onError: (message: string) => void;
};

/** Web stand-in (the real form needs a native WebView): lets the payment flow be exercised in a browser. */
export function PaystackInline({ amountKobo, reference, onSuccess, onClosed }: Props) {
  return (
    <View style={styles.box}>
      <Text>Paystack form (devices only) · R{(amountKobo / 100).toFixed(2)}</Text>
      <Pressable onPress={() => onSuccess(reference)} accessibilityLabel="Simulate paid" style={styles.btn}><Text>Simulate paid</Text></Pressable>
      <Pressable onPress={onClosed} accessibilityLabel="Simulate close" style={styles.btn}><Text>Close form</Text></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#fff' },
  btn: { backgroundColor: '#eee', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
});
