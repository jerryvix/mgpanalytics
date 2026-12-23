/**
 * The waitlist (D-131): no pass, no way in yet. Sending 5 passes skips the line, a friend's pass
 * gets you in, and anyone with an account can sign in. The server quietly lets everyone in 24
 * hours after they joined; this screen never says so (owner, Dec 23).
 */
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ART, Display, Eyebrow, GreenButton, NightOnly } from '@/components/invite';
import { T } from '@/components/night';
import { useTheme } from '@/hooks/use-theme';
import { useAccess } from '@/lib/access';

const PROBLEM = {
  expired: 'That pass expired. Ask your friend for a new one',
  used: 'That pass was already used. Ask your friend for another',
  not_found: "That link isn't a pass. Check the link your friend sent",
} as const;

export default function WaitlistScreen() {
  return (
    <NightOnly>
      <WaitlistScreenBody />
    </NightOnly>
  );
}

function WaitlistScreenBody() {
  const c = useTheme();
  const { passProblem, acceptPassLink } = useAccess();
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<keyof typeof PROBLEM | null>(null);
  const shown = problem ?? passProblem;

  const paste = async () => {
    setChecking(true);
    try {
      const text = await Clipboard.getStringAsync();
      const outcome = await acceptPassLink(text);
      if (outcome === 'expired' || outcome === 'used' || outcome === 'not_found') setProblem(outcome);
      else if (outcome === 'error') Alert.alert("That Pass Didn't Go Through", 'Check your connection and try again');
    } catch {
      setProblem('not_found');
    } finally {
      setChecking(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Image source={ART.ticket} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 470, opacity: 0.28 }} contentFit="cover" contentPosition={{ top: '40%' }} />
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flex: 1 }} />
        <View style={{ alignItems: 'center', gap: 10 }}>
          <Eyebrow>Waitlist</Eyebrow>
          <Display size={70}>{"You're on the List"}</Display>
          <T size={20} weight="semibold" style={{ marginTop: 8 }}>Skip the line</T>
          <T size={16} style={{ color: c.textSecondary, textAlign: 'center', lineHeight: 22, maxWidth: 300 }}>{"Send 5 passes to friends and you're in right away"}</T>
          {shown ? <T size={14} style={{ color: c.warning, textAlign: 'center', marginTop: 4 }}>{PROBLEM[shown]}</T> : null}
        </View>
        <View style={{ flex: 1 }} />
        <View style={{ gap: 4 }}>
          <GreenButton label="Send 5 Passes" onPress={() => router.push('/passes?from=waitlist')} />
          {Platform.OS === 'web' ? (
            <T size={14} style={{ color: c.textTertiary, textAlign: 'center', paddingVertical: 12 }}>Have a pass? Open the link your friend sent</T>
          ) : (
            <Pressable onPress={paste} disabled={checking} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 12 }}>
              <T size={15} weight="semibold">{checking ? 'Checking Your Pass…' : 'Have a Pass? Paste the Link'}</T>
            </Pressable>
          )}
          <Pressable onPress={() => router.push('/sign-in')} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 6 }}>
            <T size={14} style={{ color: c.textTertiary }}>Already a member? <T size={14} weight="semibold" style={{ color: c.text }}>Sign In</T></T>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}
