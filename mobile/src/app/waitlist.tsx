/**
 * The door (D-131, D-137), for everyone new, invited or not:
 * 1. Sign in (Apple, Google or email), under "Jerry Invited You" when they came from a pass.
 * 2. Pick Your Look, then Send 5 Passes (the passes screen), or Join the Waitlist.
 * 3. The waitlist: sending 5 passes lets them in right away (D-140). The server quietly lets
 *    everyone in 24 hours after they joined; this screen never says so (owner, Dec 23).
 */
import { Image } from 'expo-image';
import { router, useIsFocused } from 'expo-router';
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

/** How often the waitlist asks whether the door opened */
const RECHECK_MS = 20_000;
/** Once per app launch, someone who just signed in goes straight on to Pick Your Look and Send 5 */
const door = { sentOn: false };
const goSend = () => {
  // Apple or Google sign-in and the effect below can both get here: one push only (QA, Dec 23)
  if (door.sentOn) return;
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
  const sent = Math.min(me?.sent ?? 0, 5);
  const focused = useIsFocused();

  // Signed in with email (or came back to the app) before sending anything: on to the next step.
  // Only once the sign-in sheet has closed: pushing over it made its own close pop the wrong
  // screen and hid any sign-up error (QA, Dec 23)
  useEffect(() => {
    if (focused && !isGuest && me && !me.guest && me.sent === 0 && !door.sentOn) goSend();
  }, [focused, isGuest, me]);

  // The waitlist may open while this screen is up: let them in without a restart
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
          <Display size={70}>{"You're on the List"}</Display>
          <T size={20} weight="semibold" style={{ marginTop: 8 }}>Skip the line</T>
          <T size={16} style={{ color: c.textSecondary, textAlign: 'center', lineHeight: 22, maxWidth: 300 }}>{"Send 5 passes and you're in right away"}</T>
          <Eyebrow style={{ color: sent > 0 ? c.brand : c.text, marginTop: 6 }}>{`${sent} of 5 sent`}</Eyebrow>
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
