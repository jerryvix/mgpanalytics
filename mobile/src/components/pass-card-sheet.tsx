/**
 * Pick Your Look (D-132): the name and picture on every pass you send. A picture is required
 * (owner, Dec 23): a photo from your library or one of 10 sports avatars. Friends see your first
 * name and last initial. Apple and Google sign-ins come with a name and photo already.
 */
import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AVATARS, avatarIdFrom, avatarUrl, cleanName, passNames } from '@shared/invite/pass';
import { AVATAR_IMAGES, Display, Eyebrow, GreenButton, NightOnly, PassAvatar, QuietButton } from '@/components/invite';
import { T } from '@/components/night';
import { Font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAccess } from '@/lib/access';
import { pickPhoto, saveCard } from '@/lib/passes';

type Props = { visible: boolean; onClose: () => void; onSaved?: () => void };

export function PassCardSheet({ visible, onClose, onSaved }: Props) {
  // The form mounts each time the sheet opens, so it starts from the card as it is now
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? <NightOnly><CardForm onClose={onClose} onSaved={onSaved} /></NightOnly> : null}
    </Modal>
  );
}

function CardForm({ onClose, onSaved }: Omit<Props, 'visible'>) {
  const c = useTheme();
  const { me, apply } = useAccess();
  const [name, setName] = useState(me?.name ?? '');
  const [picture, setPicture] = useState<string | null>(me?.avatarUrl ?? null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const names = passNames(name);
  const chosen = avatarIdFrom(picture);
  const ready = !!cleanName(name) && !!picture;

  const choosePhoto = async () => {
    setUploading(true);
    try {
      const url = await pickPhoto();
      if (url) setPicture(url);
    } catch {
      Alert.alert("That Photo Didn't Upload", 'Try another photo or pick a player');
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!ready || !picture) return;
    setSaving(true);
    try {
      apply(await saveCard(cleanName(name), picture));
      onClose();
      onSaved?.();
    } catch {
      Alert.alert("Your Card Didn't Save", 'Check your connection and try again');
    } finally {
      setSaving(false);
    }
  };

  return (
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 14, gap: 10 }} keyboardShouldPersistTaps="handled">
            <View style={{ gap: 8 }}>
              <Eyebrow>Your Pass Card</Eyebrow>
              <Display size={34}>Pick Your Look</Display>
              <T size={15} style={{ color: c.textSecondary, textAlign: 'center' }}>Friends see this on every pass you send</T>
            </View>

            <View style={{ alignItems: 'center', gap: 0 }}>
              <PassAvatar url={picture} initials={names?.initials} size={64} />
              <View style={{ marginTop: -12, backgroundColor: c.text, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 3 }}>
                <T size={22} style={{ fontFamily: Font.display, color: '#0A0A0B', textTransform: 'uppercase' }} numberOfLines={1}>
                  {names?.short ?? 'Your Name'}
                </T>
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <TextInput value={name} onChangeText={setName} placeholder="First and last name" placeholderTextColor={c.textTertiary}
                autoCapitalize="words" autoComplete="name" textContentType="name" maxLength={40} returnKeyType="done"
                accessibilityLabel="Your name"
                style={{ height: 50, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.surfaceRaised, paddingHorizontal: 16, color: c.text, fontFamily: Font.medium, fontSize: 17 }} />
              <T size={13} style={{ color: c.textTertiary }}>Friends see your first name and last initial</T>
            </View>

            <Pressable onPress={choosePhoto} disabled={uploading} accessibilityRole="button" accessibilityLabel="Choose a photo"
              style={{ height: 50, borderRadius: 25, borderWidth: 1, borderColor: picture && !chosen ? c.brand : '#3A3A3D', alignItems: 'center', justifyContent: 'center' }}>
              <T size={16} weight="semibold">{uploading ? 'Uploading…' : picture && !chosen ? 'Choose Another Photo' : 'Choose a Photo'}</T>
            </Pressable>

            <View style={{ gap: 12 }}>
              <Eyebrow style={{ textAlign: 'left' }}>Or Pick a Player</Eyebrow>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 }}>
                {AVATARS.map((a) => {
                  const on = chosen === a.id;
                  return (
                    <Pressable key={a.id} onPress={() => setPicture(avatarUrl(a.id))} accessibilityRole="button" accessibilityLabel={a.label} accessibilityState={{ selected: on }}
                      style={{ width: '20%', alignItems: 'center', gap: 6 }}>
                      <View style={{ width: 54, height: 54, borderRadius: 27, borderWidth: 2.5, borderColor: on ? c.brand : 'transparent', padding: 2 }}>
                        <Image source={AVATAR_IMAGES[a.id]} style={{ width: '100%', height: '100%', borderRadius: 25 }} contentFit="cover" />
                      </View>
                      <T size={11} weight={on ? 'semibold' : 'regular'} style={{ color: on ? c.text : c.textSecondary, textAlign: 'center' }} numberOfLines={1}>{a.label}</T>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>
          <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 6 }}>
            <GreenButton label="Save" onPress={save} busy={saving} disabled={!ready || uploading} />
            <QuietButton label="Not Now" onPress={onClose} />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
  );
}
