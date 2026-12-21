// lib/category-mosaic.ts
//
// The home-screen mosaic is FIXED: three tiles whose titles/copy live in the mobile app.
// The dashboard only controls each tile's photo. The copy below is here purely so the
// admin page can show which tile is which - editing it does NOT change the app.

export const MOSAIC_TILES = [
  {
    key: 'butchery',
    title: 'Butchery',
    blurb: 'Shop all meats and braai essentials',
    position: 'Tall tile (left)',
    sizeHint: 'Portrait, about 520×1000px',
    aspect: '173 / 332',
  },
  {
    key: 'produce',
    title: 'Fresh Produce',
    blurb: 'Fresh fruit & veg',
    position: 'Top right',
    sizeHint: 'Near-square, about 520×480px',
    aspect: '173 / 160',
  },
  {
    key: 'deli',
    title: 'Deli',
    blurb: 'Ready-made meals',
    position: 'Bottom right',
    sizeHint: 'Near-square, about 520×480px',
    aspect: '173 / 160',
  },
] as const;

export type MosaicKey = (typeof MOSAIC_TILES)[number]['key'];

export const MOSAIC_KEYS: MosaicKey[] = MOSAIC_TILES.map((t) => t.key);

export const isMosaicKey = (v: unknown): v is MosaicKey => MOSAIC_KEYS.includes(v as MosaicKey);