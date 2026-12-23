/**
 * You're In (D-131): right after a friend's pass lets you in. The foil ticket with their picture,
 * "Jerry got you in", then Pick Friends opens the last step (send 5 passes).
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ART, Display, GreenButton, NightOnly, PassAvatar } from '@/components/invite';
import { T } from '@/components/night';
import { Font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAccess, type Inviter } from '@/lib/access';

export default function YoureInScreen() {
  return (
    <NightOnly>
      <YoureInScreenBody />
    </NightOnly>
  );
}

function YoureInScreenBody() {
  const c = useTheme();
  const { welcomeFrom, me, clearWelcome } = useAccess();
  // Keep who it was from after the flag clears, so the screen doesn't change under you
  const [from] = useState<Inviter | null>(() => welcomeFrom ?? me?.invitedBy ?? null);

  useEffect(() => {
    clearWelcome();
  }, [clearWelcome]);

  const first = from?.first_name;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ height: 500 }}>
        <Image source={ART.ticket} style={{ position: 'absolute', inset: 0 }} contentFit="cover" contentPosition={{ top: '42%' }} accessibilityIgnoresInvertColors />
        <View style={{ position: 'absolute', left: '50%', top: '50%', width: 220, marginLeft: -110, marginTop: -78, transform: [{ rotate: '-19deg' }], alignItems: 'center', gap: 10 }}
          accessible accessibilityLabel={first ? `Admit one. You're in, from ${first}` : "Admit one. You're in"}>
          <Text style={{ fontFamily: Font.monoMedium, fontSize: 10, letterSpacing: 2.5, color: 'rgba(10,10,11,0.7)' }}>ADMIT ONE</Text>
          <Text style={{ fontFamily: Font.display, fontSize: 40, lineHeight: 40, textAlign: 'center', textTransform: 'uppercase', color: 'rgba(10,10,11,0.82)' }}>{"You're\nin"}</Text>
          <PassAvatar url={from?.avatar_url} initials={from?.initials} size={50} />
        </View>
      </View>
      <SafeAreaView edges={['bottom']} style={{ flex: 1, paddingHorizontal: 20, paddingBottom: 12 }}>
        <View style={{ alignItems: 'center', gap: 10, marginTop: -8 }}>
          <Display size={46} numberOfLines={1}>{first ? `${first} Got You In` : "You're In"}</Display>
          <T size={22} weight="semibold" style={{ color: c.textSecondary, textAlign: 'center' }}>Who gets your passes?</T>
          <T size={15} style={{ color: c.textTertiary }}>MGP is invite only</T>
        </View>
        <View style={{ flex: 1 }} />
        <GreenButton label="Pick Friends" onPress={() => router.replace('/passes?from=welcome')} />
      </SafeAreaView>
    </View>
  );
}
