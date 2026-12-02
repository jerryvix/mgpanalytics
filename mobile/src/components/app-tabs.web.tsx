import { Link, Slot, usePathname } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, T } from '@/components/night';
import type { IconName } from '@/components/night-icon';
import { useTheme } from '@/hooks/use-theme';

/**
 * The web app's tab bar (D-130): the iPhone's four tabs, same icons and labels, drawn on the
 * web because NativeTabs' web fallback trips expo-router's Slot style check. Four equal slots
 * across the bottom, the first-run tour's arrows point at the same places they do on iPhone.
 */
const TABS: { href: '/' | '/games' | '/pulse' | '/analyst'; label: string; icon: IconName; on: IconName }[] = [
  { href: '/', label: 'Today', icon: 'flame', on: 'flame.fill' },
  { href: '/games', label: 'Games', icon: 'sportscourt', on: 'sportscourt.fill' },
  { href: '/pulse', label: 'Pulse', icon: 'waveform.path.ecg', on: 'waveform.path.ecg' },
  { href: '/analyst', label: 'The Analyst', icon: 'bubble.left.and.text.bubble.right', on: 'bubble.left.and.text.bubble.right.fill' },
];

export default function AppTabs() {
  const c = useTheme();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Slot />
      <View
        accessibilityRole="tablist"
        style={{
          position: 'absolute', left: 0, right: 0, bottom: 0, height: 49 + insets.bottom, paddingBottom: insets.bottom,
          flexDirection: 'row', backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border,
        }}>
        {TABS.map((t) => {
          const on = t.href === '/' ? path === '/' : path.startsWith(t.href);
          return (
            <Link key={t.href} href={t.href} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center', display: 'flex' }}>
              <View style={{ alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 14, paddingVertical: 4, borderRadius: 999,
                backgroundColor: on ? c.chipActiveBg : 'transparent' }}>
                <Icon name={on ? t.on : t.icon} size={22} color={on ? c.text : c.textSecondary} weight={on ? 'semibold' : 'regular'} />
                <T size={10} weight="semibold" style={{ color: on ? c.text : c.textSecondary }}>{t.label}</T>
              </View>
            </Link>
          );
        })}
      </View>
    </View>
  );
}
