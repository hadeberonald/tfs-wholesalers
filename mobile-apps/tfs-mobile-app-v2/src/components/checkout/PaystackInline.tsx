import React, { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

type Props = {
  publicKey: string;
  email: string;
  amountKobo: number;
  reference: string;
  onSuccess: (reference: string) => void;
  onClosed: () => void;
  onError: (message: string) => void;
};

function buildHtml(publicKey: string, email: string, amountKobo: number, reference: string) {
  // JSON.stringify keeps quotes in the values from breaking out of the script.
  const cfg = JSON.stringify({ key: publicKey, email, amount: amountKobo, currency: 'ZAR', ref: reference });
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
  <script src="https://js.paystack.co/v1/inline.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #fff; display: flex; align-items: center; justify-content: center; min-height: 100vh; font-family: -apple-system, sans-serif; }
    .loading { text-align: center; padding: 32px; }
    .loading-title { font-size: 17px; font-weight: 600; color: #1b1b1b; margin-bottom: 8px; }
    .loading-sub { font-size: 13px; color: #6b7280; }
    .spinner { width: 40px; height: 40px; border: 3px solid #f3f4f6; border-top-color: #ff5400; border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 16px; }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div class="loading">
    <div class="spinner"></div>
    <div class="loading-title">Opening secure payment\\u2026</div>
    <div class="loading-sub">Please do not close this screen</div>
  </div>
  <script>
    window.onload = function () {
      try {
        var cfg = ${cfg};
        cfg.onClose = function () {
          window.ReactNativeWebView.postMessage(JSON.stringify({ event: 'closed' }));
        };
        cfg.callback = function (response) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ event: 'success', reference: response.reference }));
        };
        PaystackPop.setup(cfg).openIframe();
      } catch (e) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ event: 'error', message: e.message }));
      }
    };
  </script>
</body>
</html>`;
}

/** Paystack's secure card form, rendered inside the app's own payment screen (card data never touches our servers). */
export function PaystackInline({ publicKey, email, amountKobo, reference, onSuccess, onClosed, onError }: Props) {
  const html = useMemo(() => buildHtml(publicKey, email, amountKobo, reference), [publicKey, email, amountKobo, reference]);

  const onMessage = (event: { nativeEvent: { data: string } }) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.event === 'success') onSuccess(msg.reference || reference);
      else if (msg.event === 'closed') onClosed();
      else if (msg.event === 'error') onError(msg.message || 'Payment encountered an error.');
    } catch {
      /* ignore non-JSON messages */
    }
  };

  return (
    <WebView
      source={{ html }}
      onMessage={onMessage}
      javaScriptEnabled
      domStorageEnabled
      startInLoadingState
      setSupportMultipleWindows={false}
      style={styles.web}
      onShouldStartLoadWithRequest={(req) => {
        const url = req.url || '';
        if (url === 'about:blank' || url.startsWith('data:') || url.includes('paystack.co')) return true;
        if (url.startsWith('http')) return false; // never navigate away from Paystack
        return true;
      }}
      renderLoading={() => (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color="#ff5400" />
          <Text style={styles.loadingText}>Loading secure checkout…</Text>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  web: { flex: 1, backgroundColor: '#fff' },
  loading: { ...(StyleSheet.absoluteFill as object), alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  loadingText: { color: '#6b7280', marginTop: 12, fontSize: 14 },
});
