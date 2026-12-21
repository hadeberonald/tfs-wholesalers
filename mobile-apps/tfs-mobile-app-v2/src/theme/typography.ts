import { Platform, TextStyle } from 'react-native';

/**
 * Brand font: Arial MT Pro (commercial Monotype font, so the files are not bundled).
 *
 * To enable it:
 *  1. Drop the .ttf files in assets/fonts/ (e.g. ArialMTPro-Regular.ttf, ArialMTPro-Bold.ttf)
 *  2. Register them in src/app/_layout.tsx via expo-font's useFonts
 *  3. Set FONT_FAMILY below to the registered names
 *
 * Until then we fall back to Arial on iOS and the system font (Roboto) on Android/web.
 */
const FONT_FAMILY = {
  regular: Platform.select({ ios: 'Arial', default: undefined }),
  bold: Platform.select({ ios: 'Arial', default: undefined }),
};

export const type = {
  regular: { fontFamily: FONT_FAMILY.regular, fontWeight: '400' } as TextStyle,
  medium: { fontFamily: FONT_FAMILY.regular, fontWeight: '500' } as TextStyle,
  bold: { fontFamily: FONT_FAMILY.bold, fontWeight: '700' } as TextStyle,
};
