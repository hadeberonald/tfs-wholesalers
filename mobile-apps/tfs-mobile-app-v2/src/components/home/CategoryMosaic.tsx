import React from 'react';
import { ImageBackground, ImageSourcePropType, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

export type MosaicTile = { id: string; title: string; subtitle: string; image: ImageSourcePropType };

const GAP = 12;
const SMALL_H = 160;
const TALL_H = SMALL_H * 2 + GAP;

type Props = { tiles: [MosaicTile, MosaicTile, MosaicTile]; onPressTile?: (t: MosaicTile) => void };

/** Rounded 3-tile grid: one tall tile on the left, two stacked tiles on the right. */
export function CategoryMosaic({ tiles, onPressTile }: Props) {
  const [tall, topRight, bottomRight] = tiles;
  return (
    <View style={styles.row}>
      <Tile tile={tall} height={TALL_H} onPress={() => onPressTile?.(tall)} style={styles.col} />
      <View style={[styles.col, { gap: GAP }]}>
        <Tile tile={topRight} height={SMALL_H} onPress={() => onPressTile?.(topRight)} />
        <Tile tile={bottomRight} height={SMALL_H} onPress={() => onPressTile?.(bottomRight)} />
      </View>
    </View>
  );
}

function Tile({
  tile,
  height,
  onPress,
  style,
}: {
  tile: MosaicTile;
  height: number;
  onPress: () => void;
  style?: object;
}) {
  const { theme } = useTenant();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={tile.title} style={[{ height }, style]}>
      <ImageBackground source={tile.image} resizeMode="cover" style={styles.tile} imageStyle={styles.tileImage}>
        {/* 180deg: transparent at the top -> black at the bottom */}
        <LinearGradient
          colors={['rgba(0,0,0,0)', '#000000']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.content}>
          <Text style={[styles.title, type.bold]} numberOfLines={1}>
            {tile.title}
          </Text>
          <Text style={[styles.sub, type.regular]} numberOfLines={2}>
            {tile.subtitle}
          </Text>
          <View style={[styles.pill, { backgroundColor: theme.primary }]}>
            <Text style={[styles.pillText, type.medium]}>View all</Text>
            <Ionicons name="chevron-forward" size={13} color="#fff" />
          </View>
        </View>
      </ImageBackground>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: GAP, marginHorizontal: layout.screenPadding },
  col: { flex: 1 },
  tile: { flex: 1, borderRadius: layout.cardRadius, overflow: 'hidden', justifyContent: 'flex-end' },
  tileImage: { borderRadius: layout.cardRadius },
  content: { padding: 12, gap: 3 },
  title: { color: '#fff', fontSize: 18 },
  sub: { color: '#fff', fontSize: 12.5, lineHeight: 16 },
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
    paddingHorizontal: 11,
    borderRadius: 999,
    marginTop: 6,
  },
  pillText: { color: '#fff', fontSize: 11 },
});
