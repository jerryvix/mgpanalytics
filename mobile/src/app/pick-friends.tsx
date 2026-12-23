/**
 * Pick Friends (D-141, build 11): Send Pass opens Contacts, minus anyone already on MGP or already
 * holding a pass, so every pass reaches someone new (owner, Dec 23, "very similar to the way that
 * Frenzy works"). Tapping Send opens Messages addressed and written. Contacts is optional: Share
 * Another Way keeps the share sheet for group chats or anyone who says no (App Review 5.1.1).
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, AppState, FlatList, Linking, Pressable, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Display, Eyebrow, GreenButton, NightOnly, QuietButton } from '@/components/invite';
import { Icon, T } from '@/components/night';
import { Font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAccess } from '@/lib/access';
import { type Access, addMoreFriends, contactsAccess, type Friend, loadFriends, textPass } from '@/lib/contacts';
import { sendPass, type SendResult } from '@/lib/passes';

export default function PickFriendsScreen() {
  return (
    <NightOnly>
      <PickFriendsBody />
    </NightOnly>
  );
}

const initials = (name: string) => {
  const parts = name.replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '#';
};

function PickFriendsBody() {
  const c = useTheme();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const onboarding = from === 'door';
  const { me, apply } = useAccess();
  const [access, setAccess] = useState<Access | 'checking'>('checking');
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<string[]>([]);

  const sent = me?.sent ?? 0;
  const out = me?.out ?? 0;
  const left = Math.max(0, 5 - out);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setFriends(await loadFriends());
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    let live = true;
    contactsAccess().then((a) => {
      if (!live) return;
      setAccess(a);
      if (a === 'all' || a === 'limited') load();
    }, () => {
      if (live) setAccess('ask');
    });
    return () => {
      live = false;
    };
  }, [load]);

  const allow = async () => {
    const a = await contactsAccess(true).catch((): Access => 'denied');
    setAccess(a);
    if (a === 'all' || a === 'limited') load();
  };

  // Back from Settings with Contacts turned on: show the list without leaving the screen
  useEffect(() => {
    if (access !== 'denied') return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      contactsAccess().then((a) => {
        setAccess(a);
        if (a === 'all' || a === 'limited') load();
      }, () => undefined);
    });
    return () => sub.remove();
  }, [access, load]);

  const addMore = async () => {
    await addMoreFriends();
    load();
  };

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const after = (r: SendResult, id?: string) => {
    if (r.kind === 'sent' || r.kind === 'copied') {
      if (id) setSentIds((s) => [...s, id]);
      apply(r.state);
    } else if (r.kind === 'no_passes') {
      Alert.alert('All 5 Passes Are Out', 'A pass comes back when a friend opens it, or after 24 hours');
    } else if (r.kind === 'error') {
      Alert.alert("Your Pass Didn't Send", r.message);
    }
  };

  const send = async (f: Friend) => {
    if (busyId) return;
    setBusyId(f.id);
    const r = await textPass(f);
    setBusyId(null);
    after(r, f.id);
  };

  const shareAnotherWay = async () => {
    if (busyId) return;
    setBusyId('share');
    const r = await sendPass();
    setBusyId(null);
    after(r);
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qd = q.replace(/\D/g, '');
    if (!friends) return [];
    if (!q) return friends;
    return friends.filter((f) => f.name.toLowerCase().includes(q) || (qd.length >= 3 && f.digits.includes(qd)));
  }, [friends, query]);

  const counter = onboarding ? `${Math.min(sent, 5)} of 5 sent` : `${left} ${left === 1 ? 'pass' : 'passes'} left`;

  const header = (
    <View style={{ paddingHorizontal: 20, gap: 10, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable accessibilityLabel="Back" onPress={close} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron.left" size={18} />
        </Pressable>
        <Eyebrow style={{ color: sent > 0 || !onboarding ? c.brand : c.text }}>{counter}</Eyebrow>
        <View style={{ width: 44 }} />
      </View>
      <Display size={44}>{onboarding ? 'Pick 5 Friends' : 'Pick a Friend'}</Display>
      <T size={16} style={{ color: c.textSecondary, textAlign: 'center', lineHeight: 22 }}>
        {onboarding ? "Send 5 and you're in. Friends already on MGP don't show up here" : "Friends already on MGP don't show up here"}
      </T>
    </View>
  );

  if (access === 'checking') {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
        {header}
        <ActivityIndicator color={c.brand} style={{ marginTop: 40 }} />
      </SafeAreaView>
    );
  }

  if (access === 'ask' || access === 'denied') {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
        {header}
        <View style={{ flex: 1, paddingHorizontal: 24, justifyContent: 'center', gap: 14 }}>
          <Icon name="person.2.fill" size={44} color={c.brand} />
          <T size={22} weight="bold" style={{ color: c.text, textAlign: 'center' }}>{"Find Friends Who Aren't on MGP"}</T>
          <T size={16} style={{ color: c.textSecondary, textAlign: 'center', lineHeight: 22 }}>
            {access === 'ask'
              ? "Pick a friend and Messages opens with your pass ready. Your contacts stay on your phone"
              : 'Turn on Contacts for MGP in Settings to pick friends here'}
          </T>
        </View>
        <View style={{ paddingHorizontal: 20, gap: 4 }}>
          <GreenButton label={access === 'ask' ? 'Show My Contacts' : 'Open Settings'} onPress={access === 'ask' ? allow : () => Linking.openSettings()} />
          <QuietButton label="Share Another Way" onPress={shareAnotherWay} />
        </View>
      </SafeAreaView>
    );
  }

  const input = { color: c.text, fontFamily: Font.regular, fontSize: 17, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: c.surface };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      {header}
      <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
        <TextInput value={query} onChangeText={setQuery} placeholder="Search" placeholderTextColor={c.textTertiary} autoCorrect={false} clearButtonMode="while-editing" style={input} />
      </View>
      {friends === null && !failed ? <ActivityIndicator color={c.brand} style={{ marginTop: 40 }} /> : null}
      {failed ? (
        <View style={{ padding: 24, gap: 8 }}>
          <T size={16} style={{ color: c.textSecondary, textAlign: 'center' }}>{"Your contacts didn't load. Check your connection"}</T>
          <QuietButton label="Try Again" onPress={load} />
        </View>
      ) : null}
      {friends !== null ? (
        <FlatList
          data={shown}
          keyExtractor={(f) => f.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12 }}
          ListHeaderComponent={access === 'limited' ? (
            <Pressable onPress={addMore} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="plus" size={18} color={c.brand} />
              </View>
              <T size={16} weight="semibold" style={{ color: c.brand }}>Add More Friends</T>
            </Pressable>
          ) : undefined}
          ListEmptyComponent={(
            <T size={15} style={{ color: c.textSecondary, textAlign: 'center', marginTop: 32, lineHeight: 21 }}>
              {query ? 'No one by that name' : access === 'limited' ? 'Tap Add More Friends to choose who MGP can see' : 'Everyone in your contacts is already on MGP or has a pass. Share another way to reach new friends'}
            </T>
          )}
          renderItem={({ item: f }) => {
            const done = sentIds.includes(f.id);
            const busy = busyId === f.id;
            return (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                  <T size={15} weight="semibold" style={{ color: c.text }}>{initials(f.name)}</T>
                </View>
                <View style={{ flex: 1 }}>
                  <T size={16} weight="semibold" numberOfLines={1} style={{ color: c.text }}>{f.name}</T>
                  <T size={13} numberOfLines={1} style={{ color: c.textTertiary }}>{f.phone}</T>
                </View>
                <Pressable
                  onPress={() => send(f)}
                  disabled={done || busy || left === 0}
                  accessibilityRole="button"
                  accessibilityLabel={done ? `Pass sent to ${f.name}` : `Send a pass to ${f.name}`}
                  style={({ pressed }) => ({ minWidth: 76, height: 36, borderRadius: 18, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? c.surface : c.brand, opacity: !done && left === 0 ? 0.4 : pressed ? 0.85 : 1 })}>
                  {busy ? <ActivityIndicator color={c.onBrand} /> : (
                    <T size={14} weight="bold" style={{ color: done ? c.brand : c.onBrand }}>{done ? 'Sent' : 'Send'}</T>
                  )}
                </Pressable>
              </View>
            );
          }}
        />
      ) : null}
      <View style={{ paddingHorizontal: 20 }}>
        <QuietButton label="Share Another Way" onPress={shareAnotherWay} />
      </View>
    </SafeAreaView>
  );
}
