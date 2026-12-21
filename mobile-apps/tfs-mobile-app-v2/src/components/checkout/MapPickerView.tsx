import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet } from 'react-native';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';

export type MapHandle = { flyTo: (lat: number, lng: number, delta?: number) => void };
type Props = {
  latitude: number;
  longitude: number;
  onMoveStart: () => void;
  onMoveEnd: (lat: number, lng: number) => void;
};

/** Full-screen Google map. Same behaviour as the existing app's address picker (Maps SDK, no Static Maps API). */
export const MapPickerView = forwardRef<MapHandle, Props>(function MapPickerView(
  { latitude, longitude, onMoveStart, onMoveEnd },
  ref,
) {
  const mapRef = useRef<MapView>(null);
  useImperativeHandle(ref, () => ({
    flyTo: (lat, lng, delta = 0.008) => {
      mapRef.current?.animateToRegion({ latitude: lat, longitude: lng, latitudeDelta: delta, longitudeDelta: delta }, 600);
    },
  }));
  return (
    <MapView
      ref={mapRef}
      provider={PROVIDER_GOOGLE}
      style={StyleSheet.absoluteFill}
      initialRegion={{ latitude, longitude, latitudeDelta: 0.05, longitudeDelta: 0.05 }}
      onRegionChange={onMoveStart}
      onRegionChangeComplete={(r) => onMoveEnd(r.latitude, r.longitude)}
      showsUserLocation
      showsMyLocationButton={false}
      showsCompass={false}
    />
  );
});
