import { ImageSourcePropType } from 'react-native';

/**
 * Multi-tenant foundation.
 * Each tenant carries its own identity (name, logo, palette, currency).
 * Right now only the default TFS tenant exists and it is hard-coded; later the
 * active tenant will be resolved from the backend (login / domain / deep link)
 * and fed to <TenantProvider />.
 */
export type TenantTheme = {
  /** Brand accent: pills, nav icons, active nav pill */
  primary: string;
  /** Near-black used for text + dark surfaces */
  ink: string;
  /** Pure black: nav background, gradient end */
  black: string;
  white: string;
  /** Card borders */
  border: string;
  /** Page background */
  background: string;
  muted: string;
};

export type Tenant = {
  id: string;
  name: string;
  logo: ImageSourcePropType;
  currencySymbol: string;
  theme: TenantTheme;
};

export const DEFAULT_TENANT: Tenant = {
  id: 'tfs',
  name: 'TFS',
  logo: require('../../assets/images/logo.png'),
  currencySymbol: 'R',
  theme: {
    primary: '#ff5400',
    ink: '#1b1b1b',
    black: '#000000',
    white: '#ffffff',
    border: '#dddddd',
    background: '#ffffff',
    muted: '#8a8a8a',
  },
};
