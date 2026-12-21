import React, { useEffect, useState } from 'react';
import { Image, ImageStyle, StyleProp, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

type Props = {
  uri?: string;
  style?: StyleProp<ImageStyle>;
  resizeMode?: 'contain' | 'cover';
  placeholderSize?: number;
  placeholderColor?: string;
};

/** Network image that shows a neutral placeholder when there is no URL or it fails to load. */
export function RemoteImage({ uri, style, resizeMode = 'contain', placeholderSize = 32, placeholderColor = '#c4c4c4' }: Props) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);

  if (!uri || failed) {
    return (
      <View style={[style as StyleProp<ViewStyle>, { alignItems: 'center', justifyContent: 'center' }]}>
        <Ionicons name="image-outline" size={placeholderSize} color={placeholderColor} />
      </View>
    );
  }
  return <Image source={{ uri }} style={style} resizeMode={resizeMode} onError={() => setFailed(true)} />;
}
