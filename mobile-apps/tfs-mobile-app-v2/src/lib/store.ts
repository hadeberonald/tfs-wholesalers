import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Ported from the existing customer app store.
 * Differences from the original:
 *  - logout() doesn't call unregisterPushNotifications yet (notifications aren't ported). TODO.
 *  - setBranch() empties the cart (and the pending delivery address, whose fee is per branch) when the branch
 *    actually changes, because product ids are branch-specific.
 *  - pendingDeliveryAddress is persisted so a chosen address survives an app restart.
 */

export interface DeliveryAddress {
  name: string;
  street: string;
  city: string;
  province: string;
  postalCode: string;
  country: string;
  lat: number;
  lng: number;
  formattedAddress: string;
  deliveryFee: number;
  distance: number;
  outsideZone: boolean;
}

export interface Branch {
  _id?: string;
  id?: string;
  name: string;
  slug: string;
  displayName: string;
  status: 'active' | 'paused' | 'inactive';
  settings?: {
    storeLocation?: { lat: number; lng: number; address: string };
    contactEmail?: string;
    contactPhone?: string;
    deliveryPricing?: {
      local: number;
      localRadius: number;
      medium: number;
      mediumRadius: number;
      far: number;
      farRadius: number;
    };
  };
}

/** An address the customer keeps for quicker checkout (the delivery fee is re-quoted per branch when it's used). */
export interface SavedAddress {
  id: string;
  label: string;
  isDefault?: boolean;
  name: string;
  street: string;
  city: string;
  province: string;
  postalCode: string;
  country: string;
  lat: number;
  lng: number;
  formattedAddress: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  phone?: string;
}

/** Back-up product the customer picked in case the original runs out of stock before we pack the order. */
export interface CartAlternative {
  id: string;
  variantId?: string;
  name: string;
  variantName?: string;
  price: number;
  image: string;
  sku?: string;
}

export interface CartItem {
  id: string;
  variantId?: string;
  name: string;
  variantName?: string;
  price: number;
  originalPrice?: number;
  image: string;
  quantity: number;
  sku?: string;
  appliedSpecialId?: string;
  specialDiscount?: number;
  specialDescription?: string;
  specialType?: string;
  specialConditions?: Record<string, any>;
  isFreeItem?: boolean;
  isMultibuyBonus?: boolean;
  isBonusItem?: boolean;
  autoAdded?: boolean;
  /** Delivered only if the original is out of stock when the order is packed. */
  alternative?: CartAlternative;
  linkedToItemId?: string;
  meetsSpecialRequirement?: boolean;
  isComboItem?: boolean;
  comboId?: string;
  comboName?: string;
  comboItems?: { productName: string; quantity: number }[];
  comboItemCount?: number;
}

export interface WishlistItem {
  id: string;
  variantId?: string;
  name: string;
  variantName?: string;
  price: number;
  image: string;
  sku?: string;
  slug: string;
}

interface StoreState {
  user: User | null;
  setUser: (user: User | null) => void;
  isAuthenticated: boolean;
  branch: Branch | null;
  setBranch: (branch: Branch | null) => void;
  items: CartItem[];
  addItem: (item: CartItem) => void;
  addToCart: (item: CartItem) => void;
  removeItem: (id: string, variantId?: string) => void;
  updateQuantity: (id: string, quantity: number, variantId?: string) => void;
  clearCart: () => void;
  getTotal: () => number;
  getItemCount: () => number;
  wishlist: WishlistItem[];
  addToWishlist: (item: WishlistItem) => void;
  removeFromWishlist: (id: string, variantId?: string) => void;
  clearWishlist: () => void;
  isInWishlist: (id: string, variantId?: string) => boolean;
  pendingDeliveryAddress: DeliveryAddress | null;
  setPendingDeliveryAddress: (address: DeliveryAddress | null) => void;
  /** Saved addresses, kept per signed-in user id. */
  savedAddressesByUser: Record<string, SavedAddress[]>;
  saveAddress: (address: DeliveryAddress, label?: string) => void;
  removeSavedAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;
  logout: () => Promise<void>;
}

const NO_ADDRESSES: SavedAddress[] = [];
/** Saved addresses of the signed-in customer (stable empty array when there are none). */
export function useSavedAddresses(): SavedAddress[] {
  return useStore((s) => (s.user ? s.savedAddressesByUser[s.user.id] ?? NO_ADDRESSES : NO_ADDRESSES));
}

export const branchIdOf = (b: Branch | null | undefined) => b?._id ?? b?.id;

export const useStore = create<StoreState>()(
  persist(
    (set, get) => ({
      user: null,
      setUser: (user) => set({ user, isAuthenticated: user !== null }),

      isAuthenticated: false,

      branch: null,
      setBranch: (branch) =>
        set((state) => {
          const prev = branchIdOf(state.branch);
          const next = branchIdOf(branch);
          // Cart lines belong to one branch's catalogue.
          const switched = !!prev && !!next && prev !== next;
          // Delivery quotes are priced per branch too.
          return switched ? { branch, items: [], pendingDeliveryAddress: null } : { branch };
        }),

      items: [],

      addItem: (item) => {
        set((state) => {
          const existing = state.items.find((i) => {
            if (item.variantId) return i.id === item.id && i.variantId === item.variantId;
            return i.id === item.id && !i.variantId;
          });
          if (existing) {
            return {
              items: state.items.map((i) => {
                if (item.variantId) {
                  return i.id === item.id && i.variantId === item.variantId
                    ? { ...i, quantity: i.quantity + item.quantity, alternative: item.alternative ?? i.alternative }
                    : i;
                }
                return i.id === item.id && !i.variantId
                  ? { ...i, quantity: i.quantity + item.quantity, alternative: item.alternative ?? i.alternative }
                  : i;
              }),
            };
          }
          return { items: [...state.items, item] };
        });
      },

      addToCart: (item) => get().addItem(item),

      removeItem: (id, variantId) => {
        set((state) => ({
          items: state.items.filter((item) => {
            if (variantId) return !(item.id === id && item.variantId === variantId);
            return !(item.id === id && !item.variantId);
          }),
        }));
      },

      updateQuantity: (id, quantity, variantId) => {
        set((state) => ({
          items: state.items.map((item) => {
            if (variantId) {
              return item.id === id && item.variantId === variantId ? { ...item, quantity } : item;
            }
            return item.id === id && !item.variantId ? { ...item, quantity } : item;
          }),
        }));
      },

      clearCart: () => set({ items: [] }),

      getTotal: () => get().items.reduce((sum, item) => sum + item.price * item.quantity, 0),

      getItemCount: () => get().items.reduce((sum, item) => sum + item.quantity, 0),

      wishlist: [],

      addToWishlist: (item) => {
        set((state) => {
          const exists = state.wishlist.some((w) =>
            item.variantId ? w.id === item.id && w.variantId === item.variantId : w.id === item.id && !w.variantId,
          );
          if (exists) return state;
          return { wishlist: [...state.wishlist, item] };
        });
      },

      removeFromWishlist: (id, variantId) => {
        set((state) => ({
          wishlist: state.wishlist.filter((w) => {
            if (variantId) return !(w.id === id && w.variantId === variantId);
            return !(w.id === id && !w.variantId);
          }),
        }));
      },

      clearWishlist: () => set({ wishlist: [] }),

      isInWishlist: (id, variantId) =>
        get().wishlist.some((w) => (variantId ? w.id === id && w.variantId === variantId : w.id === id && !w.variantId)),

      pendingDeliveryAddress: null,
      setPendingDeliveryAddress: (address) => set({ pendingDeliveryAddress: address }),

      savedAddressesByUser: {},
      saveAddress: (address, label) => {
        const uid = get().user?.id;
        if (!uid) return;
        set((state) => {
          const list = state.savedAddressesByUser[uid] ?? [];
          const same = (a: { lat: number; lng: number }) =>
            Math.abs(a.lat - address.lat) < 0.00005 && Math.abs(a.lng - address.lng) < 0.00005;
          const existing = list.find(same);
          const base = {
            name: address.name, street: address.street, city: address.city, province: address.province,
            postalCode: address.postalCode, country: address.country, lat: address.lat, lng: address.lng,
            formattedAddress: address.formattedAddress,
          };
          const next: SavedAddress[] = existing
            ? list.map((a) => (a.id === existing.id ? { ...a, ...base, label: label || a.label } : a))
            : [
                ...list,
                {
                  ...base,
                  id: `addr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
                  label: label || (list.length === 0 ? 'Home' : address.street || address.name || 'Address'),
                  isDefault: list.length === 0,
                },
              ];
          return { savedAddressesByUser: { ...state.savedAddressesByUser, [uid]: next } };
        });
      },
      removeSavedAddress: (id) => {
        const uid = get().user?.id;
        if (!uid) return;
        set((state) => {
          let next = (state.savedAddressesByUser[uid] ?? []).filter((a) => a.id !== id);
          if (next.length && !next.some((a) => a.isDefault)) next = next.map((a, i) => (i === 0 ? { ...a, isDefault: true } : a));
          return { savedAddressesByUser: { ...state.savedAddressesByUser, [uid]: next } };
        });
      },
      setDefaultAddress: (id) => {
        const uid = get().user?.id;
        if (!uid) return;
        set((state) => ({
          savedAddressesByUser: {
            ...state.savedAddressesByUser,
            [uid]: (state.savedAddressesByUser[uid] ?? []).map((a) => ({ ...a, isDefault: a.id === id })),
          },
        }));
      },

      logout: async () => {
        // TODO: await unregisterPushNotifications() once notifications are ported.
        // The branch stays: v2 picks it from the customer's location, there is no manual branch screen to return to.
        await AsyncStorage.multiRemove(['user', 'auth_token', 'push_token']);
        set({ user: null, isAuthenticated: false, items: [], wishlist: [], pendingDeliveryAddress: null });
      },
    }),
    {
      name: 'tfs-customer-store',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
        branch: state.branch,
        items: state.items,
        wishlist: state.wishlist,
        pendingDeliveryAddress: state.pendingDeliveryAddress,
        savedAddressesByUser: state.savedAddressesByUser,
      }),
    },
  ),
);