// app/checkout.tsx
// Same architecture as the existing customer app: contact number -> delivery address -> items -> promo code ->
// summary -> "Place Order" (creates the order) -> /payment. Restyled for v2, with saved addresses for quicker checkout.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  AlertCircle, CheckCircle, ChevronRight, MapPin, Package, Phone, ShoppingBag, Tag, Truck, X, XCircle,
} from '@/components/icons';
import { DrawerScreen } from '@/components/common/DrawerScreen';
import api from '@/lib/api';
import { FLAT_DELIVERY_FEE, maxRadiusOf, quoteAddress } from '@/lib/delivery';
import { useSavedAddresses, useStore, type DeliveryAddress } from '@/lib/store';
import { useFormatPrice, useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

const PHONE_KEY = 'tfs-checkout-phone';

/*
 * ── COLLECTION (switched off) ───────────────────────────────────────────────────────────────────────────────
 * Collecting from the branch is not part of this release; it will ship later as an OTA update. To bring it back:
 *
 *   1. State:   const [method, setMethod] = useState<'delivery' | 'collection'>('delivery');
 *   2. Totals:  const effectiveDeliveryFee = method === 'collection' ? 0 : (appliedPromo?.type === 'free_delivery' ? 0 : deliveryFee);
 *   3. Gates:   skip the address / out-of-range checks in placeOrder() and canCheckout when method === 'collection'.
 *   4. Body:    add `deliveryMethod: method` to orderBody and omit shippingAddress / deliveryAddress for collection.
 *   5. UI (above the "Delivery Address" card):
 *
 *      <View style={styles.segment}>
 *        {(['delivery', 'collection'] as const).map((m) => (
 *          <Pressable key={m} onPress={() => setMethod(m)} style={[styles.segBtn, method === m && styles.segBtnOn]}>
 *            <Text style={[styles.segText, method === m && styles.segTextOn]}>{m === 'delivery' ? 'Delivery' : 'Collection'}</Text>
 *          </Pressable>
 *        ))}
 *      </View>
 *      {method === 'collection' && (
 *        <View style={styles.card}>
 *          <Text>Collect from {branch?.displayName || branch?.name}</Text>
 *          <Text>{branch?.settings?.storeLocation?.address}</Text>
 *        </View>
 *      )}
 */

function specialTypeBadge(type_?: string) {
  if (!type_) return null;
  const map: Record<string, { label: string; bg: string; color: string }> = {
    buy_x_get_y: { label: 'Buy X Get Y', bg: '#d1fae5', color: '#065f46' },
    multibuy: { label: 'Multibuy', bg: '#ede9fe', color: '#5b21b6' },
    combo: { label: 'Combo', bg: '#ede9fe', color: '#5b21b6' },
    percentage_off: { label: '% Off', bg: '#fef3c7', color: '#92400e' },
    amount_off: { label: 'Amount Off', bg: '#fef3c7', color: '#92400e' },
    fixed_price: { label: 'Special Price', bg: '#fef3c7', color: '#92400e' },
    bonus: { label: 'Bonus', bg: '#d1fae5', color: '#065f46' },
    bundle: { label: 'Bundle', bg: '#ede9fe', color: '#5b21b6' },
  };
  const s = map[type_];
  if (!s) return null;
  return (
    <View style={[styles.specialBadge, { backgroundColor: s.bg }]}>
      <Tag size={10} color={s.color} />
      <Text style={[styles.specialBadgeText, { color: s.color }]}>{s.label}</Text>
    </View>
  );
}

function isValidPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  return /^(0\d{9}|\+27\d{9})$/.test(cleaned);
}

interface AppliedPromo {
  id: string;
  code: string;
  type: 'free_delivery' | 'percentage' | 'fixed_amount';
  discountAppliesTo: 'delivery' | 'subtotal';
  discountAmount: number;
}

function OutOfRangeModal({
  visible, distance, maxRadius, onClose, onChangeAddress,
}: { visible: boolean; distance: number; maxRadius: number; onClose: () => void; onChangeAddress: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalIconWrap}>
            <XCircle color="#ef4444" size={44} />
          </View>
          <Text style={[styles.modalTitle, type.bold]}>Outside Delivery Zone</Text>
          <Text style={[styles.modalBody, type.regular]}>
            Your selected address is <Text style={styles.modalHighlight}>{distance.toFixed(1)} km</Text> away from our store.
            We currently only deliver within <Text style={styles.modalHighlight}>{maxRadius} km</Text>.
          </Text>
          <Text style={[styles.modalSub, type.regular]}>Please choose a closer address to continue with your order.</Text>
          <Pressable style={styles.modalPrimaryBtn} onPress={onChangeAddress} accessibilityRole="button" accessibilityLabel="Choose a different address">
            <MapPin color="#fff" size={16} />
            <Text style={[styles.modalPrimaryBtnText, type.bold]}>Choose a Different Address</Text>
          </Pressable>
          <Pressable style={styles.modalSecondaryBtn} onPress={onClose} accessibilityRole="button" accessibilityLabel="Go back">
            <Text style={[styles.modalSecondaryBtnText, type.bold]}>Go Back</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export default function CheckoutScreen() {
  const router = useRouter();
  const { theme } = useTenant();
  const formatPrice = useFormatPrice();
  const items = useStore((s) => s.items);
  const user = useStore((s) => s.user);
  const branch = useStore((s) => s.branch);
  const getTotal = useStore((s) => s.getTotal);
  const pendingDeliveryAddress = useStore((s) => s.pendingDeliveryAddress);
  const setPendingDeliveryAddress = useStore((s) => s.setPendingDeliveryAddress);
  const savedAddresses = useSavedAddresses();

  const [deliveryAddress, setDeliveryAddress] = useState<DeliveryAddress | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [phone, setPhone] = useState<string>(user?.phone || '');
  const [phoneError, setPhoneError] = useState('');
  const [showOutOfRange, setShowOutOfRange] = useState(false);

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<AppliedPromo | null>(null);
  const [promoError, setPromoError] = useState('');
  const [applyingPromo, setApplyingPromo] = useState(false);

  // One unpaid order per unchanged basket: coming back from the payment screen must not create a duplicate.
  const orderRef = useRef<{ key: string; orderId: string; orderNumber: string } | null>(null);
  const autoPicked = useRef(false);

  const maxDeliveryRadius = maxRadiusOf(branch);
  const deliveryFee = FLAT_DELIVERY_FEE;

  // Remember the phone number between orders.
  useEffect(() => {
    if (phone) return;
    AsyncStorage.getItem(PHONE_KEY).then((v) => v && setPhone((p) => p || v)).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Quicker checkout: start with the default saved address (if it is inside this branch's zone).
  useEffect(() => {
    if (autoPicked.current || deliveryAddress || pendingDeliveryAddress || savedAddresses.length === 0) return;
    autoPicked.current = true;
    const pick = savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];
    const quoted = quoteAddress(pick, branch);
    if (!quoted.outsideZone) setDeliveryAddress(quoted);
  }, [savedAddresses, branch, deliveryAddress, pendingDeliveryAddress]);

  useFocusEffect(
    useCallback(() => {
      if (pendingDeliveryAddress) {
        const addr = pendingDeliveryAddress;
        setDeliveryAddress(addr);
        setPendingDeliveryAddress(null);
        if (addr.outsideZone || (addr.distance ?? 0) > maxDeliveryRadius) setShowOutOfRange(true);
      }
    }, [pendingDeliveryAddress, maxDeliveryRadius]), // eslint-disable-line react-hooks/exhaustive-deps
  );

  const subtotal = getTotal();
  const totalSavings = items.reduce((s, i) => s + (i.specialDiscount || 0) * i.quantity, 0);

  const effectiveDeliveryFee = appliedPromo?.type === 'free_delivery' ? 0 : deliveryFee;
  const subtotalDiscount = appliedPromo && appliedPromo.type !== 'free_delivery' ? appliedPromo.discountAmount : 0;
  const total = Math.max(0, subtotal - subtotalDiscount + effectiveDeliveryFee);

  const regularItems = items.filter((i) => !i.isBonusItem && !i.isFreeItem && !i.isMultibuyBonus && !i.isComboItem);
  const bonusItems = items.filter((i) => i.isBonusItem || i.isFreeItem || i.isMultibuyBonus);
  const comboItems = items.filter((i) => i.isComboItem);

  const addressOutOfRange = !!deliveryAddress && (deliveryAddress.outsideZone || (deliveryAddress.distance ?? 0) > maxDeliveryRadius);

  const handleApplyPromo = async () => {
    const code = promoInput.trim();
    if (!code) {
      setPromoError('Please enter a promo code');
      return;
    }
    const branchId = branch?._id || branch?.id;
    if (!branchId) {
      setPromoError('Branch not loaded — please try again');
      return;
    }
    setApplyingPromo(true);
    setPromoError('');
    try {
      const res = await api.post('/api/promo-codes/validate', { branchId, code, subtotal, email: user?.email });
      const data = res.data;
      setAppliedPromo({
        id: data.promoCode.id,
        code: data.promoCode.code,
        type: data.promoCode.type,
        discountAppliesTo: data.discountAppliesTo,
        discountAmount: data.discountAmount,
      });
      setPromoInput('');
    } catch (e: any) {
      setAppliedPromo(null);
      setPromoError(e?.response?.data?.error || 'Invalid promo code');
    } finally {
      setApplyingPromo(false);
    }
  };

  const placeOrder = async () => {
    const trimmedPhone = phone.trim();
    if (!trimmedPhone) {
      setPhoneError('Please enter your phone number so we can contact you about your delivery.');
      return;
    }
    if (!isValidPhone(trimmedPhone)) {
      setPhoneError('Please enter a valid South African mobile number (e.g. 082 123 4567).');
      return;
    }
    setPhoneError('');

    if (!deliveryAddress) {
      Alert.alert('Delivery Address Required', 'Please select a delivery address before continuing.');
      return;
    }
    if (addressOutOfRange) {
      setShowOutOfRange(true);
      return;
    }
    if (!user) {
      Alert.alert('Sign In Required', 'Please sign in to place an order.');
      return;
    }
    if (!branch?._id && !branch?.id) {
      Alert.alert('Branch Error', 'Could not determine your branch. Please restart the app.');
      return;
    }
    if (items.length === 0) {
      Alert.alert('Empty Cart', 'Your cart is empty.');
      return;
    }

    setPlacingOrder(true);
    AsyncStorage.setItem(PHONE_KEY, trimmedPhone).catch(() => {});
    try {
      const branchId = branch._id || branch.id;

      const orderItems = items.map((item) => ({
        productId: item.id,
        variantId: item.variantId,
        name: item.name,
        variantName: item.variantName,
        price: item.price,
        originalPrice: item.originalPrice ?? item.price,
        quantity: item.quantity,
        image: item.image,
        sku: item.sku || '',
        appliedSpecialId: item.appliedSpecialId,
        specialDiscount: item.specialDiscount,
        specialDescription: item.specialDescription,
        specialType: item.specialType,
        specialConditions: item.specialConditions,
        meetsSpecialRequirement: item.meetsSpecialRequirement,
        isFreeItem: item.isFreeItem || false,
        isMultibuyBonus: item.isMultibuyBonus || false,
        isBonusItem: item.isBonusItem || false,
        autoAdded: item.autoAdded || false,
        // Back-up product: delivered only if this item is out of stock when the order is packed.
        alternative: item.alternative
          ? {
              productId: item.alternative.id,
              variantId: item.alternative.variantId,
              name: item.alternative.name,
              variantName: item.alternative.variantName,
              price: item.alternative.price,
              sku: item.alternative.sku || '',
              image: item.alternative.image,
            }
          : undefined,
        linkedToItemId: item.linkedToItemId,
        isComboItem: item.isComboItem || false,
        comboId: item.comboId,
        comboName: item.comboName,
        comboItems: item.comboItems,
      }));

      const orderBody = {
        userId: user.id,
        branchId,
        customerName: user.name ?? '',
        customerEmail: user.email ?? '',
        customerInfo: { name: user.name, email: user.email, phone: trimmedPhone },
        items: orderItems,
        shippingAddress: {
          address: deliveryAddress.formattedAddress,
          lat: deliveryAddress.lat,
          lng: deliveryAddress.lng,
          city: deliveryAddress.city,
          province: deliveryAddress.province,
          postalCode: deliveryAddress.postalCode,
          street: deliveryAddress.street,
          name: deliveryAddress.name,
          country: deliveryAddress.country,
        },
        subtotal: parseFloat(subtotal.toFixed(2)),
        deliveryFee: parseFloat(effectiveDeliveryFee.toFixed(2)),
        // Promo details: /api/orders uses this to bump usedCount and log a promoCodeUsages record.
        promoCode: appliedPromo
          ? {
              id: appliedPromo.id,
              code: appliedPromo.code,
              type: appliedPromo.type,
              discountAppliesTo: appliedPromo.discountAppliesTo,
              discountAmount: appliedPromo.discountAppliesTo === 'delivery' ? deliveryFee - effectiveDeliveryFee : subtotalDiscount,
            }
          : null,
        total: parseFloat(total.toFixed(2)),
        totalSavings: parseFloat(totalSavings.toFixed(2)),
        deliveryAddress: deliveryAddress.formattedAddress,
        deliveryDistance: deliveryAddress.distance,
        deliveryNotes: '',
        paymentMethod: 'card',
        paymentStatus: 'pending',
        status: 'payment_pending',
        orderSource: 'mobile_app',
      };

      const key = JSON.stringify([orderItems.map((i) => [i.productId, i.variantId, i.quantity, i.price]), deliveryAddress.lat, deliveryAddress.lng, trimmedPhone, appliedPromo?.code, total]);
      let orderId: string;
      let orderNumber: string;
      if (orderRef.current?.key === key) {
        ({ orderId, orderNumber } = orderRef.current);
      } else {
        const res = await api.post('/api/orders', orderBody);
        if (!res.data.success) throw new Error(res.data.error || 'Failed to create order');
        ({ orderId, orderNumber } = res.data);
        orderRef.current = { key, orderId, orderNumber };
      }
      router.push(`/payment?orderId=${orderId}&amount=${total.toFixed(2)}&orderNumber=${encodeURIComponent(orderNumber)}`);
    } catch (e: any) {
      console.error('[Checkout] placeOrder error:', e);
      Alert.alert('Order Failed', e?.response?.data?.error || e?.message || 'Something went wrong. Please try again.');
    } finally {
      setPlacingOrder(false);
    }
  };

  const renderItem = (item: (typeof items)[0], index: number) => {
    const isBonus = item.isBonusItem || item.isFreeItem || item.isMultibuyBonus;
    const isCombo = item.isComboItem;
    const linePrice = isBonus ? 0 : item.price * item.quantity;
    return (
      <View
        key={`${item.id}-${item.variantId}-${index}`}
        style={[styles.itemRow, { borderColor: theme.border }, isBonus && styles.itemRowBonus, isCombo && styles.itemRowCombo]}
      >
        {item.image ? (
          <Image source={{ uri: item.image }} style={styles.itemImg} />
        ) : (
          <View style={[styles.itemImg, styles.itemImgPlaceholder]}><Package color="#d1d5db" size={18} /></View>
        )}
        <View style={{ flex: 1 }}>
          <View style={styles.itemNameRow}>
            <Text style={[styles.itemName, type.bold, { color: theme.ink }]} numberOfLines={1}>
              {item.name}
              {item.variantName ? <Text style={styles.itemVariant}> — {item.variantName}</Text> : null}
            </Text>
            {isBonus && (
              <View style={styles.freeBadge}><Text style={styles.freeBadgeText}>FREE</Text></View>
            )}
          </View>
          {!!item.specialType && specialTypeBadge(item.specialType)}
          {isCombo && !!item.comboItems?.length && (
            <Text style={styles.comboBreakdown} numberOfLines={2}>
              {item.comboItems.map((c) => `${c.quantity}× ${c.productName}`).join(', ')}
            </Text>
          )}
          <View style={styles.itemQtyPriceRow}>
            <Text style={[styles.itemQty, { color: theme.muted }]}>×{item.quantity}</Text>
            {item.specialDiscount ? <Text style={styles.itemOrigPrice}>{formatPrice(item.originalPrice ?? item.price)}</Text> : null}
            <Text style={[styles.itemPrice, { color: isBonus ? '#10b981' : theme.primary }, type.bold]}>
              {isBonus ? 'FREE' : formatPrice(linePrice)}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  // ── Guards ────────────────────────────────────────────────────────────────
  if (!user) {
    return (
      <DrawerScreen title="Checkout" onBack={() => router.back()}>
        <View style={styles.centerState}>
          <ShoppingBag color="#d1d5db" size={64} />
          <Text style={[styles.centerTitle, type.bold, { color: theme.ink }]}>Sign in to check out</Text>
          <Pressable style={[styles.cta, { backgroundColor: theme.primary }]} onPress={() => router.replace('/login')} accessibilityRole="button" accessibilityLabel="Sign in">
            <Text style={[styles.ctaText, type.bold]}>Sign In</Text>
          </Pressable>
        </View>
      </DrawerScreen>
    );
  }
  if (items.length === 0) {
    return (
      <DrawerScreen title="Checkout" onBack={() => router.back()}>
        <View style={styles.centerState}>
          <ShoppingBag color="#d1d5db" size={64} />
          <Text style={[styles.centerTitle, type.bold, { color: theme.ink }]}>Your cart is empty</Text>
          <Pressable style={[styles.cta, { backgroundColor: theme.primary }]} onPress={() => router.replace('/(tabs)')}>
            <Text style={[styles.ctaText, type.bold]}>Go Shopping</Text>
          </Pressable>
        </View>
      </DrawerScreen>
    );
  }

  const phoneValid = isValidPhone(phone.trim());
  const canCheckout = !!deliveryAddress && !addressOutOfRange && !placingOrder && phoneValid;

  const footer = (
    <View style={[styles.footer, { borderColor: theme.border, backgroundColor: theme.white }]}>
      {!phone.trim() && (
        <View style={styles.footerWarning}>
          <AlertCircle color="#f59e0b" size={14} />
          <Text style={styles.footerWarningText}>Enter your phone number to continue</Text>
        </View>
      )}
      {!!phone.trim() && !phoneValid && (
        <View style={styles.footerWarning}>
          <AlertCircle color="#ef4444" size={14} />
          <Text style={[styles.footerWarningText, { color: '#ef4444' }]}>Phone number is not valid</Text>
        </View>
      )}
      {!deliveryAddress && (
        <View style={styles.footerWarning}>
          <AlertCircle color="#f59e0b" size={14} />
          <Text style={styles.footerWarningText}>Select a delivery address to continue</Text>
        </View>
      )}
      {addressOutOfRange && (
        <Pressable style={styles.footerWarning} onPress={() => setShowOutOfRange(true)}>
          <AlertCircle color="#ef4444" size={14} />
          <Text style={[styles.footerWarningText, { color: '#ef4444' }]}>Address is outside our delivery zone · Tap for info</Text>
        </Pressable>
      )}
      <Pressable
        style={[styles.placeOrderBtn, { backgroundColor: canCheckout ? theme.primary : '#d1d5db' }]}
        onPress={placeOrder}
        disabled={!canCheckout}
        accessibilityRole="button"
        accessibilityLabel="Place order"
      >
        {placingOrder ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Text style={[styles.placeOrderBtnText, type.bold]}>Place Order — {formatPrice(total)}</Text>
            <ChevronRight color="#fff" size={20} />
          </>
        )}
      </Pressable>
    </View>
  );

  return (
    <>
      <OutOfRangeModal
        visible={showOutOfRange}
        distance={deliveryAddress?.distance ?? 0}
        maxRadius={maxDeliveryRadius}
        onClose={() => setShowOutOfRange(false)}
        onChangeAddress={() => {
          setShowOutOfRange(false);
          router.push('/address-picker');
        }}
      />

      <DrawerScreen title="Checkout" onBack={() => router.back()} footer={footer}>
        <View style={styles.wrap}>
          {/* Phone */}
          <View style={[styles.card, { borderColor: theme.border }]}>
            <Text style={[styles.sectionTitle, type.bold, { color: theme.ink }]}>Contact Number</Text>
            <Text style={[styles.phoneSubtitle, type.regular]}>We'll use this to contact you about your delivery.</Text>
            <View
              style={[
                styles.phoneInputWrap,
                phoneError ? styles.phoneInputWrapError : phoneValid && phone.trim() ? styles.phoneInputWrapValid : null,
              ]}
            >
              <Phone size={18} color={phoneError ? '#ef4444' : phoneValid && phone.trim() ? '#10b981' : '#9ca3af'} />
              <TextInput
                style={[styles.phoneInput, type.medium]}
                placeholder="e.g. 082 123 4567"
                placeholderTextColor="#9ca3af"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={(t) => { setPhone(t); if (phoneError) setPhoneError(''); }}
                returnKeyType="done"
                maxLength={13}
                accessibilityLabel="Phone number"
              />
              {phoneValid && phone.trim() ? <CheckCircle size={18} color="#10b981" /> : null}
            </View>
            {!!phoneError && (
              <View style={styles.errorRow}>
                <AlertCircle size={13} color="#ef4444" />
                <Text style={styles.errorText}>{phoneError}</Text>
              </View>
            )}
          </View>

          {/* Address */}
          <View style={[styles.card, { borderColor: theme.border }]}>
            <Text style={[styles.sectionTitle, type.bold, { color: theme.ink }]}>Delivery Address</Text>

            {savedAddresses.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow} keyboardShouldPersistTaps="handled">
                {savedAddresses.map((a) => {
                  const on = !!deliveryAddress && Math.abs(deliveryAddress.lat - a.lat) < 0.00005 && Math.abs(deliveryAddress.lng - a.lng) < 0.00005;
                  return (
                    <Pressable
                      key={a.id}
                      onPress={() => {
                        const q = quoteAddress(a, branch);
                        setDeliveryAddress(q);
                        if (q.outsideZone) setShowOutOfRange(true);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Use saved address ${a.label}`}
                      style={[styles.chip, on && { backgroundColor: theme.ink, borderColor: theme.ink }]}
                    >
                      <MapPin color={on ? '#fff' : theme.primary} size={13} />
                      <Text style={[styles.chipText, type.bold, { color: on ? '#fff' : theme.ink }]} numberOfLines={1}>{a.label}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {deliveryAddress ? (
              <Pressable
                style={[styles.addressSelected, addressOutOfRange && styles.addressSelectedError]}
                onPress={() => router.push('/address-picker')}
                accessibilityRole="button"
                accessibilityLabel="Change delivery address"
              >
                <View style={styles.addressIconWrap}>
                  <MapPin color={addressOutOfRange ? '#ef4444' : theme.primary} size={18} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.addressStreet, type.bold]} numberOfLines={1}>{deliveryAddress.street || deliveryAddress.name}</Text>
                  <Text style={[styles.addressCity, type.regular]} numberOfLines={1}>
                    {[deliveryAddress.city, deliveryAddress.province, deliveryAddress.postalCode].filter(Boolean).join(', ')}
                  </Text>
                  {addressOutOfRange ? (
                    <Pressable onPress={() => setShowOutOfRange(true)} style={styles.outsideZoneTap}>
                      <AlertCircle size={12} color="#ef4444" />
                      <Text style={styles.outsideZoneText}>{deliveryAddress.distance.toFixed(1)} km – outside delivery area · Tap for info</Text>
                    </Pressable>
                  ) : (
                    <Text style={[styles.deliveryFeeInline, { color: theme.primary }]}>
                      {deliveryAddress.distance.toFixed(1)} km · Delivery: {formatPrice(deliveryFee)}
                    </Text>
                  )}
                </View>
                <ChevronRight color="#9ca3af" size={18} />
              </Pressable>
            ) : (
              <Pressable
                style={[styles.addressEmpty, { borderColor: theme.primary }]}
                onPress={() => router.push('/address-picker')}
                accessibilityRole="button"
                accessibilityLabel="Select delivery address"
              >
                <MapPin color={theme.primary} size={20} />
                <Text style={[styles.addressEmptyText, type.bold, { color: theme.primary }]}>Select delivery address</Text>
                <ChevronRight color="#9ca3af" size={18} />
              </Pressable>
            )}
          </View>

          {/* Items */}
          <View style={[styles.card, { borderColor: theme.border }]}>
            <Text style={[styles.sectionTitle, type.bold, { color: theme.ink }]}>Your Items ({items.length})</Text>
            {regularItems.map((item, i) => renderItem(item, i))}
            {comboItems.length > 0 && (
              <>
                <View style={styles.groupDivider}><Text style={styles.groupDividerText}>📦 Combo Items</Text></View>
                {comboItems.map((item, i) => renderItem(item, i + 1000))}
              </>
            )}
            {bonusItems.length > 0 && (
              <>
                <View style={styles.groupDivider}><Text style={styles.groupDividerText}>🎁 Free Bonus Items</Text></View>
                {bonusItems.map((item, i) => renderItem(item, i + 2000))}
              </>
            )}
          </View>

          {totalSavings > 0 && (
            <View style={styles.savingsCard}>
              <CheckCircle color="#10b981" size={18} />
              <Text style={styles.savingsText}>
                You're saving <Text style={{ fontWeight: '800' }}>{formatPrice(totalSavings)}</Text> with specials!
              </Text>
            </View>
          )}
          {bonusItems.length > 0 && (
            <View style={styles.bonusNotice}>
              <AlertCircle color="#f59e0b" size={16} />
              <Text style={styles.bonusNoticeText}>
                {bonusItems.length} free bonus item{bonusItems.length > 1 ? 's' : ''} included with your order
              </Text>
            </View>
          )}

          {/* Promo */}
          <View style={[styles.card, { borderColor: theme.border }]}>
            <View style={styles.promoHeaderRow}>
              <Tag color={theme.primary} size={16} />
              <Text style={[styles.sectionTitle, type.bold, { color: theme.ink, marginBottom: 0 }]}>Promo Code</Text>
            </View>
            {appliedPromo ? (
              <View style={styles.promoAppliedBox}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.promoAppliedCode}>{appliedPromo.code}</Text>
                  <Text style={styles.promoAppliedDesc}>
                    {appliedPromo.type === 'free_delivery' ? 'Free delivery applied' : `${formatPrice(appliedPromo.discountAmount)} off applied`}
                  </Text>
                </View>
                <Pressable onPress={() => { setAppliedPromo(null); setPromoError(''); }} style={{ padding: 6 }} accessibilityLabel="Remove promo code">
                  <X color="#059669" size={18} />
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.promoInputRow}>
                  <TextInput
                    style={[styles.promoInput, type.medium]}
                    placeholder="Enter code"
                    placeholderTextColor="#9ca3af"
                    autoCapitalize="characters"
                    value={promoInput}
                    onChangeText={(t) => { setPromoInput(t.toUpperCase()); if (promoError) setPromoError(''); }}
                    returnKeyType="done"
                    onSubmitEditing={handleApplyPromo}
                    accessibilityLabel="Promo code"
                  />
                  <Pressable
                    onPress={handleApplyPromo}
                    disabled={applyingPromo || !promoInput.trim()}
                    style={[styles.promoApplyBtn, { backgroundColor: theme.ink }, (applyingPromo || !promoInput.trim()) && { opacity: 0.5 }]}
                    accessibilityRole="button"
                    accessibilityLabel="Apply promo code"
                  >
                    {applyingPromo ? <ActivityIndicator color="#fff" size="small" /> : <Text style={[styles.promoApplyBtnText, type.bold]}>Apply</Text>}
                  </Pressable>
                </View>
                {!!promoError && (
                  <View style={styles.errorRow}>
                    <AlertCircle size={13} color="#ef4444" />
                    <Text style={styles.errorText}>{promoError}</Text>
                  </View>
                )}
              </>
            )}
          </View>

          {/* Summary */}
          <View style={[styles.card, { borderColor: theme.border }]}>
            <Text style={[styles.sectionTitle, type.bold, { color: theme.ink }]}>Order Summary</Text>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotal</Text>
              <Text style={[styles.summaryValue, type.bold]}>{formatPrice(subtotal)}</Text>
            </View>
            {totalSavings > 0 && (
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: '#10b981' }]}>Specials Savings</Text>
                <Text style={[styles.summaryValue, type.bold, { color: '#10b981' }]}>-{formatPrice(totalSavings)}</Text>
              </View>
            )}
            {subtotalDiscount > 0 && (
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: '#10b981' }]}>Promo Discount</Text>
                <Text style={[styles.summaryValue, type.bold, { color: '#10b981' }]}>-{formatPrice(subtotalDiscount)}</Text>
              </View>
            )}
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Delivery</Text>
              {appliedPromo?.type === 'free_delivery' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={styles.deliveryStrike}>{formatPrice(deliveryFee)}</Text>
                  <Text style={[styles.summaryValue, type.bold, { color: '#10b981' }]}>FREE</Text>
                </View>
              ) : (
                <Text style={[styles.summaryValue, type.bold]}>{formatPrice(effectiveDeliveryFee)}</Text>
              )}
            </View>
            <View style={[styles.summaryRow, styles.summaryTotal, { borderColor: theme.border }]}>
              <Text style={[styles.summaryTotalLabel, type.bold]}>Total</Text>
              <Text style={[styles.summaryTotalValue, type.bold, { color: theme.primary }]}>{formatPrice(total)}</Text>
            </View>
          </View>

          <View style={styles.deliveryInfoRow}>
            <Truck color="#6b7280" size={16} />
            <Text style={styles.deliveryInfoText}>Delivered by TFS Wholesalers.</Text>
          </View>
        </View>
      </DrawerScreen>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: layout.screenPadding, gap: 14 },
  centerState: { alignItems: 'center', gap: 14, padding: 32 },
  centerTitle: { fontSize: 20 },
  cta: { borderRadius: 999, paddingHorizontal: 32, height: 50, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: '#fff', fontSize: 16 },

  card: { borderWidth: 2, borderRadius: layout.cardRadius, padding: 16 },
  sectionTitle: { fontSize: 16, marginBottom: 12 },

  phoneSubtitle: { fontSize: 12, color: '#6b7280', marginTop: -6, marginBottom: 12 },
  phoneInputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: '#e5e7eb',
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#f9fafb',
  },
  phoneInputWrapError: { borderColor: '#ef4444', backgroundColor: '#fef2f2' },
  phoneInputWrapValid: { borderColor: '#10b981', backgroundColor: '#f0fdf4' },
  phoneInput: { flex: 1, fontSize: 15, color: '#1f2937' },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  errorText: { fontSize: 12, color: '#ef4444', flex: 1 },

  chipRow: { gap: 8, paddingBottom: 12 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 999, backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#e5e7eb',
  },
  chipText: { fontSize: 13, maxWidth: 140 },

  addressSelected: {
    flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff7f3',
    borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#fed7aa',
  },
  addressSelectedError: { backgroundColor: '#fef2f2', borderColor: '#fca5a5' },
  addressIconWrap: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#fed7aa' },
  addressStreet: { fontSize: 14, color: '#1f2937' },
  addressCity: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  deliveryFeeInline: { fontSize: 12, fontWeight: '600', marginTop: 3 },
  outsideZoneTap: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  outsideZoneText: { fontSize: 12, color: '#ef4444', fontWeight: '600' },
  addressEmpty: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderStyle: 'dashed', borderRadius: 14, padding: 16 },
  addressEmptyText: { flex: 1, fontSize: 14 },

  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, borderBottomWidth: 1 },
  itemRowBonus: { backgroundColor: '#f0fdf4', borderRadius: 10, paddingHorizontal: 8, marginHorizontal: -8 },
  itemRowCombo: { backgroundColor: '#f5f3ff', borderRadius: 10, paddingHorizontal: 8, marginHorizontal: -8 },
  itemImg: { width: 48, height: 48, borderRadius: 10, backgroundColor: '#f3f4f6' },
  itemImgPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  itemNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemName: { flex: 1, fontSize: 13 },
  itemVariant: { color: '#9ca3af', fontWeight: '400' },
  freeBadge: { backgroundColor: '#d1fae5', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  freeBadgeText: { fontSize: 10, fontWeight: '800', color: '#065f46' },
  specialBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, alignSelf: 'flex-start', marginTop: 4 },
  specialBadgeText: { fontSize: 10, fontWeight: '700' },
  comboBreakdown: { fontSize: 11, color: '#7c3aed', marginTop: 3 },
  itemQtyPriceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  itemQty: { fontSize: 12, fontWeight: '600' },
  itemOrigPrice: { fontSize: 11, color: '#9ca3af', textDecorationLine: 'line-through' },
  itemPrice: { fontSize: 14 },
  groupDivider: { marginVertical: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  groupDividerText: { fontSize: 12, fontWeight: '700', color: '#6b7280' },

  savingsCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#f0fdf4', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#bbf7d0' },
  savingsText: { flex: 1, fontSize: 13, color: '#15803d' },
  bonusNotice: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fffbeb', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#fde68a' },
  bonusNoticeText: { flex: 1, fontSize: 13, color: '#92400e' },

  promoHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  promoAppliedBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f0fdf4', borderWidth: 1.5, borderColor: '#bbf7d0', borderRadius: 12, padding: 14 },
  promoAppliedCode: { fontSize: 14, fontWeight: '700', color: '#065f46' },
  promoAppliedDesc: { fontSize: 12, color: '#059669', marginTop: 2 },
  promoInputRow: { flexDirection: 'row', gap: 8 },
  promoInput: { flex: 1, fontSize: 14, color: '#1f2937', borderWidth: 1.5, borderColor: '#e5e7eb', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#f9fafb' },
  promoApplyBtn: { borderRadius: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  promoApplyBtnText: { color: '#fff', fontSize: 13 },

  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  summaryLabel: { fontSize: 14, color: '#6b7280' },
  summaryValue: { fontSize: 14, color: '#1f2937' },
  summaryTotal: { borderTopWidth: 2, paddingTop: 12, marginTop: 4, marginBottom: 0 },
  summaryTotalLabel: { fontSize: 16, color: '#1f2937' },
  summaryTotalValue: { fontSize: 22 },
  deliveryStrike: { fontSize: 13, color: '#9ca3af', textDecorationLine: 'line-through' },

  deliveryInfoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 4 },
  deliveryInfoText: { flex: 1, fontSize: 12, color: '#9ca3af', lineHeight: 18 },

  footer: { borderTopWidth: 2, paddingHorizontal: layout.screenPadding, paddingTop: 12, paddingBottom: 18, gap: 8 },
  footerWarning: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  footerWarningText: { fontSize: 12, color: '#f59e0b', fontWeight: '600' },
  placeOrderBtn: { borderRadius: 999, height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  placeOrderBtnText: { color: '#fff', fontSize: 16 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  modalCard: { backgroundColor: '#fff', borderRadius: 24, padding: 28, width: '100%', alignItems: 'center' },
  modalIconWrap: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#fee2e2', alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  modalTitle: { fontSize: 20, color: '#1f2937', marginBottom: 10, textAlign: 'center' },
  modalBody: { fontSize: 14, color: '#4b5563', textAlign: 'center', lineHeight: 22, marginBottom: 8 },
  modalHighlight: { fontWeight: '700', color: '#ef4444' },
  modalSub: { fontSize: 13, color: '#9ca3af', textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  modalPrimaryBtn: { backgroundColor: '#ff5400', borderRadius: 999, height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', marginBottom: 8 },
  modalPrimaryBtnText: { color: '#fff', fontSize: 15 },
  modalSecondaryBtn: { paddingVertical: 12, width: '100%', alignItems: 'center' },
  modalSecondaryBtnText: { color: '#6b7280', fontSize: 14 },
});