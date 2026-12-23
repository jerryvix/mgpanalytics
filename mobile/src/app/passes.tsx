/**
 * Passes (D-131, D-137). Two ways in:
 * - from=door: everyone new, right after signing in. Pick Your Look opens first, then Send 5
 *   Passes; the 5th pass sent lets them in (D-140). Join the Waitlist skips sending, in
 *   one tap (sending isn't required, App Review 5.1.1(v); owner: "I don't want to deter people").
 * - Profile, or once for everyone already in: your passes, 5 out at a time.
 */
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { passMessage, passNames } from '@shared/invite/pass';
import { ART, Display, Eyebrow, GreenButton, NightOnly, PassAvatar, PassSlot, QuietButton } from '@/components/invite';
import { Icon, T } from '@/components/night';
import { PassCardSheet } from '@/components/pass-card-sheet';
import { Font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAccess } from '@/lib/access';
import { rememberPassesIntro } from '@/lib/onboarding';
import { canPickFriends } from '@/lib/contacts';
import { sendPass } from '@/lib/passes';

type Mode = 'door' | 'yours';

/** Pick Your Look opens by itself once per app launch on the door */
const door = { cardAsked: false };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function PassesScreen() {
  return (
    <NightOnly>
      <PassesScreenBody />
    </NightOnly>
  );
}

function PassesScreenBody() {
  const c = useTheme();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const mode: Mode = from === 'door' || from === 'waitlist' || from === 'welcome' ? 'door' : 'yours';
  const { me, status, apply } = useAccess();
  const [cardOpen, setCardOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const sendAfterCard = useRef(false);

  const sent = me?.sent ?? 0;
  const out = me?.out ?? 0;
  const left = Math.max(0, 5 - out);
  const hasCard = !!me?.name && !!me?.avatarUrl;
  const onboarding = mode === 'door';
  const opened = me?.accepted ?? 0;
  const filled = onboarding ? Math.min(sent, 5) : Math.min(out, 5);
  const names = passNames(me?.name);

  useEffect(() => {
    rememberPassesIntro();
  }, []);

  // Just signed in: name and look first (Apple or Google may have filled them in already)
  useEffect(() => {
    if (me && mode === 'door' && !door.cardAsked) {
      // Once the screen has slid in (a newer `me` restarts the wait rather than skipping it)
      const t = setTimeout(() => {
        door.cardAsked = true;
        setCardOpen(true);
      }, 350);
      return () => clearTimeout(t);
    }
  }, [me, mode]);

  // In (the 5th pass went out): on to You're In and the tour
  useEffect(() => {
    if (mode === 'door' && status === 'in') {
      if (router.canDismiss()) router.dismissAll();
      else router.replace('/');
    }
  }, [mode, status]);

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  /** cardJustSaved: the card was saved a moment ago, so `me` may not show it yet (QA, Dec 23) */
  const send = async (cardJustSaved = false) => {
    if (!hasCard && !cardJustSaved) {
      sendAfterCard.current = true;
      setCardOpen(true);
      return;
    }
    setNote(null);
    // On an iPhone, pick friends from Contacts (D-141); elsewhere, the share sheet
    if (await canPickFriends()) {
      router.push({ pathname: '/pick-friends', params: { from: onboarding ? 'door' : 'yours' } });
      return;
    }
    setSending(true);
    // Alert does nothing on the web, so the web app shows the message under the button (D-143)
    const tell = (title: string, message: string) => (Platform.OS === 'web' ? setNote(message) : Alert.alert(title, message));
    const r = await sendPass();
    setSending(false);
    if (r.kind === 'sent' || r.kind === 'copied') {
      apply(r.state);
      if (r.kind === 'copied') setNote('Link copied. Paste it in a text to a friend');
    } else if (r.kind === 'no_passes') {
      tell('All 5 Passes Are Out', 'A pass comes back when a friend opens it, or after 24 hours');
    } else if (r.kind === 'error') {
      tell("Your Pass Didn't Send", r.message);
    }
  };

  const head = onboarding
    ? { title: 'Send 5 Passes', sub: "Send 5 and you're in" }
    : { title: `${plural(left, 'Pass', 'Passes')} Left`, sub: "Send passes to friends who aren't on MGP yet. A pass comes back if it isn't opened in 24 hours" };

  const buttonLabel = left === 0
    ? 'All 5 Passes Are Out'
    : onboarding && sent < 5 ? `Send Pass ${sent + 1}` : 'Send a Pass';

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <Image source={ART.lights} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 420, opacity: 0.4 }} contentFit="cover" contentPosition="top" />
      {mode === 'yours' ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
          <Pressable accessibilityLabel="Back" onPress={leave} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="chevron.left" size={18} />
          </Pressable>
        </View>
      ) : null}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: mode === 'yours' ? 4 : 28, paddingBottom: 24, gap: 22 }}>
        <View style={{ gap: 12 }}>
          <Display size={50}>{head.title}</Display>
          <T size={16} style={{ color: c.textSecondary, textAlign: 'center', lineHeight: 22 }}>{head.sub}</T>
          {mode === 'yours' && opened > 0 ? (
            <Eyebrow style={{ color: c.brand }}>{`${plural(opened, 'friend', 'friends')} opened your passes`}</Eyebrow>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {[1, 2, 3, 4, 5].map((n) => <PassSlot key={n} n={n} filled={n <= filled} label={onboarding ? 'Sent' : 'Out'} />)}
        </View>

        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Eyebrow style={{ textAlign: 'left' }}>What Your Friend Gets</Eyebrow>
            <Pressable onPress={() => setCardOpen(true)} accessibilityRole="button" hitSlop={8}>
              <T size={14} weight="semibold" style={{ color: c.brand }}>{hasCard ? 'Edit Your Card' : 'Pick Your Look'}</T>
            </Pressable>
          </View>
          <Pressable onPress={() => setCardOpen(true)} accessibilityRole="button" accessibilityLabel="Your pass card"
            style={{ backgroundColor: c.surface, borderRadius: 22, padding: 14, gap: 10, borderWidth: 1, borderColor: c.border }}>
            <View style={{ alignSelf: 'flex-start', backgroundColor: c.surfaceRaised, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8 }}>
              <T size={16}>{passMessage('thank_me_later')}</T>
            </View>
            <View style={{ flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: c.surfaceRaised, borderRadius: 16, overflow: 'hidden', maxWidth: 280 }}>
              <View style={{ width: 92, height: 92 }}>
                <Image source={ART.fan} style={{ width: 92, height: 92 }} contentFit="cover" />
                <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
                  <PassAvatar url={me?.avatarUrl} initials={names?.initials} size={46} />
                </View>
              </View>
              <View style={{ paddingHorizontal: 12, paddingVertical: 10, justifyContent: 'center', gap: 3, flexShrink: 1 }}>
                <Text style={{ fontFamily: Font.display, fontSize: 19, color: c.text, textTransform: 'uppercase' }} numberOfLines={1}>{names?.short ?? 'Your Name'}</Text>
                <T size={13} style={{ color: c.textSecondary }}>got you a pass to MGP</T>
                <T size={12} style={{ color: c.textTertiary }}>Expires in 24 hours</T>
              </View>
            </View>
          </Pressable>
        </View>
        {note ? <T size={14} style={{ color: c.brand, textAlign: 'center' }}>{note}</T> : null}
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingTop: 6, gap: 10 }}>
        {onboarding ? (
          <Eyebrow style={{ color: sent > 0 ? c.brand : c.text }}>{`${Math.min(sent, 5)} of 5 sent`}</Eyebrow>
        ) : null}
        <GreenButton label={buttonLabel} onPress={() => send()} busy={sending} disabled={left === 0} />
        {onboarding ? <QuietButton label="Join the Waitlist" onPress={leave} /> : <View style={{ height: 8 }} />}
      </View>

      <PassCardSheet visible={cardOpen} onClose={() => setCardOpen(false)}
        onSaved={() => {
          if (sendAfterCard.current) {
            sendAfterCard.current = false;
            // The sheet slides away first, then the share sheet opens
            setTimeout(() => send(true), 450);
          }
        }} />

    </SafeAreaView>
  );
}
