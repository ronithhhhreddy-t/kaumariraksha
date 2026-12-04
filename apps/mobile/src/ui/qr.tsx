// QR code drawn with react-native-svg from the pure-JS encoder in the 'qrcode' package (works offline).
import Svg, { Rect, Path } from 'react-native-svg';
import { create } from 'qrcode/lib/core/qrcode';

export function QR({ value, size = 200, color = '#2b1a2e', bg = '#ffffff' }: { value: string; size?: number; color?: string; bg?: string }) {
  const m = create(value, { errorCorrectionLevel: 'M' }).modules;
  const q = 2; // quiet zone in modules
  const n = m.size + q * 2;
  let d = '';
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.data[y * m.size + x]) d += `M${x + q} ${y + q}h1v1h-1z`;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} accessibilityLabel="QR code">
      <Rect x={0} y={0} width={n} height={n} fill={bg} />
      <Path d={d} fill={color} />
    </Svg>
  );
}
