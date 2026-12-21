import { ImageSourcePropType } from 'react-native';

/** Still-static placeholder content. Products, categories and specials now come from the API. */

export type MosaicItem = { id: string; title: string; subtitle: string; image: ImageSourcePropType };
export type AppNotification = { id: string; title: string; body: string; time: string; read: boolean };

export const initialNotifications: AppNotification[] = [
  { id: 'n1', title: 'Weekly specials are live', body: 'New deals just dropped. Tap the banner on the home screen to take a look.', time: '2h ago', read: false },
  { id: 'n2', title: 'Your order is on the way', body: 'Order #1042 has left the store and will arrive shortly.', time: '5h ago', read: false },
  { id: 'n3', title: 'Back in stock', body: 'Cold Brew Coffee Can is available again.', time: 'Yesterday', read: false },
  { id: 'n4', title: 'Welcome to TFS', body: 'Thanks for downloading the app. Browse categories to get started.', time: '3 days ago', read: true },
];

export const mosaicTiles: [MosaicItem, MosaicItem, MosaicItem] = [
  { id: 'butchery', title: 'Butchery', subtitle: 'Shop all meats and braai essentials', image: require('../../assets/images/mosaic-butchery.jpg') },
  { id: 'produce', title: 'Fresh Produce', subtitle: 'Fresh fruit & veg', image: require('../../assets/images/mosaic-produce.jpg') },
  { id: 'deli', title: 'Deli', subtitle: 'Ready-made meals', image: require('../../assets/images/mosaic-deli.jpg') },
];
