import React from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';

/**
 * lucide-react-native look-alikes (lucide is a fork of Feather) so screens ported from the existing app keep
 * their JSX untouched. Names map to Feather glyphs: ChevronLeft -> chevron-left, Trash2 -> trash-2, ...
 * `fill` is ignored (Feather is outline-only) except for Star, which has a filled twin.
 */
type IconProps = { color?: string; size?: number; fill?: string; style?: StyleProp<TextStyle> };

const kebab = (n: string) => n.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase();

function make(name: string) {
  const glyph = kebab(name) as React.ComponentProps<typeof Feather>['name'];
  const Icon = ({ color = '#000', size = 24, style }: IconProps) => <Feather name={glyph} size={size} color={color} style={style} />;
  Icon.displayName = name;
  return Icon;
}

export const Package = make('Package');
export const CheckCircle = make('CheckCircle');
export const Clock = make('Clock');
export const ShoppingBag = make('ShoppingBag');
export const ShoppingCart = make('ShoppingCart');
export const Truck = make('Truck');
export const MapPin = make('MapPin');
export const ChevronLeft = make('ChevronLeft');
export const ChevronRight = make('ChevronRight');
export const Zap = make('Zap');
export const Home = make('Home');
export const Users = make('Users');
export const RotateCcw = make('RotateCcw');
export const RefreshCw = make('RefreshCw');
export const Shield = make('Shield');
export const XCircle = make('XCircle');
export const X = make('X');
export const Lock = make('Lock');
export const AlertCircle = make('AlertCircle');
export const Trash2 = make('Trash2');
export const Plus = make('Plus');
export const Minus = make('Minus');
export const Tag = make('Tag');
export const Gift = make('Gift');
export const User = make('User');
export const Settings = make('Settings');
export const LogOut = make('LogOut');
export const TrendingUp = make('TrendingUp');
export const Heart = make('Heart');
export const Mail = make('Mail');
export const Phone = make('Phone');
export const Eye = make('Eye');
export const EyeOff = make('EyeOff');
export const ArrowRight = make('ArrowRight');
export const Search = make('Search');
export const Navigation = make('Navigation');
export const Check = make('Check');
export const CreditCard = make('CreditCard');
export const Star = ({ color = '#000', size = 24, fill, style }: IconProps) => (
  <Ionicons name={fill && fill !== 'transparent' ? 'star' : 'star-outline'} size={size} color={color} style={style} />
);
