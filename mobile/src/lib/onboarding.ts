/**
 * First run, in order (D-124, D-125, D-131): the 18+ welcome (welcome.ts), then the door (a
 * friend's pass or the waitlist, access.tsx), then on Today:
 * 1. You're In, right after a friend's pass let you in (it leads to the passes step)
 * 2. Your passes, once per phone for anyone in who hasn't seen them (existing users included)
 * 3. Get Started for guests (once per phone), except someone who just came in on a pass
 * 4. The tour
 * Today calls `nextFirstRunStep` each time it comes into view.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';

const GET_STARTED_KEY = 'get-started-v1';
const PASSES_KEY = 'passes-intro-v1';

let seen: boolean | null = null;
let passesSeen: boolean | null = null;

export function rememberGetStarted(): void {
  seen = true;
  AsyncStorage.setItem(GET_STARTED_KEY, 'yes').catch(() => undefined);
}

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
  { isGuest, youreIn, admitted }: { isGuest: boolean; youreIn: boolean; admitted: boolean },
  then: () => void,
): Promise<void> {
  if (youreIn) {
    passesSeen = true; // You're In leads straight to them
    // Someone who came in on a pass just gave a name and a picture: no sign-in screen on top of
    // that (Dec 23, fewer steps). Profile and the Analyst still offer sign-in.
    rememberGetStarted();
    router.push('/youre-in');
    return;
  }
  if (passesSeen === null) passesSeen = await read(PASSES_KEY);
  if (admitted && !passesSeen) {
    passesSeen = true;
    router.push('/passes');
    return;
  }
  if (seen === null) seen = await read(GET_STARTED_KEY);
  if (isGuest && !seen) {
    seen = true; // asked once, whatever happens next
    router.push('/get-started');
    return;
  }
  then();
}
