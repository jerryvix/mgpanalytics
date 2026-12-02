/** The app's icons: Apple's SF Symbols on iPhone. The web build uses night-icon.web.tsx. */
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

export type IconName = SymbolViewProps['name'];
export type IconWeight = SymbolViewProps['weight'];

export function NightIcon({ name, size, color, weight }: { name: IconName; size: number; color: string; weight?: IconWeight }) {
  return <SymbolView name={name} size={size} tintColor={color} weight={weight} />;
}
