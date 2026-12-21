import { useEffect, useState } from 'react';
import { useStore } from './store';

/** True once the persisted store (branch, cart, ...) has been read from AsyncStorage. */
export function useStoreHydrated() {
  const [hydrated, setHydrated] = useState(() => useStore.persist.hasHydrated());
  useEffect(() => {
    const unsub = useStore.persist.onFinishHydration(() => setHydrated(true));
    setHydrated(useStore.persist.hasHydrated());
    return unsub;
  }, []);
  return hydrated;
}
