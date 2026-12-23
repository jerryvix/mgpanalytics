/**
 * Pick friends from Contacts and text them a pass (D-141, build 11).
 *
 * Contacts stay on the phone. Each number and email is turned into a one-way hash here, and MGP
 * answers which hashes to hide: people already on MGP and people with a pass already waiting, so
 * every pass reaches someone new (owner, Dec 23). The pass goes out in Messages, addressed and
 * written, and the person taps Send.
 */
import { Contact, ContactField } from 'expo-contacts';
import * as Contacts from 'expo-contacts';
import * as Crypto from 'expo-crypto';
import * as SMS from 'expo-sms';

import { passMessage, passUrl } from '@shared/invite/pass';
import type { SendResult } from '@/lib/passes';
import { supabase } from '@/lib/supabase';

export type Friend = { id: string; name: string; phone: string; digits: string; hash: string };
export type Access = 'all' | 'limited' | 'ask' | 'denied';

/** Contacts can be picked on this phone (a real iPhone with Messages) */
export async function canPickFriends(): Promise<boolean> {
  try {
    return await SMS.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function contactsAccess(ask = false): Promise<Access> {
  const p = ask ? await Contacts.requestPermissionsAsync() : await Contacts.getPermissionsAsync();
  if (p.granted) return p.accessPrivileges === 'limited' ? 'limited' : 'all';
  return p.canAskAgain ? 'ask' : 'denied';
}

/** iOS 18 limited access: let the person add more friends to what MGP can see */
export async function addMoreFriends(): Promise<void> {
  try {
    await Contact.presentAccessPicker();
  } catch {
    // Older iOS, or the picker closed
  }
}

/** Digits with the country code: 10 US digits get a leading 1; "+44 ..." keeps its digits */
export function phoneDigits(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const d = raw.replace(/\D/g, '');
  if (raw.trim().startsWith('+')) return d.length >= 8 && d.length <= 15 ? d : null;
  if (d.length === 10) return `1${d}`;
  if (d.length === 11 && d.startsWith('1')) return d;
  return d.length >= 11 && d.length <= 15 ? d : null;
}

const sha = (s: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, s);
export const telKey = (digits: string) => `mgp:tel:${digits}`;
export const mailKey = (email: string) => `mgp:mail:${email.trim().toLowerCase()}`;

function pickPhone(phones: { label?: string; number?: string }[] | undefined): { number: string; digits: string } | null {
  const usable = (phones ?? [])
    .map((p) => ({ label: (p.label ?? '').toLowerCase(), number: p.number ?? '', digits: phoneDigits(p.number) }))
    .filter((p): p is { label: string; number: string; digits: string } => !!p.digits);
  const mobile = usable.find((p) => p.label.includes('mobile') || p.label.includes('iphone') || p.label.includes('cell'));
  const best = mobile ?? usable[0];
  return best ? { number: best.number, digits: best.digits } : null;
}

const FIELDS = [ContactField.FULL_NAME, ContactField.GIVEN_NAME, ContactField.FAMILY_NAME, ContactField.PHONES, ContactField.EMAILS] as const;

/** Everyone in Contacts with a phone number, minus people already on MGP or holding a pass */
export async function loadFriends(): Promise<Friend[]> {
  const rows = await Contact.getAllDetails(FIELDS);
  const seen = new Set<string>();
  const people: { id: string; name: string; phone: string; digits: string; mails: string[] }[] = [];
  for (const r of rows) {
    const phone = pickPhone(r.phones as { label?: string; number?: string }[] | undefined);
    if (!phone || seen.has(phone.digits)) continue;
    seen.add(phone.digits);
    const name = (r.fullName || [r.givenName, r.familyName].filter(Boolean).join(' ')).trim() || phone.number;
    const mails = ((r.emails ?? []) as { address?: string }[]).map((e) => e.address ?? '').filter((a) => a.includes('@')).slice(0, 3);
    people.push({ id: r.id, name, phone: phone.number, digits: phone.digits, mails });
  }

  const friends: (Friend & { mailHashes: string[] })[] = await Promise.all(
    people.map(async (p) => ({
      id: p.id,
      name: p.name,
      phone: p.phone,
      digits: p.digits,
      hash: await sha(telKey(p.digits)),
      mailHashes: await Promise.all(p.mails.map((m) => sha(mailKey(m)))),
    })),
  );

  const all = friends.flatMap((f) => [f.hash, ...f.mailHashes]);
  const hidden = new Set<string>();
  for (let i = 0; i < all.length; i += 4000) {
    const { data, error } = await supabase.rpc('contacts_on_mgp', { p_hashes: all.slice(i, i + 4000) });
    if (error) throw error;
    for (const h of (data as string[] | null) ?? []) hidden.add(h);
  }

  return friends
    .filter((f) => !hidden.has(f.hash) && !f.mailHashes.some((h) => hidden.has(h)))
    .map(({ mailHashes: _m, ...f }) => f)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

/** Text one friend a pass: Messages opens addressed and written, and counts once it's sent */
export async function textPass(friend: Friend): Promise<SendResult> {
  const made = await supabase.rpc('create_pass');
  const data = made.data as { code?: string; variant?: string; error?: string } | null;
  if (made.error || !data) return { kind: 'error', message: "Your pass couldn't be made. Check your connection and try again" };
  if (data.error === 'no_passes') return { kind: 'no_passes' };
  if (data.error || !data.code) return { kind: 'error', message: "You've sent a lot of passes today. Try again tomorrow" };
  let result: SMS.SMSResponse['result'];
  try {
    ({ result } = await SMS.sendSMSAsync([friend.phone], `${passMessage(data.variant)} ${passUrl(data.code)}`));
  } catch {
    return { kind: 'error', message: "Messages didn't open. Try again" };
  }
  if (result === 'cancelled') return { kind: 'canceled' };
  // Count it; one more try if the connection dropped, and say so if it still didn't count (QA, Dec 23)
  let marked = await supabase.rpc('mark_pass_sent', { p_code: data.code, p_to_hash: friend.hash });
  if (marked.error) marked = await supabase.rpc('mark_pass_sent', { p_code: data.code, p_to_hash: friend.hash });
  if (marked.error) return { kind: 'error', message: "Your friend got the pass, but it didn't count yet. Check your connection, then send your next one" };
  return { kind: 'sent', state: marked.data };
}
