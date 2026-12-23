/**
 * A pass card picture (D-132): one of the 10 sports avatars (shipped in the app), a photo, or
 * initials. Used on the invite screens and in the top bar's Profile button. Kept apart from
 * night.tsx and invite.tsx so both can use it.
 */
import { Image } from 'expo-image';
import { Text, View, type ViewStyle } from 'react-native';

import { avatarIdFrom, type AvatarId } from '@shared/invite/pass';
import { NightIcon } from '@/components/night-icon';
import { Font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export const AVATAR_IMAGES: Record<AvatarId, number> = {
  'high-flyer': require('@/assets/images/avatars/high-flyer.jpg'),
  'big-man': require('@/assets/images/avatars/big-man.jpg'),
  'point-guard': require('@/assets/images/avatars/point-guard.jpg'),
  'logo-shooter': require('@/assets/images/avatars/logo-shooter.jpg'),
  'veteran-qb': require('@/assets/images/avatars/veteran-qb.jpg'),
  lineman: require('@/assets/images/avatars/lineman.jpg'),
  slugger: require('@/assets/images/avatars/slugger.jpg'),
  ace: require('@/assets/images/avatars/ace.jpg'),
  'golf-pro': require('@/assets/images/avatars/golf-pro.jpg'),
  coach: require('@/assets/images/avatars/coach.jpg'),
};

export function PassAvatar({ url, initials, size = 54, ring = true, style }: { url?: string | null; initials?: string | null; size?: number; ring?: boolean; style?: ViewStyle }) {
  const c = useTheme();
  const preset = avatarIdFrom(url);
  const source = preset ? AVATAR_IMAGES[preset] : url ? { uri: url } : null;
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.surfaceRaised, borderWidth: ring ? Math.max(2, Math.round(size / 30)) : 0, borderColor: c.text, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, style]}>
      {source ? (
        <Image source={source} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityIgnoresInvertColors />
      ) : initials ? (
        <Text style={{ color: c.text, fontFamily: Font.semibold, fontSize: Math.round(size * 0.36) }}>{initials}</Text>
      ) : (
        <NightIcon name="person.fill" size={Math.round(size * 0.42)} color={c.text} />
      )}
    </View>
  );
}
