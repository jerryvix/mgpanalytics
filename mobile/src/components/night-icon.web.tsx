/**
 * The web app's icons (D-130): SF Symbols exist only on Apple devices, so the web draws each
 * symbol the app uses as a matching line icon (24-point grid, round caps, after Lucide, ISC).
 * Same names as the iPhone, so screens don't change; an unknown name draws nothing.
 */
import type { SymbolViewProps } from 'expo-symbols';

export type IconName = SymbolViewProps['name'];
export type IconWeight = SymbolViewProps['weight'];

type Shape = { d?: string; circle?: [number, number, number]; rect?: [number, number, number, number, number]; fill?: boolean };

const WAVE: Shape[] = [{ d: 'M3 12h4l3-8 4 16 3-8h4' }];
const THUMB_UP = 'M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z';
const THUMB_DOWN = 'M17 14V2M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z';
const FLAME = 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z';
const BUBBLES = 'M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2zM18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1';

const ICONS: Record<string, Shape[]> = {
  'waveform.path.ecg': WAVE,
  xmark: [{ d: 'M18 6 6 18M6 6l12 12' }],
  'xmark.circle.fill': [{ circle: [12, 12, 10], fill: true }, { d: 'M15 9l-6 6M9 9l6 6' }],
  'chevron.left': [{ d: 'M15 18l-6-6 6-6' }],
  'chevron.right': [{ d: 'M9 18l6-6-6-6' }],
  'chevron.up': [{ d: 'M18 15l-6-6-6 6' }],
  'chevron.down': [{ d: 'M6 9l6 6 6-6' }],
  'square.and.pencil': [{ d: 'M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7' }, { d: 'M18.4 2.6a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4Z' }],
  'square.and.arrow.up': [{ d: 'M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6' }],
  'plus.circle': [{ circle: [12, 12, 10] }, { d: 'M12 8v8M8 12h8' }],
  'person.fill': [{ circle: [12, 8, 4], fill: true }, { d: 'M4 21a8 8 0 0 1 16 0Z', fill: true }],
  ellipsis: [{ circle: [5, 12, 1.4], fill: true }, { circle: [12, 12, 1.4], fill: true }, { circle: [19, 12, 1.4], fill: true }],
  'clock.arrow.circlepath': [{ d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5M12 7v5l4 2' }],
  'checkmark.seal.fill': [{ circle: [12, 12, 10], fill: true }, { d: 'M8 12.5l2.6 2.6L16 9.5' }],
  checkmark: [{ d: 'M20 6 9 17l-5-5' }],
  'arrow.up': [{ d: 'M12 19V5M5 12l7-7 7 7' }],
  'arrow.down': [{ d: 'M12 5v14M19 12l-7 7-7-7' }],
  'arrow.up.right': [{ d: 'M7 17 17 7M7 7h10v10' }],
  'hand.thumbsup': [{ d: THUMB_UP }],
  'hand.thumbsup.fill': [{ d: THUMB_UP, fill: true }],
  'hand.thumbsdown': [{ d: THUMB_DOWN }],
  'hand.thumbsdown.fill': [{ d: THUMB_DOWN, fill: true }],
  'doc.on.doc': [{ rect: [8, 8, 14, 14, 2] }, { d: 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2' }],
  flame: [{ d: FLAME }],
  'flame.fill': [{ d: FLAME, fill: true }],
  sportscourt: [{ rect: [2, 5, 20, 14, 2] }, { d: 'M12 5v14' }, { circle: [12, 12, 3] }],
  'sportscourt.fill': [{ rect: [2, 5, 20, 14, 2], fill: true }],
  'bubble.left.and.text.bubble.right': [{ d: BUBBLES }],
  'bubble.left.and.text.bubble.right.fill': [{ d: BUBBLES, fill: true }],
};

const STROKE: Record<string, number> = { bold: 2.6, heavy: 2.8, black: 3, semibold: 2.3, medium: 2.1 };

export function NightIcon({ name, size, color, weight }: { name: IconName; size: number; color: string; weight?: IconWeight }) {
  const shapes = ICONS[String(name)] ?? [];
  const sw = STROKE[String(weight ?? '')] ?? 2;
  // Filled shapes take the color; a line drawn over a filled one shows in the background color
  const anyFill = shapes.some((s) => s.fill);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
      {shapes.map((s, i) => {
        const over = anyFill && !s.fill && i > 0;
        const stroke = over ? '#000' : color;
        const fill = s.fill ? color : 'none';
        if (s.circle) return <circle key={i} cx={s.circle[0]} cy={s.circle[1]} r={s.circle[2]} fill={fill} stroke={stroke} />;
        if (s.rect) return <rect key={i} x={s.rect[0]} y={s.rect[1]} width={s.rect[2]} height={s.rect[3]} rx={s.rect[4]} fill={fill} stroke={stroke} />;
        return <path key={i} d={s.d} fill={fill} stroke={stroke} />;
      })}
    </svg>
  );
}
