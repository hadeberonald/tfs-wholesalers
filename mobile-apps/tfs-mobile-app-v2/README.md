# TFS Mobile App v2

Expo SDK 58 + TypeScript + Expo Router. Fresh rebuild of the TFS app.

## Run it

```bash
npm install
npx expo start          # scan the QR with Expo Go, or press a / i / w
npm run typecheck       # tsc --noEmit
```

If Metro ever acts up after config changes: `npx expo start --clear`.

## Structure

```
src/
  app/                    Expo Router routes
    _layout.tsx           Root: providers + Stack
    (tabs)/_layout.tsx    Tabs with the custom floating nav
    (tabs)/index.tsx      Home
    (tabs)/shop|cart|profile.tsx
    specials.tsx          Specials page (banner target)
  components/
    nav/FloatingTabBar    Animated floating bottom nav (+ useFloatingNavInset)
    home/                 HomeHeader, NotificationsModal, CategoryStrip, TopPicksCarousel, SpecialsBanner
    common/               ProductCard (featured | normal), OptionPickerModal
  tenant/                 Multi-tenant foundation (tenant config + provider, hard-coded TFS for now)
  state/CartProvider      In-memory cart (swap for backend later)
  data/mock.ts            ALL placeholder data lives here
  theme/                  layout tokens + typography
assets/images/            Generated placeholder art (replace with real assets, keep the filenames or update data/mock.ts)
```

## Things to know

- **Colours / identity** come from `useTenant().theme`. Later, resolve the tenant from the backend and pass it to `<TenantProvider tenant={...}>` in `src/app/_layout.tsx`.
- **Arial MT Pro** is a commercial font, so it is not bundled. Until you add the font files (see the note in `src/theme/typography.ts`) the app uses Arial on iOS and the system font on Android.
- **Product card**: `<ProductCard variant="featured" | "normal" />`. "Normal product card" = `variant="normal"`.
- Notifications, products, categories and the cart are mock/in-memory; no backend is wired.
- Currency symbol is set per tenant (`currencySymbol`, currently `R`).
