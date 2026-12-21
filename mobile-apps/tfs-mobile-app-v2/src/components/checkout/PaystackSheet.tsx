import React from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useTenant } from '@/tenant/TenantProvider';
import { type } from '@/theme/typography';

type Props = {
  visible: boolean;
  url: string | null;
  /** The customer closed the sheet without finishing. */
  onCancel: () => void;
  /** Paystack redirected to the callback url: payment finished (success OR failure; the server decides). */
  onFinished: (reference?: string) => void;
};

/** Paystack's hosted checkout inside a WebView. The callback redirect is intercepted, never loaded. */
export function PaystackSheet({ visible, url, onCancel, onFinished }: Props) {
  const { theme } = useTenant();
  const insets = useSafeAreaInsets();

  const handle = (target: string): boolean => {
    if (target.includes('/checkout/callback')) {
      const m = /[?&](?:reference|trxref)=([^&#]+)/.exec(target);
      onFinished(m ? decodeURIComponent(m[1]) : undefined);
      return false; // don't load our web app's page
    }
    if (target.startsWith('https://standard.paystack.co/close')) {
      onCancel();
      return false;
    }
    return true;
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <View style={[styles.root, { backgroundColor: theme.white }]}>
        <View style={[styles.header, { paddingTop: insets.top + 8, backgroundColor: theme.ink }]}>
          <Pressable onPress={onCancel} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancel payment">
            <Ionicons name="close" size={26} color={theme.white} />
          </Pressable>
          <Text style={[styles.title, type.bold, { color: theme.white }]}>Secure payment</Text>
          <Ionicons name="lock-closed" size={18} color={theme.white} />
        </View>
        {url && (
          <WebView
            source={{ uri: url }}
            style={styles.web}
            startInLoadingState
            renderLoading={() => <ActivityIndicator color={theme.primary} style={StyleSheet.absoluteFill} />}
            javaScriptEnabled
            domStorageEnabled
            setSupportMultipleWindows={false}
            onShouldStartLoadWithRequest={(req) => handle(req.url)}
            onNavigationStateChange={(nav) => {
              // Android doesn't always call onShouldStartLoadWithRequest for redirects.
              handle(nav.url);
            }}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 14 },
  title: { fontSize: 17 },
  web: { flex: 1 },
});
