/**
 * The door (D-131, D-137, D-140): MGP is invite only. Everyone new signs in (Apple, Google or
 * email), picks a name and a look, then sends 5 passes (the 5th lets them in right away) or joins
 * the waitlist. A friend's pass brings you to the door, says who invited you and counts toward the
 * sender's reach; it doesn't let you in by itself. The server also lets everyone on the waitlist in 24 hours after
 * they joined it, and the app never says so (owner, Dec 23).
 *
 * - A pass arrives as mgp-analytics.com/app/?pass=<code> (the web app, from the link page's
 *   Accept button) or mgp://pass/<code> (the app, see +native-intent.tsx), or pasted on the
 *   waitlist. It's kept on the device until the guest session exists, then accepted.
 * - my_access() answers "in or waitlist" plus the passes and the pass card (name and picture).
 * - A phone that was let in once stays in: someone who signs out, or signs in on the web, gets a
 *   new account id and keeps their place (p_device_admitted).
 * - If the server can't be reached, the app opens rather than lock anyone out.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { passCodeFrom } from '@shared/invite/pass';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

const ADMITTED_KEY = 'mgp-admitted-v1';
const PENDING_KEY = 'mgp-pending-pass-v1';
/** How long to wait for the server before opening the app anyway */
const OPEN_ANYWAY_MS = 6000;

export type Inviter = { first_name: string | null; short_name: string | null; initials: string | null; avatar_url: string | null };

export type Me = {
  admitted: boolean;
  name: string | null;
  avatarUrl: string | null;
  /** Passes ever sent */
  sent: number;
  /** Sent, not used yet and not expired: at most 5 */
  out: number;
  /** People new to MGP who opened this person's passes: 5 let them in */
  accepted: number;
  invitedBy: Inviter | null;
  /** Not signed in yet (a guest session): the door asks them to sign in first */
  guest: boolean;
};

export type PassOutcome = 'accepted' | 'already_in' | 'own' | 'expired' | 'used' | 'not_found' | 'error';
type Status = 'loading' | 'in' | 'waitlist';

type Access = {
  status: Status;
  me: Me | null;
  /** Just got in (5 passes sent, or the waitlist opened): You're In shows next */
  justIn: boolean;
  /** Who invited this person: from their account, or from the pass they opened before signing in */
  inviter: Inviter | null;
  /** The pass this person opened didn't work */
  passProblem: 'expired' | 'used' | 'not_found' | null;
  /** Takes the state my_access(), set_my_card() and mark_pass_sent() return */
  apply: (raw: unknown) => void;
  refresh: () => Promise<void>;
  acceptPassLink: (textOrCode: string) => Promise<PassOutcome>;
  clearWelcome: () => void;
};

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v: unknown) => (typeof v === 'string' && v ? v : null);

export function inviterFrom(raw: unknown): Inviter | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  return { first_name: str(r.first_name), short_name: str(r.short_name), initials: str(r.initials), avatar_url: str(r.avatar_url) };
}

export function parseMe(raw: unknown): Me | null {
  if (!raw || typeof raw !== 'object' || !('admitted' in raw)) return null;
  const r = raw as Record<string, unknown>;
  if ('signed_out' in r) return null;
  return {
    admitted: r.admitted === true,
    name: str(r.name),
    avatarUrl: str(r.avatar_url),
    sent: num(r.sent),
    out: num(r.out),
    accepted: num(r.accepted),
    invitedBy: inviterFrom(r.invited_by),
    guest: r.guest === true,
  };
}

// A pass that arrived before the app was ready for it
let pendingPass: string | null = null;
const pendingListeners = new Set<(code: string) => void>();

/** Keeps a pass from a link until it can be accepted (called by +native-intent.tsx and the web address). */
export function savePendingPass(code: string) {
  pendingPass = code;
  AsyncStorage.setItem(PENDING_KEY, code).catch(() => undefined);
  pendingListeners.forEach((fn) => fn(code));
}

function clearPendingPass() {
  pendingPass = null;
  AsyncStorage.removeItem(PENDING_KEY).catch(() => undefined);
}

// The web app: mgp-analytics.com/app/?pass=<code>. Read it once and take it out of the address,
// keeping the #fragment a Google sign-in comes back with.
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  const code = passCodeFrom(window.location.search);
  if (code) {
    savePendingPass(code);
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete('pass');
      window.history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch {
      // the address keeps ?pass=, which is harmless
    }
  }
}

// What this phone remembers: let in before, or a pass waiting to be used. Read once at startup.
let deviceAdmitted = false;
const boot: Promise<void> = AsyncStorage.multiGet([ADMITTED_KEY, PENDING_KEY]).then((pairs) => {
  const got = Object.fromEntries(pairs);
  if (got[ADMITTED_KEY] === 'yes') deviceAdmitted = true;
  if (!pendingPass && got[PENDING_KEY]) pendingPass = got[PENDING_KEY];
}).catch(() => undefined);

const CLIPBOARD_KEY = 'mgp-clip-pass-v1';

/**
 * The first time the app opens (the 18+ tap), a pass link the person copied on the link page is
 * taken from the clipboard (Accept Your Pass on an iPhone copies it before opening the download),
 * so a new person never types a code. Once per install, only before this phone was let in, and
 * only an MGP link: iOS asks the person to allow the paste.
 */
export async function claimPassFromClipboard(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await boot;
    if (pendingPass || deviceAdmitted) return;
    if (await AsyncStorage.getItem(CLIPBOARD_KEY)) return;
    await AsyncStorage.setItem(CLIPBOARD_KEY, 'tried');
    if (!(await Clipboard.hasStringAsync())) return;
    const text = (await Clipboard.getStringAsync()).trim();
    if (text.length > 300 || !/mgp-analytics\.com\/|^mgp:\/\//i.test(text)) return;
    const code = passCodeFrom(text);
    if (code) savePendingPass(code);
  } catch {
    // No pass on the clipboard: the waitlist screen still takes a pasted link
  }
}

function rememberAdmitted() {
  deviceAdmitted = true;
  AsyncStorage.setItem(ADMITTED_KEY, 'yes').catch(() => undefined);
}

const AccessContext = createContext<Access>({
  status: 'in',
  me: null,
  justIn: false,
  inviter: null,
  passProblem: null,
  apply: () => undefined,
  refresh: async () => undefined,
  acceptPassLink: async () => 'error',
  clearWelcome: () => undefined,
});

export function AccessProvider({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  const uid = user?.id;
  const guest = !!user?.is_anonymous;
  const [status, setStatus] = useState<Status>('loading');
  const [me, setMe] = useState<Me | null>(null);
  const [justIn, setJustIn] = useState(false);
  const [passInviter, setPassInviter] = useState<Inviter | null>(null);
  const [passProblem, setPassProblem] = useState<Access['passProblem']>(null);
  const statusRef = useRef<Status>('loading');
  const checking = useRef<Promise<void> | null>(null);
  const lastCheck = useRef(0);

  const meRef = useRef<Me | null>(null);
  const setBoth = useCallback((s: Status) => {
    statusRef.current = s;
    setStatus(s);
  }, []);

  // A slow or failed check opens the app only for a signed-in account; someone who hasn't signed in
  // goes to the door instead, which asks them to (owner, Dec 25: sign-in is required, D-144)
  const signedIn = ready && !!uid && !guest;
  const signedInRef = useRef(false);
  useEffect(() => {
    signedInRef.current = signedIn;
  }, [signedIn]);
  useEffect(() => {
    if (!ready) return;
    if (signedIn) {
      boot.then(() => {
        if (deviceAdmitted && statusRef.current === 'loading') setBoth('in');
      });
    }
    const t = setTimeout(() => {
      if (statusRef.current === 'loading') setBoth(signedIn ? 'in' : 'waitlist');
    }, OPEN_ANYWAY_MS);
    return () => clearTimeout(t);
  }, [ready, signedIn, setBoth]);

  const apply = useCallback((raw: unknown) => {
    const next = parseMe(raw);
    if (!next) return;
    // You're In is for getting in, not for a member signing back in from the door (QA, Dec 23)
    const wasWaiting = statusRef.current === 'waitlist' && !!meRef.current && !meRef.current.guest;
    meRef.current = next;
    setMe(next);
    if (next.admitted && wasWaiting) setJustIn(true);
    if (next.admitted) rememberAdmitted();
    setBoth(next.admitted ? 'in' : 'waitlist');
  }, [setBoth]);

  const accept = useCallback(async (code: string): Promise<PassOutcome> => {
    const { data, error } = await supabase.rpc('accept_pass', { p_code: code });
    if (error || !data) return 'error';
    const s = String((data as { status?: string }).status ?? '');
    if (s === 'signed_out') return 'error';
    clearPendingPass();
    if (s === 'accepted') {
      setPassProblem(null);
    } else if (s === 'expired' || s === 'used' || s === 'not_found') {
      setPassProblem(s);
    }
    return (['accepted', 'already_in', 'own', 'expired', 'used', 'not_found'].includes(s) ? s : 'error') as PassOutcome;
  }, []);

  const check = useCallback(async () => {
    if (!uid) return;
    if (checking.current) return checking.current;
    checking.current = (async () => {
      await boot;
      lastCheck.current = Date.now();
      try {
        // A pass counts once its new person signs in; a guest keeps it until then
        if (pendingPass && !guest) await accept(pendingPass);
        const { data, error } = await supabase.rpc('my_access', { p_device_admitted: deviceAdmitted });
        if (error || !parseMe(data)) {
          if (statusRef.current === 'loading') setBoth(signedInRef.current ? 'in' : 'waitlist');
          return;
        }
        apply(data);
      } catch {
        if (statusRef.current === 'loading') setBoth(signedInRef.current ? 'in' : 'waitlist');
      }
    })().finally(() => {
      checking.current = null;
    });
    return checking.current;
  }, [uid, guest, accept, apply, setBoth]);

  // Who sent the pass this phone is holding, for the door before sign-in ("Jerry Invited You")
  useEffect(() => {
    const look = async () => {
      await boot;
      if (!pendingPass) return;
      const { data } = await supabase.rpc('get_pass', { p_code: pendingPass });
      const who = inviterFrom(data);
      // Only a pass that can still be used says "Jerry Invited You" (QA, Dec 23)
      const open = (data as { status?: string } | null)?.status === 'open';
      if (open && who?.first_name) setPassInviter(who);
    };
    look().catch(() => undefined);
    const onPass = () => {
      look().catch(() => undefined);
    };
    pendingListeners.add(onPass);
    return () => {
      pendingListeners.delete(onPass);
    };
  }, []);

  // Launch, a new session (guest, sign in, sign out) and a pass link while the app is open
  useEffect(() => {
    if (ready && uid) check();
  }, [ready, uid, check]);

  useEffect(() => {
    const onPass = () => {
      check();
    };
    pendingListeners.add(onPass);
    const sub = AppState.addEventListener('change', (s) => {
      // Back in the foreground: the waitlist may have opened up
      if (s === 'active' && Date.now() - lastCheck.current > 60_000) check();
    });
    return () => {
      pendingListeners.delete(onPass);
      sub.remove();
    };
  }, [check]);

  const acceptPassLink = useCallback(async (textOrCode: string): Promise<PassOutcome> => {
    const code = passCodeFrom(textOrCode);
    if (!code) return 'not_found';
    const outcome = await accept(code);
    await check();
    return outcome;
  }, [accept, check]);

  const value = useMemo<Access>(() => ({
    status,
    me,
    justIn,
    inviter: me?.invitedBy ?? passInviter,
    passProblem,
    apply,
    refresh: check,
    acceptPassLink,
    clearWelcome: () => setJustIn(false),
  }), [status, me, justIn, passInviter, passProblem, apply, check, acceptPassLink]);

  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess() {
  return useContext(AccessContext);
}
