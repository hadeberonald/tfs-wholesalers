import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { locateNearestBranch } from '@/lib/branch-location';
import { switchAppIcon } from '@/lib/app-icon';
import { Branch, branchIdOf, useStore } from '@/lib/store';
import { getIconKeyForBranchSlug } from '@/tenant/branchIcons';
import { useTenant } from '@/tenant/TenantProvider';
import { layout } from '@/theme/layout';
import { type } from '@/theme/typography';

/** Re-check the location at launch and when returning to the app, at most this often. */
const RECHECK_MS = 30 * 60 * 1000;

/**
 * Keeps the app identity in step with where the customer is:
 *  1. the home-screen icon always matches the active branch;
 *  2. at launch and on return to the app the nearest branch is re-resolved quietly (no permission
 *     prompt, errors ignored). A new nearest branch is applied silently when the cart is empty;
 *     with items in the cart the customer is asked first, because the cart belongs to one branch.
 * Logo / name / catalogue follow automatically: they are all derived from the stored branch.
 */
export function BranchSync() {
  const { theme } = useTenant();
  const branch = useStore((s) => s.branch);
  const setBranch = useStore((s) => s.setBranch);
  const [proposal, setProposal] = useState<Branch | null>(null);
  const declinedId = useRef<string | undefined>(undefined);
  const lastCheck = useRef(0);
  const checking = useRef(false);

  // 1. Icon follows the branch.
  const slug = branch?.slug;
  useEffect(() => {
    switchAppIcon(getIconKeyForBranchSlug(slug));
  }, [slug]);

  // 2. Location follows the customer.
  const check = useCallback(async () => {
    if (checking.current || Date.now() - lastCheck.current < RECHECK_MS) return;
    checking.current = true;
    try {
      const nearest = await locateNearestBranch({ prompt: false });
      lastCheck.current = Date.now();
      const state = useStore.getState();
      const nextId = branchIdOf(nearest);
      if (nextId === branchIdOf(state.branch)) {
        setBranch(nearest); // same branch: just refresh its settings (delivery pricing, address...)
      } else if (state.items.length === 0) {
        setBranch(nearest);
      } else if (declinedId.current !== nextId) {
        setProposal(nearest);
      }
    } catch {
      // Offline / location off / permission not granted: keep the current branch.
    } finally {
      checking.current = false;
    }
  }, [setBranch]);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, [check]);

  return (
    <Modal visible={!!proposal} transparent animationType="fade" onRequestClose={() => setProposal(null)}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: theme.white }]}>
          <Text style={[styles.title, type.bold, { color: theme.ink }]}>You're near a different branch</Text>
          <Text style={[styles.body, type.regular, { color: theme.muted }]}>
            {`${proposal?.displayName || proposal?.name} is now closest to you. Switching will show that branch's products and prices and empty your cart.`}
          </Text>
          <Pressable
            onPress={() => {
              if (proposal) setBranch(proposal);
              setProposal(null);
            }}
            style={[styles.btn, { backgroundColor: theme.primary }]}
            accessibilityRole="button"
          >
            <Text style={[styles.btnText, type.bold, { color: theme.white }]}>Switch branch</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              declinedId.current = branchIdOf(proposal);
              setProposal(null);
            }}
            style={[styles.btn, styles.btnOutline, { borderColor: theme.border }]}
            accessibilityRole="button"
          >
            <Text style={[styles.btnText, type.bold, { color: theme.ink }]}>Stay here</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: { width: '100%', borderRadius: 28, padding: 24, gap: 12 },
  title: { fontSize: 20 },
  body: { fontSize: 14, lineHeight: 20, marginBottom: 6 },
  btn: { height: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  btnOutline: { borderWidth: layout.cardBorder },
  btnText: { fontSize: 15 },
});
