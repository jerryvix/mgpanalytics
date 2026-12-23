/**
 * You're In (D-131, D-137): the moment the door opens (5 friends opened their passes, or the
 * waitlist let them in). The foil ticket with their own picture, then the tour.
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ART, Display, GreenButton, NightOnly, PassAvatar } from '@/components/invite';
import { T } from '@/components/night';
import { Font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAccess } from '@/lib/access';
import { passNames } from '@shared/invite/pass';

export default function YoureInScreen() {
  return (
    <NightOnly>
      <YoureInScreenBody />
    </NightOnly>
  );
}

function YoureInScreenBody() {
  const c = useTheme();
  const { me, clearWelcome } = useAccess();
  const names = passNames(me?.name);
  const opened = Math.min(me?.accepted ?? 0, 5);

  useEffect(() => {
    clearWelcome();
  }, [clearWelcome]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ height: 500 }}>
        <Image source={ART.ticket} style={{ position: 'absolute', inset: 0 }} contentFit="cover" contentPosition={{ top: '42%' }} accessibilityIgnoresInvertColors />
        <View style={{ position: 'absolute', left: '50%', top: '50%', width: 220, marginLeft: -110, marginTop: -78, transform: [{ rotate: '-19deg' }], alignItems: 'center', gap: 10 }}
          accessible accessibilityLabel="Admit one. You're in">
          <Text style={{ fontFamily: Font.monoMedium, fontSize: 10, letterSpacing: 2.5, color: 'rgba(10,10,11,0.7)' }}>ADMIT ONE</Text>
          <Text style={{ fontFamily: Font.display, fontSize: 40, lineHeight: 40, textAlign: 'center', textTransform: 'uppercase', color: 'rgba(10,10,11,0.82)' }}>{"You're\nin"}</Text>
          <PassAvatar url={me?.avatarUrl} initials={names?.initials} size={50} />
        </View>
      </View>
      <SafeAreaView edges={['bottom']} style={{ flex: 1, paddingHorizontal: 20, paddingBottom: 12 }}>
        <View style={{ alignItems: 'center', gap: 10, marginTop: -8 }}>
          <Display size={46} numberOfLines={1}>{"You're In"}</Display>
          {opened >= 5 ? <T size={22} weight="semibold" style={{ color: c.textSecondary, textAlign: 'center' }}>5 friends opened your passes</T> : null}
          <T size={15} style={{ color: c.textTertiary }}>{"Here's where everything is"}</T>
        </View>
        <View style={{ flex: 1 }} />
        <GreenButton label="Show Me Around" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </SafeAreaView>
    </View>
  );
}
