/**
 * The door (D-131, D-137), for everyone new, invited or not:
 * 1. Sign in (Apple, Google or email), under "Jerry Invited You" when they came from a pass.
 * 2. Pick Your Look, then Send 5 Passes (the passes screen), or Join the Waitlist.
 * 3. The waitlist: they're in once 5 people new to MGP open their passes. The server quietly lets
 *    everyone in 24 hours after they joined; this screen never says so (owner, Dec 23).
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ART, Display, Eyebrow, GreenButton, NightOnly } from '@/components/invite';
import { T } from '@/components/night';
import { PassAvatar } from '@/components/pass-avatar';
import { SocialButtons } from '@/components/social-buttons';
import { useTheme } from '@/hooks/use-theme';
import { useAccess } from '@/lib/access';
import { useAuth } from '@/lib/auth';

/** How often the waitlist asks whether friends opened their passes */
const RECHECK_MS = 20_000;
/** Once per app launch, someone who just signed in goes straight on to Pick Your Look and Send 5 */
const door = { sentOn: false };
const goSend = () => {
  door.sentOn = true;
  router.push('/passes?from=door');
};

export default function WaitlistScreen() {
  return (
    <NightOnly>
      <WaitlistScreenBody />
    </NightOnly>
  );
}

function WaitlistScreenBody() {
  const c = useTheme();
  const { isGuest } = useAuth();
  const { me, inviter, refresh } = useAccess();
  const opened = Math.min(me?.accepted ?? 0, 5);

  // Signed in with email (or came back to the app) before sending anything: on to the next step
  useEffect(() => {
    if (!isGuest && me && !me.guest && me.sent === 0 && !door.sentOn) goSend();
  }, [isGuest, me]);

  // Friends open their passes while this screen is up: let them in without a restart
  useEffect(() => {
    if (isGuest) return;
    const t = setInterval(() => {
      refresh();
    }, RECHECK_MS);
    return () => clearInterval(t);
  }, [isGuest, refresh]);

  if (isGuest) {
    const first = inviter?.first_name;
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Image source={ART.ticket} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 470, opacity: 0.28 }} contentFit="cover" contentPosition={{ top: '40%' }} />
        <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, paddingHorizontal: 20, paddingBottom: 8 }}>
          <View style={{ flex: 1 }} />
          <View style={{ alignItems: 'center', gap: 10 }}>
            {inviter ? <PassAvatar url={inviter.avatar_url} initials={inviter.initials} size={72} /> : null}
            <Eyebrow>Invite Only</Eyebrow>
            <Display size={60}>{first ? `${first} Invited You` : 'Claim Your Spot'}</Display>
            <T size={16} style={{ color: c.textSecondary, textAlign: 'center', lineHeight: 22, maxWidth: 300 }}>Sign in to claim your spot</T>
          </View>
          <View style={{ flex: 1 }} />
          <View style={{ gap: 12 }}>
            <SocialButtons onDone={goSend} />
            <Pressable onPress={() => router.push('/sign-in')} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 10 }}>
              <T size={15} weight="semibold" style={{ opacity: 0.7 }}>Continue with Email</T>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Image source={ART.ticket} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 470, opacity: 0.28 }} contentFit="cover" contentPosition={{ top: '40%' }} />
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, paddingHorizontal: 20, paddingBottom: 8 }}>
        <View style={{ flex: 1 }} />
        <View style={{ alignItems: 'center', gap: 10 }}>
          <Eyebrow>Waitlist</Eyebrow>
          <Display size={70}>{"You're on the List"}</Display>
          <T size={20} weight="semibold" style={{ marginTop: 8 }}>Skip the line</T>
          <T size={16} style={{ color: c.textSecondary, textAlign: 'center', lineHeight: 22, maxWidth: 300 }}>{"Once 5 friends open your passes, you're in"}</T>
          <Eyebrow style={{ color: opened > 0 ? c.brand : c.text, marginTop: 6 }}>{`${opened} of 5 opened`}</Eyebrow>
        </View>
        <View style={{ flex: 1 }} />
        <View style={{ gap: 4 }}>
          <GreenButton label="Send Passes" onPress={goSend} />
          <Pressable onPress={() => router.push('/sign-in')} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 12 }}>
            <T size={14} style={{ color: c.textTertiary }}>Already a member? <T size={14} weight="semibold" style={{ color: c.text }}>Sign In</T></T>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}
