/**
 * Pieces for the invite screens (D-131, D-133): the Anton display type, pass card pictures, foil
 * pass slots and the two buttons. Anton is for these screens only; the rest of the app stays Geist
 * (D-049). The art (a foil ticket, a fan of tickets, stadium lights) was made in Gamma.
 */
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View, type TextStyle, type ViewStyle } from 'react-native';

import { Icon, T } from '@/components/night';
import { Font } from '@/constants/theme';
import { SchemeOverride, useTheme } from '@/hooks/use-theme';

export { AVATAR_IMAGES, PassAvatar } from '@/components/pass-avatar';

export const ART = {
  ticket: require('@/assets/images/invite/ticket.jpg'),
  fan: require('@/assets/images/invite/fan.jpg'),
  lights: require('@/assets/images/invite/lights.jpg'),
};

/** Invite screens are always the night look, whatever the phone's setting (their art is made for black) */
export function NightOnly({ children }: { children: ReactNode }) {
  return (
    <SchemeOverride value="dark">
      <StatusBar style="light" />
      {children}
    </SchemeOverride>
  );
}

/** Tall condensed uppercase headline */
export function Display({ children, size = 46, style, numberOfLines }: { children: ReactNode; size?: number; style?: TextStyle; numberOfLines?: number }) {
  const c = useTheme();
  return (
    <Text numberOfLines={numberOfLines} adjustsFontSizeToFit={!!numberOfLines} minimumFontScale={0.6} accessibilityRole="header"
      style={[{ color: c.text, fontFamily: Font.display, fontSize: size, lineHeight: Math.round(size * 1.08), textTransform: 'uppercase', textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}

/** Small spaced-out caps label */
export function Eyebrow({ children, style }: { children: ReactNode; style?: TextStyle }) {
  const c = useTheme();
  return (
    <Text style={[{ color: c.textSecondary, fontFamily: Font.monoMedium, fontSize: 12, letterSpacing: 3, textTransform: 'uppercase', textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}

/** One of the 5 pass slots: a foil ticket when sent, dashed and numbered when open */
export function PassSlot({ n, filled, label }: { n: number; filled: boolean; label: string }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 8, flex: 1 }} accessible accessibilityLabel={filled ? `Pass ${n}, ${label}` : `Pass ${n}, open`}>
      {filled ? (
        <View style={{ width: 56, height: 74, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(47,227,138,0.55)', alignItems: 'center', justifyContent: 'center', shadowColor: c.brand, shadowOpacity: 0.45, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } }}>
          <Image source={ART.ticket} style={{ position: 'absolute', width: 300, height: 537, left: -122, top: -230 }} contentFit="cover" />
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(4,20,11,0.75)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="checkmark" size={14} color={c.brand} weight="bold" />
          </View>
        </View>
      ) : (
        <View style={{ width: 56, height: 74, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#3A3A3D', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: Font.display, fontSize: 30, color: '#5A5A5F' }}>{n}</Text>
        </View>
      )}
      <T size={12.5} style={{ color: filled ? c.text : c.textTertiary }}>{filled ? label : `Pass ${n}`}</T>
    </View>
  );
}

export function GreenButton({ label, onPress, busy, disabled, style }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean; style?: ViewStyle }) {
  const c = useTheme();
  const off = disabled || busy;
  return (
    <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off, busy: !!busy }}
      style={({ pressed }) => [{ height: 54, borderRadius: 27, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : pressed ? 0.85 : 1 }, style]}>
      {busy ? <ActivityIndicator color={c.onBrand} /> : <T size={17} weight="bold" style={{ color: c.onBrand }}>{label}</T>}
    </Pressable>
  );
}

export function QuietButton({ label, onPress, style }: { label: string; onPress: () => void; style?: ViewStyle }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[{ alignItems: 'center', paddingVertical: 12 }, style]} hitSlop={6}>
      <T size={15} weight="medium" style={{ color: c.textTertiary }}>{label}</T>
    </Pressable>
  );
}
