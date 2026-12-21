// app/payment.tsx
// In-app payment screen. Same flow as the existing app (initialize -> Paystack form -> verify with retries ->
// mark order paid -> stock check / auto-refund -> order tracking), plus one-tap payment with a saved card.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, CheckCircle, Lock, Package, RefreshCw, Shield, XCircle, CreditCard } from '@/components/icons';
import { PaystackInline } from '@/components/checkout/PaystackInline';
import { DrawerScreen } from '@/components/common/DrawerScreen';
import { cardBrandLabel, fetchSavedCards, type SavedCard } from '@/lib/saved-cards';
import api from '@/lib/api';
import { useStore } from '@/lib/store';
import { useFormatPrice, useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

type Status = 'loading' | 'choosing' | 'initializing' | 'webview' | 'verifying' | 'failed' | 'refunding';

interface OrderSummaryItem {
  name: string;
  quantity: number;
  price: number;
  variantName?: string;
  inStock: boolean;
}

interface PaystackSession {
  publicKey: string;
  amountKobo: number;
  reference: string;
}

export default function PaymentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useTenant();
  const formatPrice = useFormatPrice();
  const params = useLocalSearchParams<{ orderId: string; amount: string; orderNumber: string }>();

  const user = useStore((s) => s.user);
  const clearCart = useStore((s) => s.clearCart);

  const [status, setStatus] = useState<Status>('loading');
  const [session, setSession] = useState<PaystackSession | null>(null);
  const [reference, setReference] = useState('');
  const [orderItems, setOrderItems] = useState<OrderSummaryItem[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [cards, setCards] = useState<SavedCard[]>([]);
  const [selected, setSelected] = useState<string>('new');
  const verifyAbortRef = useRef<AbortController | null>(null);
  const started = useRef(false);

  const orderId = params?.orderId || '';
  const amount = parseFloat(params?.amount || '0');
  const orderNumber = params?.orderNumber || '';

  // Hardware back: blocked while a payment is in flight; inside the card form it counts as closing the form.
  useEffect(() => {
    const onBackPress = () => {
      if (status === 'verifying' || status === 'refunding') {
        Alert.alert('Please Wait', 'Your payment is being processed. Please do not go back.', [{ text: 'OK' }]);
        return true;
      }
      if (status === 'webview') {
        setSession(null);
        handleVerify(reference);
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [status, reference]);

  useEffect(() => {
    if (orderId) loadOrderItems();
    return () => { verifyAbortRef.current?.abort(); };
  }, [orderId]);

  // Saved cards decide the first screen: with cards the customer chooses, without them we go straight to the card form.
  useEffect(() => {
    if (started.current || !orderId) return;
    if (!user?.email) {
      Alert.alert('Sign In Required', 'Please sign in to complete your payment.');
      router.back();
      return;
    }
    started.current = true;
    (async () => {
      const list = user.id ? await fetchSavedCards(user.id) : [];
      setCards(list);
      if (list.length > 0) {
        setSelected(list[0].id);
        setStatus('choosing');
      } else {
        initPayment();
      }
    })();
  }, [orderId, user?.email]);

  const loadOrderItems = async () => {
    try {
      const res = await api.get(`/api/orders/${orderId}`);
      setOrderItems(
        (res.data.order?.items || []).map((i: any) => ({
          name: i.name, quantity: i.quantity, price: i.price, variantName: i.variantName, inStock: true,
        })),
      );
    } catch {}
  };

  const initPayment = async (authorizationCode?: string) => {
    if (!user?.email) return;
    setStatus('initializing');
    try {
      const res = await api.post('/api/payment/initialize', {
        orderId,
        email: user.email,
        ...(authorizationCode ? { authorizationCode } : {}),
      });
      if (!res.data.success) throw new Error(res.data.error || 'Initialization failed');

      setReference(res.data.reference);

      if (res.data.charged) {
        await handleVerify(res.data.reference);
        return;
      }
      setSession({
        publicKey: res.data.publicKey,
        amountKobo: res.data.amountKobo ?? Math.round(amount * 100),
        reference: res.data.reference,
      });
      setStatus('webview');
    } catch (e: any) {
      setStatus('failed');
      setErrorMessage(e?.response?.data?.error || e?.message || 'Could not start payment. Please try again.');
    }
  };

  const onPayPressed = () => {
    const card = cards.find((c) => c.id === selected);
    initPayment(card?.authorizationCode);
  };

  /**
   * clearCart() empties the in-memory cart, but the persisted copy is written asynchronously. We patch the stored
   * snapshot ourselves BEFORE navigating so a rehydration on the next screen can't bring the old cart back.
   */
  const clearCartAndNavigate = async (destination: string) => {
    clearCart();
    try {
      const STORE_KEY = 'tfs-customer-store';
      const raw = await AsyncStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.state) {
          parsed.state.items = [];
          await AsyncStorage.setItem(STORE_KEY, JSON.stringify(parsed));
        }
      }
    } catch (e) {
      console.warn('[clearCartAndNavigate] AsyncStorage patch failed:', e);
    }
    router.replace(destination as any);
  };

  const handleVerify = async (ref: string) => {
    setStatus('verifying');

    verifyAbortRef.current?.abort();
    const abortCtrl = new AbortController();
    verifyAbortRef.current = abortCtrl;

    const RETRY_DELAYS = [3000, 4000, 5000, 6000, 8000, 8000, 8000, 10000];
    const MAX_ATTEMPTS = RETRY_DELAYS.length + 1;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      if (abortCtrl.signal.aborted) return;

      if (attempt > 0) {
        const delay = RETRY_DELAYS[Math.min(attempt - 1, RETRY_DELAYS.length - 1)];
        await new Promise<void>((resolve, reject) => {
          const t = setTimeout(resolve, delay);
          abortCtrl.signal.addEventListener('abort', () => { clearTimeout(t); reject(new Error('aborted')); });
        }).catch(() => null);
        if (abortCtrl.signal.aborted) return;
      }

      try {
        const res = await api.post('/api/payment/verify', { reference: ref });

        if (res.status === 202 || res.data.pending || res.data.retryable) continue;

        if (!res.data.verified && res.data.retryable === false) {
          throw Object.assign(new Error(res.data.error || 'Verification failed'), { retryable: false });
        }

        if (res.data.verified) {
          if (abortCtrl.signal.aborted) return;

          // Mark the order paid (this also triggers the confirmation email on the server)
          try {
            await api.patch(`/api/orders/${orderId}`, { status: 'pending', paymentStatus: 'paid', paymentReference: ref });
          } catch (patchErr: any) {
            console.error('[Verify] Failed to patch order status:', patchErr?.message);
          }

          const stockChecks = await checkStock();
          const outOfStock = stockChecks.filter((i) => !i.inStock);

          if (outOfStock.length > 0) {
            const refundTotal = outOfStock.reduce((s, i) => s + i.price * i.quantity, 0);
            setStatus('refunding');
            await processRefund(ref, refundTotal, outOfStock);
          } else {
            await clearCartAndNavigate(`/order-preparing?orderId=${orderId}`);
          }
          return;
        }

        if (attempt < MAX_ATTEMPTS - 1) continue;
        throw new Error(res.data.error || 'Unexpected verification response');
      } catch (e: any) {
        if (abortCtrl.signal.aborted || e.message === 'aborted') return;

        const serverData = e?.response?.data;
        const httpStatus = e?.response?.status;
        const isRetryable = serverData?.retryable === true || httpStatus === 202 || e?.retryable === true;

        if (isRetryable && attempt < MAX_ATTEMPTS - 1) continue;

        setStatus('failed');
        setErrorMessage(
          serverData?.error || e?.message || `Payment verification failed. If you were charged, contact support with reference: ${ref}`,
        );
        return;
      }
    }

    if (abortCtrl.signal.aborted) return;
    setStatus('failed');
    setErrorMessage(`Verification timed out. If you were charged, contact support with reference: ${ref}`);
  };

  const checkStock = async (): Promise<OrderSummaryItem[]> => {
    const result: OrderSummaryItem[] = [];
    for (const item of orderItems) {
      try {
        const res = await api.get('/api/products/check-stock', { params: { name: item.name } });
        result.push({ ...item, inStock: res.data.inStock !== false });
      } catch {
        result.push({ ...item, inStock: true });
      }
    }
    return result;
  };

  const processRefund = async (ref: string, refundAmt: number, items: OrderSummaryItem[]) => {
    try {
      await api.post('/api/payment/refund', {
        reference: ref, amount: refundAmt, reason: `Out of stock: ${items.map((i) => i.name).join(', ')}`, orderId,
      });
      await api.patch(`/api/orders/${orderId}`, {
        partialRefund: true, refundAmount: refundAmt, outOfStockItems: items.map((i) => i.name),
      });
    } catch (e) {
      console.error('[processRefund] Refund API failed:', e);
    }
    await clearCartAndNavigate(`/order-preparing?orderId=${orderId}`);
  };

  const guardedBack = () => {
    if (status === 'verifying' || status === 'refunding') {
      Alert.alert('Please Wait', 'Your payment is being processed. Please do not go back.', [{ text: 'OK' }]);
      return;
    }
    router.back();
  };

  // ── Card form (Paystack's secure fields, inside our own screen) ───────────
  if (status === 'webview' && session) {
    return (
      <View style={[styles.full, { backgroundColor: theme.white, paddingTop: insets.top }]}>
        <View style={[styles.webHeader, { borderColor: theme.border }]}>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Go back" style={styles.webBack}>
            <ChevronLeft color={theme.ink} size={24} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[styles.webTitle, type.bold, { color: theme.ink }]}>Secure payment</Text>
            <Text style={[styles.webSub, type.regular, { color: theme.muted }]}>Order {orderNumber} · {formatPrice(amount)}</Text>
          </View>
          <View style={styles.lockBadge}>
            <Lock color="#065f46" size={13} />
            <Text style={[styles.lockText, type.bold]}>SSL</Text>
          </View>
        </View>
        <PaystackInline
          publicKey={session.publicKey}
          email={user?.email ?? ''}
          amountKobo={session.amountKobo}
          reference={session.reference}
          onSuccess={(ref) => { setSession(null); handleVerify(ref); }}
          // Closing the form fires whether the customer cancelled or the payment finished without the callback,
          // so we always verify the reference we already have.
          onClosed={() => { setSession(null); handleVerify(session.reference); }}
          onError={(m) => { setSession(null); setStatus('failed'); setErrorMessage(m); }}
        />
      </View>
    );
  }

  // ── Failed ────────────────────────────────────────────────────────────────
  if (status === 'failed') {
    return (
      <DrawerScreen title="Payment" onBack={() => router.back()}>
        <View style={styles.center}>
          <View style={styles.failCircle}><XCircle color="#ef4444" size={64} /></View>
          <Text style={[styles.resultTitle, type.bold, { color: theme.ink }]}>Payment failed</Text>
          <Text style={[styles.resultSub, type.regular, { color: theme.muted }]}>{errorMessage || 'Something went wrong. Please try again.'}</Text>
          <Pressable
            style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            accessibilityRole="button"
            accessibilityLabel="Try again"
            onPress={() => {
              verifyAbortRef.current?.abort();
              setErrorMessage('');
              if (cards.length > 0) setStatus('choosing');
              else initPayment();
            }}
          >
            <RefreshCw color="#fff" size={18} />
            <Text style={[styles.primaryText, type.bold]}>Try again</Text>
          </Pressable>
          <Pressable onPress={() => router.replace('/(tabs)')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancel order">
            <Text style={[styles.cancel, type.bold]}>Cancel order</Text>
          </Pressable>
        </View>
      </DrawerScreen>
    );
  }

  const busy = status === 'loading' || status === 'initializing' || status === 'verifying' || status === 'refunding';
  const processingLabel =
    status === 'verifying' ? 'Confirming your payment…' : status === 'refunding' ? 'Processing refund…' : 'Preparing your payment…';
  const processingSub =
    status === 'refunding'
      ? "Some items were out of stock. We're issuing an automatic refund."
      : status === 'verifying'
        ? 'Your payment is being confirmed. This only takes a moment.'
        : 'Please do not close this screen.';

  return (
    <DrawerScreen title="Payment" onBack={guardedBack}>
      <View style={styles.wrap}>
        <View style={[styles.card, { borderColor: theme.border }]}>
          <View style={styles.cardHead}>
            <Package color={theme.primary} size={20} />
            <Text style={[styles.cardTitle, type.bold, { color: theme.ink }]}>Order {orderNumber}</Text>
          </View>
          {orderItems.map((item, i) => (
            <View key={i} style={styles.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemName, type.bold, { color: theme.ink }]} numberOfLines={2}>
                  {item.name}{item.variantName ? ` — ${item.variantName}` : ''}
                </Text>
                <Text style={[styles.itemQty, type.regular, { color: theme.muted }]}>Qty: {item.quantity}</Text>
              </View>
              <Text style={[styles.itemPrice, type.bold, { color: theme.ink }]}>{formatPrice(item.price * item.quantity)}</Text>
            </View>
          ))}
          <View style={[styles.rule, { backgroundColor: theme.border }]} />
          <View style={styles.totalRow}>
            <Text style={[styles.totalLabel, type.bold, { color: theme.ink }]}>Total</Text>
            <Text style={[styles.totalAmount, type.bold, { color: theme.primary }]}>{formatPrice(amount)}</Text>
          </View>
        </View>

        {status === 'choosing' && (
          <>
            <Text style={[styles.section, type.bold, { color: theme.ink }]}>Pay with</Text>
            {cards.map((c) => {
              const on = selected === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setSelected(c.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${cardBrandLabel(c.brand)} ending ${c.last4}`}
                  style={[styles.method, { borderColor: on ? theme.primary : theme.border }]}
                >
                  <CreditCard color={theme.ink} size={22} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemName, type.bold, { color: theme.ink }]}>{cardBrandLabel(c.brand)} •••• {c.last4}</Text>
                    {!!c.expMonth && <Text style={[styles.itemQty, type.regular, { color: theme.muted }]}>Expires {c.expMonth}/{c.expYear.slice(-2)}</Text>}
                  </View>
                  <View style={[styles.radio, { borderColor: on ? theme.primary : theme.border }]}>
                    {on && <View style={[styles.radioDot, { backgroundColor: theme.primary }]} />}
                  </View>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setSelected('new')}
              accessibilityRole="radio"
              accessibilityState={{ selected: selected === 'new' }}
              accessibilityLabel="Use a different card"
              style={[styles.method, { borderColor: selected === 'new' ? theme.primary : theme.border }]}
            >
              <CreditCard color={theme.ink} size={22} />
              <Text style={[styles.itemName, type.bold, { color: theme.ink, flex: 1 }]}>Use a different card</Text>
              <View style={[styles.radio, { borderColor: selected === 'new' ? theme.primary : theme.border }]}>
                {selected === 'new' && <View style={[styles.radioDot, { backgroundColor: theme.primary }]} />}
              </View>
            </Pressable>
            <Pressable
              onPress={onPayPressed}
              accessibilityRole="button"
              accessibilityLabel="Pay now"
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              <Lock color="#fff" size={16} />
              <Text style={[styles.primaryText, type.bold]}>Pay {formatPrice(amount)}</Text>
            </Pressable>
          </>
        )}

        <View style={styles.security}>
          <Shield color="#10b981" size={16} />
          <Text style={[styles.securityText, type.regular]}>
            Payments are processed securely by Paystack. Your card details are never stored on our servers.
          </Text>
        </View>
        <View style={styles.trustRow}>
          {['256-bit SSL', 'PCI-DSS', 'ZAR Secured'].map((label) => (
            <View key={label} style={[styles.trustBadge, { borderColor: theme.border }]}>
              <Lock color={theme.muted} size={12} />
              <Text style={[styles.trustLabel, type.bold, { color: theme.muted }]}>{label}</Text>
            </View>
          ))}
        </View>

        {busy && (
          <View style={[styles.processing, { borderColor: theme.border }]}>
            <ActivityIndicator color={theme.primary} size="large" />
            <Text style={[styles.processingTitle, type.bold, { color: theme.ink }]}>{processingLabel}</Text>
            <Text style={[styles.processingText, type.regular, { color: theme.muted }]}>{processingSub}</Text>
          </View>
        )}
      </View>
    </DrawerScreen>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1 },
  wrap: { paddingHorizontal: layout.screenPadding, gap: 12 },
  center: { alignItems: 'center', paddingHorizontal: 28, gap: 12 },
  failCircle: { width: 108, height: 108, borderRadius: 54, backgroundColor: '#fee2e2', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  resultTitle: { fontSize: 24 },
  resultSub: { fontSize: 15, textAlign: 'center', lineHeight: 22, marginBottom: 12 },
  primaryBtn: { height: 52, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'stretch', marginTop: 4 },
  primaryText: { color: '#fff', fontSize: 16 },
  cancel: { color: '#ef4444', fontSize: 15, paddingVertical: 12 },
  card: { borderWidth: 2, borderRadius: layout.cardRadius, padding: 16 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  cardTitle: { fontSize: 16 },
  itemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 12 },
  itemName: { fontSize: 14 },
  itemQty: { fontSize: 12, marginTop: 2 },
  itemPrice: { fontSize: 14 },
  rule: { height: 2, marginVertical: 10 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: 16 },
  totalAmount: { fontSize: 22 },
  section: { fontSize: 18, marginTop: 6 },
  method: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderRadius: layout.cardRadius, padding: 14 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  security: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: '#f0fdf4', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#bbf7d0' },
  securityText: { flex: 1, fontSize: 12, color: '#15803d', lineHeight: 18 },
  trustRow: { flexDirection: 'row', gap: 8 },
  trustBadge: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 12, paddingVertical: 10, borderWidth: 2 },
  trustLabel: { fontSize: 11 },
  processing: { borderWidth: 2, borderRadius: layout.cardRadius, padding: 28, alignItems: 'center', gap: 10, marginTop: 4 },
  processingTitle: { fontSize: 18, textAlign: 'center' },
  processingText: { fontSize: 13, textAlign: 'center', lineHeight: 20 },
  webHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 2 },
  webBack: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  webTitle: { fontSize: 16 },
  webSub: { fontSize: 12 },
  lockBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#d1fae5', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  lockText: { fontSize: 11, color: '#065f46' },
});
