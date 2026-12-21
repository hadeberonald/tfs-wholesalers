import React, { forwardRef, useImperativeHandle, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export type MapHandle = { flyTo: (lat: number, lng: number, delta?: number) => void };
type Props = {
  latitude: number;
  longitude: number;
  onMoveStart: () => void;
  onMoveEnd: (lat: number, lng: number) => void;
};

/** Web stand-in (react-native-maps is native only): lets the flow be exercised in a browser. */
export const MapPickerView = forwardRef<MapHandle, Props>(function MapPickerView({ latitude, longitude, onMoveEnd }, ref) {
  const [c, setC] = useState({ lat: latitude, lng: longitude });
  useImperativeHandle(ref, () => ({ flyTo: (lat, lng) => setC({ lat, lng }) }));
  const move = (dLat: number) => {
    const next = { lat: c.lat + dLat, lng: c.lng };
    setC(next);
    onMoveEnd(next.lat, next.lng);
  };
  return (
    <View style={[StyleSheet.absoluteFill, styles.box]}>
      <Text style={styles.text}>Map preview (devices only)</Text>
      <Text style={styles.text}>{c.lat.toFixed(4)}, {c.lng.toFixed(4)}</Text>
      <Pressable onPress={() => move(0.01)} accessibilityLabel="Nudge pin north" style={styles.btn}><Text>Nudge north</Text></Pressable>
      <Pressable onPress={() => move(0.5)} accessibilityLabel="Move pin far away" style={styles.btn}><Text>Move far away</Text></Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  box: { backgroundColor: '#e8eef2', alignItems: 'center', justifyContent: 'center', gap: 8 },
  text: { color: '#667' },
  btn: { backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
});
