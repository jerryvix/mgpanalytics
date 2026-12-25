/**
 * First run, in order (D-124, D-125, D-131): the 18+ welcome (welcome.ts), then the door (a
 * friend's pass or the waitlist, access.tsx), then on Today:
 * 1. You're In, the moment the door opens (5 friends opened their passes, or the waitlist), then the tour
 * 2. Your passes, once per phone for anyone in who hasn't seen them (existing users included)
 * 3. The tour
 * Get Started (Join MGP Free, with Not Now) is gone: sign-in is required at the door (D-144).
 * Today calls `nextFirstRunStep` each time it comes into view.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';

const PASSES_KEY = 'passes-intro-v1';

let passesSeen: boolean | null = null;

export function rememberPassesIntro(): void {
  passesSeen = true;
  AsyncStorage.setItem(PASSES_KEY, 'yes').catch(() => undefined);
}

async function read(key: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(key)) === 'yes';
  } catch {
    return true; // if storage can't be read, don't block the app on it
  }
}

export async function nextFirstRunStep(
  { youreIn, admitted }: { youreIn: boolean; admitted: boolean },
  then: () => void,
): Promise<void> {
  if (youreIn) {
    // They signed in, picked a look and sent passes at the door (D-137): straight to the tour next
    rememberPassesIntro();
    router.push('/youre-in');
    return;
  }
  if (passesSeen === null) passesSeen = await read(PASSES_KEY);
  if (admitted && !passesSeen) {
    passesSeen = true;
    router.push('/passes');
    return;
  }
  then();
}
