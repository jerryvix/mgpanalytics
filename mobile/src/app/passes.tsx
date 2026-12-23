/**
 * Passes (D-131): send 5. Three ways in:
 * - from=welcome: right after You're In, "Last Step: Send 5 Passes to Continue". Not Now asks
 *   "Are you sure?" and then lets you skip (sending isn't required, App Review 5.1.1(v)).
 * - from=waitlist: sending 5 skips the line.
 * - Profile, or once for everyone already in: your passes, 5 out at a time.
 * Before the first pass goes out you pick your look (a photo or a sports avatar, D-132).
 */
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { passMessage, passNames } from '@shared/invite/pass';
import { ART, Display, Eyebrow, GreenButton, NightOnly, PassAvatar, PassSlot, QuietButton } from '@/components/invite';
import { Icon, T } from '@/components/night';
import { PassCardSheet } from '@/components/pass-card-sheet';
import { Font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAccess } from '@/lib/access';
import { rememberPassesIntro } from '@/lib/onboarding';
import { sendPass } from '@/lib/passes';

type Mode = 'welcome' | 'waitlist' | 'yours';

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
  const mode: Mode = from === 'welcome' ? 'welcome' : from === 'waitlist' ? 'waitlist' : 'yours';
  const { me, status, apply } = useAccess();
  const [cardOpen, setCardOpen] = useState(false);
  const [sureOpen, setSureOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const sendAfterCard = useRef(false);
  const askedForCard = useRef(false);

  const sent = me?.sent ?? 0;
  const out = me?.out ?? 0;
  const left = Math.max(0, 5 - out);
  const hasCard = !!me?.name && !!me?.avatarUrl;
  const onboarding = mode !== 'yours';
  const done = onboarding && sent >= 5 && status === 'in';
  const filled = onboarding ? Math.min(sent, 5) : Math.min(out, 5);
  const names = passNames(me?.name);

  useEffect(() => {
    rememberPassesIntro();
  }, []);

  // Straight from You're In with no picture yet: pick your look first
  useEffect(() => {
    if (me && !hasCard && mode === 'welcome' && !askedForCard.current) {
      askedForCard.current = true;
      setCardOpen(true);
    }
  }, [me, hasCard, mode]);

  const leave = () => {
    if (done) {
      if (router.canDismiss()) router.dismissAll();
      else router.replace('/');
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const send = async () => {
    if (!hasCard) {
      sendAfterCard.current = true;
      setCardOpen(true);
      return;
    }
    setSending(true);
    setNote(null);
    const r = await sendPass();
    setSending(false);
    if (r.kind === 'sent' || r.kind === 'copied') {
      apply(r.state);
      if (r.kind === 'copied') setNote('Link copied. Paste it in a text to a friend');
    } else if (r.kind === 'no_passes') {
      Alert.alert('All 5 Passes Are Out', 'A pass comes back when a friend gets in, or after 24 hours');
    } else if (r.kind === 'error') {
      Alert.alert("Your Pass Didn't Send", r.message);
    }
  };

  const head = done
    ? { eyebrow: 'All 5 Sent', title: "You're In", sub: 'Your friends get in the moment they tap their pass' }
    : mode === 'welcome'
      ? { eyebrow: 'Last Step', title: 'Send 5 Passes to Continue', sub: 'Each pass gets a friend in right away' }
      : mode === 'waitlist'
        ? { eyebrow: 'Skip the Line', title: 'Send 5 Passes', sub: "Each pass gets a friend in right away. Send 5 and you're in" }
        : { eyebrow: 'Your Passes', title: `${plural(left, 'Pass', 'Passes')} Left`, sub: "Each pass gets a friend in right away. If they don't use it in 24 hours, it comes back" };

  const buttonLabel = done
    ? "Open Today's Games"
    : onboarding
      ? `Send Pass ${Math.min(sent + 1, 5)}`
      : left > 0 ? 'Send a Pass' : 'All 5 Passes Are Out';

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
          <Eyebrow>{head.eyebrow}</Eyebrow>
          <Display size={50}>{head.title}</Display>
          <T size={16} style={{ color: c.textSecondary, textAlign: 'center', lineHeight: 22 }}>{head.sub}</T>
          {mode === 'yours' && (me?.accepted ?? 0) > 0 ? (
            <Eyebrow style={{ color: c.brand }}>{`${plural(me?.accepted ?? 0, 'friend', 'friends')} got in`}</Eyebrow>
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
        {onboarding && !done ? <Eyebrow style={{ color: c.text }}>{`${Math.min(sent, 5)} of 5 sent`}</Eyebrow> : null}
        <GreenButton label={buttonLabel} onPress={done ? leave : send} busy={sending} disabled={!done && !onboarding && left === 0} />
        {done || mode === 'yours' ? <View style={{ height: 8 }} /> : (
          <QuietButton label="Not Now" onPress={() => (mode === 'welcome' ? setSureOpen(true) : leave())} />
        )}
      </View>

      <PassCardSheet visible={cardOpen} onClose={() => setCardOpen(false)}
        onSaved={() => {
          if (sendAfterCard.current) {
            sendAfterCard.current = false;
            // The sheet slides away first, then the share sheet opens
            setTimeout(send, 450);
          }
        }} />

      <Modal visible={sureOpen} transparent animationType="fade" onRequestClose={() => setSureOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' }}>
          <SafeAreaView edges={['bottom']} style={{ backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderColor: c.surfaceRaised, overflow: 'hidden' }}>
            <Image source={ART.fan} style={{ width: '100%', height: 210 }} contentFit="cover" contentPosition={{ top: '30%' }} />
            <View style={{ paddingHorizontal: 22, paddingBottom: 10, alignItems: 'center', gap: 10 }}>
              <Display size={46} style={{ marginTop: -8 }}>Are You Sure?</Display>
              <T size={16} style={{ color: c.textSecondary, textAlign: 'center', lineHeight: 22, maxWidth: 300 }}>A pass gets a friend in right away. Without one, they wait on the list</T>
              <Eyebrow style={{ color: c.text, marginTop: 6 }}>{`${plural(Math.max(0, 5 - sent), 'pass', 'passes')} left to send`}</Eyebrow>
              <GreenButton label="Keep Sending" onPress={() => setSureOpen(false)} style={{ alignSelf: 'stretch', marginTop: 8 }} />
              <QuietButton label="Skip for Now" onPress={() => { setSureOpen(false); leave(); }} />
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
