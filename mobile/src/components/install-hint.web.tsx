/**
 * "Add MGP to Your Home Screen" (D-130, owner Dec 2: "something they download is more likely to
 * get used"). The web app installs to the home screen and then opens full screen with the MGP
 * icon, like an app. On a phone's browser, once the first-run tour is done, a card explains how
 * (iPhone: Share, then Add to Home Screen; Android: one Install tap). Shown until dismissed.
 */
import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, T } from '@/components/night';
import { TAB_BAR_SPACE } from '@/constants/layout';
import { useTheme } from '@/hooks/use-theme';

const KEY = 'install-hint-v1';

type InstallEvent = Event & { prompt: () => Promise<void> };

const read = (k: string) => {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
};

function installed(): boolean {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

export function InstallHint() {
  const c = useTheme();
  const path = usePathname();
  const [show, setShow] = useState(false);
  const [android, setAndroid] = useState<InstallEvent | null>(null);
  const ios = typeof navigator !== 'undefined' && /iPhone|iPod/.test(navigator.userAgent);

  useEffect(() => {
    const phone = /iPhone|iPod|Android/.test(navigator.userAgent);
    if (!phone || installed() || read(KEY) === 'done') return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setAndroid(e as InstallEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    // Wait for the tour to finish, then a moment more
    const timer = window.setInterval(() => {
      if (read('tour-v1') === 'done') {
        window.clearInterval(timer);
        window.setTimeout(() => setShow(true), 4000);
      }
    }, 2000);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('beforeinstallprompt', onPrompt);
    };
  }, []);

  const close = () => {
    try {
      window.localStorage.setItem(KEY, 'done');
    } catch {
      // private browsing: it shows again next visit
    }
    setShow(false);
  };

  // Only over the four tabs, where the bar it sits above is
  const onTab = ['/', '/games', '/pulse', '/analyst'].includes(path);
  if (!show || !onTab || (!ios && !android)) return null;
  return (
    <View accessibilityRole="alert" style={{ position: 'absolute', left: 12, right: 12, bottom: TAB_BAR_SPACE + 10, borderRadius: 20, backgroundColor: c.surfaceRaised,
      padding: 16, gap: 10, flexDirection: 'row', alignItems: 'flex-start', boxShadow: '0 8px 30px rgba(0,0,0,0.45)' }}>
      <View style={{ width: 40, height: 40, borderRadius: 11, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="waveform.path.ecg" size={22} color={c.brand} weight="bold" />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <T size={16} weight="semibold">Add MGP to Your Home Screen</T>
        {ios ? (
          <T size={14} style={{ lineHeight: 20, color: c.textSecondary }}>Tap Share, then Add to Home Screen. MGP opens full screen, like an app</T>
        ) : (
          <T size={14} style={{ lineHeight: 20, color: c.textSecondary }}>One tap, and MGP opens full screen, like an app</T>
        )}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          {android ? (
            <Pressable accessibilityRole="button" onPress={() => { android.prompt().finally(close); }}
              style={{ paddingHorizontal: 16, height: 36, borderRadius: 999, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' }}>
              <T size={14} weight="bold" style={{ color: c.onBrand }}>Install</T>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" onPress={close} style={{ paddingHorizontal: 14, height: 36, borderRadius: 999, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
            <T size={14} weight="semibold">{android ? 'Not Now' : 'Got It'}</T>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
