import React, { createContext, useContext, useMemo } from 'react';
import { useStore } from '@/lib/store';
import { getLogoForBranchSlug } from './branchLogos';
import { DEFAULT_TENANT, Tenant } from './tenants';

const TenantContext = createContext<Tenant>(DEFAULT_TENANT);

/**
 * The active branch is the tenant identity: its name + logo come from the selected branch
 * (see lib/store). Colours are shared for now; per-branch palettes can be added to Tenant.theme later.
 */
export function TenantProvider({ children }: { children: React.ReactNode }) {
  const branch = useStore((s) => s.branch);
  const tenant = useMemo<Tenant>(
    () =>
      branch
        ? {
            ...DEFAULT_TENANT,
            id: branch.slug,
            name: branch.displayName || branch.name,
            logo: getLogoForBranchSlug(branch.slug),
          }
        : DEFAULT_TENANT,
    [branch],
  );
  return <TenantContext.Provider value={tenant}>{children}</TenantContext.Provider>;
}

export function useTenant() {
  const tenant = useContext(TenantContext);
  return { tenant, theme: tenant.theme };
}

export function useFormatPrice() {
  const { tenant } = useTenant();
  return (value: number) => `${tenant.currencySymbol}${value.toFixed(2)}`;
}
