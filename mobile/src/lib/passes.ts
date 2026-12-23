/**
 * Sending passes and setting the pass card (D-131, D-132).
 *
 * A pass goes out through the share sheet (Messages, then the friend), with one of two messages
 * picked at random per pass (owner A/B, Dec 23). It counts as sent when the share sheet says it
 * went out; the next app build adds a contacts list and the Messages compose sheet.
 * On the web, the browser's share sheet; on a computer without one, the text is copied.
 */
import * as Clipboard from 'expo-clipboard';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform, Share } from 'react-native';

import { passMessage, passUrl, isPassCode } from '@shared/invite/pass';
import { supabase } from '@/lib/supabase';

export type SendResult =
  | { kind: 'sent' | 'copied'; state: unknown }
  | { kind: 'canceled' }
  | { kind: 'no_passes' }
  | { kind: 'error'; message: string };

async function share(text: string, url: string): Promise<'sent' | 'copied' | 'canceled'> {
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav?.share) {
      try {
        await nav.share({ text, url });
        return 'sent';
      } catch (e) {
        if ((e as { name?: string }).name === 'AbortError') return 'canceled';
      }
    }
    await Clipboard.setStringAsync(`${text} ${url}`);
    return 'copied';
  }
  const res = await Share.share(Platform.OS === 'ios' ? { message: text, url } : { message: `${text} ${url}` });
  return res.action === Share.sharedAction ? 'sent' : 'canceled';
}

export async function sendPass(): Promise<SendResult> {
  const made = await supabase.rpc('create_pass');
  const data = made.data as { code?: string; variant?: string; error?: string } | null;
  if (made.error || !data) return { kind: 'error', message: "Your pass couldn't be made. Check your connection and try again" };
  if (data.error === 'no_passes') return { kind: 'no_passes' };
  if (data.error || !data.code) return { kind: 'error', message: "You've sent a lot of passes today. Try again tomorrow" };
  let how: 'sent' | 'copied' | 'canceled';
  try {
    how = await share(passMessage(data.variant), passUrl(data.code));
  } catch {
    return { kind: 'error', message: "The share sheet didn't open. Try again" };
  }
  if (how === 'canceled') return { kind: 'canceled' };
  // Count it; one more try if the connection dropped, and say so if it still didn't count (QA, Dec 23)
  let marked = await supabase.rpc('mark_pass_sent', { p_code: data.code });
  if (marked.error) marked = await supabase.rpc('mark_pass_sent', { p_code: data.code });
  if (marked.error) return { kind: 'error', message: "Your friend got the pass, but it didn't count yet. Check your connection, then send your next one" };
  return { kind: how, state: marked.data };
}

function bytesFromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Pick a photo from the library, square it, shrink it to 400 points and upload it to the avatars
 * bucket (avatars/<user id>/...). Returns its public address, or null when nothing was picked.
 */
export async function pickPhoto(): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (res.canceled || !res.assets[0]) return null;
  const a = res.assets[0];
  const ctx = ImageManipulator.manipulate(a.uri);
  if (a.width && a.height && a.width !== a.height) {
    const side = Math.min(a.width, a.height);
    ctx.crop({ originX: Math.round((a.width - side) / 2), originY: Math.round((a.height - side) / 2), width: side, height: side });
  }
  ctx.resize({ width: 400, height: 400 });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ base64: true, compress: 0.8, format: SaveFormat.JPEG });
  if (!out.base64) throw new Error('no image data');

  const { data: session } = await supabase.auth.getSession();
  const uid = session.session?.user.id;
  if (!uid) throw new Error('no session');
  const path = `${uid}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('avatars').upload(path, bytesFromBase64(out.base64), { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

/** Saves the name and picture on this person's passes; returns the new access state */
export async function saveCard(name: string, avatarUrl: string): Promise<unknown> {
  const { data, error } = await supabase.rpc('set_my_card', { p_name: name, p_avatar_url: avatarUrl });
  if (error) throw error;
  return data;
}

/**
 * Shared links let friends in too (Dec 23): the code of the member's share pass (up to 5 people,
 * 48 hours; migration 20261223070000_share_passes.sql), or null when they aren't in yet, the server
 * doesn't answer within 2.5 seconds, or anything else goes wrong. The share never waits longer.
 */
export async function sharePassCode(): Promise<string | null> {
  try {
    const res = await Promise.race([
      supabase.rpc('create_share_pass'),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
    ]);
    if (!res || res.error || !res.data) return null;
    const code = (res.data as { code?: unknown }).code;
    return typeof code === 'string' && isPassCode(code) ? code : null;
  } catch {
    return null;
  }
}
