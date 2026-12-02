/**
 * Supabase client for sign-in and The Analyst. Same project and accounts as the website.
 * The publishable key is public by design (the website ships it to every browser).
 */
import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

export const SUPABASE_URL = 'https://vwezujtftfccamoduglp.supabase.co';
export const PUBLISHABLE_KEY = 'sb_publishable_zYMfs9g0myTf6pmh2Y-oJQ_qNkvxNLF';

// Build steps can load this module in Node, where there's no storage; keep sessions on devices only.
const onDevice = Platform.OS !== 'web' || typeof window !== 'undefined';

// The web app (D-130) lives on the website's own address: it keeps its sign-in under its own
// key so it never mixes with the website's, and reads a Google sign-in from the address it
// returns to (mgp-analytics.com/app/#access_token=...).
const web = Platform.OS === 'web';

export const supabase = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
  auth: {
    storage: onDevice ? AsyncStorage : undefined, autoRefreshToken: onDevice, persistSession: onDevice,
    detectSessionInUrl: web && onDevice,
    ...(web ? { storageKey: 'mgp-app-auth' } : {}),
  },
});
