/** The web app has no Contacts: passes go out through the browser's share sheet (D-141) */
import type { SendResult } from '@/lib/passes';

export type Friend = { id: string; name: string; phone: string; digits: string; hash: string };
export type Access = 'all' | 'limited' | 'ask' | 'denied';

export const canPickFriends = async () => false;
export const contactsAccess = async (_ask = false): Promise<Access> => 'denied';
export const addMoreFriends = async () => {};
export const loadFriends = async (): Promise<Friend[]> => [];
export const textPass = async (_f: Friend): Promise<SendResult> => ({ kind: 'canceled' });
