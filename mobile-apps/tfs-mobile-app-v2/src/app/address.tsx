import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { DrawerScreen } from '@/components/common/DrawerScreen';
import { quoteDelivery } from '@/lib/geo';
import {
  autocompleteAddress,
  ParsedPlace,
  newSessionToken,
  placeDetails,
  placesConfigured,
  Prediction,
  reverseGeocode,
  staticMapUrl,
} from '@/lib/places';
import { DeliveryAddress, useStore } from '@/lib/store';
import { useFormatPrice, useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

export default function AddressScreen() {
  const router = useRouter();
  const { theme } = useTenant();
  const formatPrice = useFormatPrice();
  const branch = useStore((s) => s.branch);
  const saved = useStore((s) => s.pendingDeliveryAddress);
  const setPending = useStore((s) => s.setPendingDeliveryAddress);

  const [query, setQuery] = useState('');
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<DeliveryAddress | null>(saved);
  const session = useRef(newSessionToken());
  const near = branch?.settings?.storeLocation;

  // Debounced autocomplete.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3 || !placesConfigured) {
      setPredictions([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const res = await autocompleteAddress(q, { sessionToken: session.current, near: near ? { lat: near.lat, lng: near.lng } : undefined });
        if (!cancelled) {
          setPredictions(res);
          setError(null);
        }
      } catch (e: any) {
        if (!cancelled) setError(e?.message ?? 'Address search failed.');
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, near]);

  const toAddress = (p: ParsedPlace): DeliveryAddress => {
    const q = quoteDelivery(branch, p.lat, p.lng);
    return { ...p, deliveryFee: q.fee, distance: q.distance, outsideZone: q.outsideZone };
  };

  const pick = async (p: Prediction) => {
    setBusy(true);
    setError(null);
    try {
      const details = await placeDetails(p.placeId, session.current);
      session.current = newSessionToken(); // a session ends once details are fetched
      setSelected(toAddress(details));
      setPredictions([]);
      setQuery('');
    } catch (e: any) {
      setError(e?.message ?? 'We could not load that address.');
    } finally {
      setBusy(false);
    }
  };

  const useMyLocation = async () => {
    setBusy(true);
    setError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Location access is off. Search for your address instead.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setSelected(toAddress(await reverseGeocode(pos.coords.latitude, pos.coords.longitude)));
      setPredictions([]);
    } catch (e: any) {
      setError(e?.message ?? 'We could not find your location.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = () => {
    if (!selected || selected.outsideZone) return;
    setPending(selected);
    router.back();
  };

  const map = selected ? staticMapUrl(selected.lat, selected.lng) : null;

  return (
    <DrawerScreen title="Delivery address" onBack={() => router.back()}>
      <View style={styles.wrap}>
        {!placesConfigured && (
          <Text style={[styles.warn, type.regular, { color: theme.primary }]}>
            Address search isn't set up: add EXPO_PUBLIC_GOOGLE_MAPS_KEY to your .env and restart Expo.
          </Text>
        )}

        <View style={[styles.search, { borderColor: theme.border }]}>
          <Ionicons name="search" size={18} color={theme.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search your street address"
            placeholderTextColor={theme.muted}
            style={[styles.input, type.regular, { color: theme.ink }]}
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search address"
          />
          {busy && <ActivityIndicator color={theme.primary} />}
        </View>

        <Pressable onPress={useMyLocation} style={styles.locate} accessibilityRole="button" accessibilityLabel="Use my current location">
          <Ionicons name="locate" size={18} color={theme.primary} />
          <Text style={[styles.locateText, type.bold, { color: theme.primary }]}>Use my current location</Text>
        </Pressable>

        {!!error && <Text style={[styles.error, type.regular, { color: theme.primary }]}>{error}</Text>}

        {predictions.map((p) => (
          <Pressable
            key={p.placeId}
            onPress={() => pick(p)}
            style={[styles.pred, { borderColor: theme.border }]}
            accessibilityRole="button"
            accessibilityLabel={`${p.primary} ${p.secondary}`}
          >
            <Ionicons name="location-outline" size={20} color={theme.muted} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.predMain, type.bold, { color: theme.ink }]} numberOfLines={1}>{p.primary}</Text>
              {!!p.secondary && <Text style={[styles.predSub, type.regular, { color: theme.muted }]} numberOfLines={1}>{p.secondary}</Text>}
            </View>
          </Pressable>
        ))}

        {selected && (
          <View style={[styles.card, { borderColor: selected.outsideZone ? theme.primary : theme.border }]}>
            {!!map && <Image source={{ uri: map }} style={styles.map} resizeMode="cover" accessibilityLabel="Map preview" />}
            <Text style={[styles.addr, type.bold, { color: theme.ink }]}>{selected.formattedAddress}</Text>
            {selected.outsideZone ? (
              <Text style={[styles.quote, type.medium, { color: theme.primary }]}>
                Sorry, this address is outside {branch?.displayName || branch?.name || 'this branch'}'s delivery area ({selected.distance} km away).
              </Text>
            ) : (
              <Text style={[styles.quote, type.regular, { color: theme.muted }]}>
                {selected.distance > 0 ? `${selected.distance} km from the branch · ` : ''}Delivery {selected.deliveryFee > 0 ? formatPrice(selected.deliveryFee) : 'fee calculated at checkout'}
              </Text>
            )}
            <Pressable
              onPress={confirm}
              disabled={selected.outsideZone}
              accessibilityRole="button"
              accessibilityLabel="Confirm address"
              style={[styles.btn, { backgroundColor: selected.outsideZone ? theme.border : theme.primary }]}
            >
              <Text style={[styles.btnText, type.bold, { color: selected.outsideZone ? theme.muted : theme.white }]}>Deliver here</Text>
            </Pressable>
          </View>
        )}
      </View>
    </DrawerScreen>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: layout.screenPadding, gap: 12 },
  warn: { fontSize: 13, lineHeight: 18 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 2, borderRadius: 999, paddingHorizontal: 16, height: 50 },
  input: { flex: 1, fontSize: 15, height: '100%' },
  locate: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  locateText: { fontSize: 14 },
  error: { fontSize: 13 },
  pred: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 2 },
  predMain: { fontSize: 15 },
  predSub: { fontSize: 12, marginTop: 1 },
  card: { borderWidth: 2, borderRadius: layout.cardRadius, overflow: 'hidden', padding: 14, gap: 8, marginTop: 8 },
  map: { height: 130, borderRadius: 12, backgroundColor: '#eee', marginBottom: 4 },
  addr: { fontSize: 15, lineHeight: 21 },
  quote: { fontSize: 13, lineHeight: 18 },
  btn: { height: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  btnText: { fontSize: 15 },
});
