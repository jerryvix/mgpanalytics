/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 *
 * The app follows the phone's light or dark setting. A screen can hold one look with
 * `<SchemeOverride value="dark">`: the invite screens do (D-133), since their art is made for black.
 */
import { createContext, useContext } from 'react';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export const SchemeOverride = createContext<'light' | 'dark' | null>(null);

export function useTheme() {
  const forced = useContext(SchemeOverride);
  const scheme = useColorScheme();
  const theme = (forced ?? scheme) === 'dark' ? 'dark' : 'light';

  return Colors[theme];
}
