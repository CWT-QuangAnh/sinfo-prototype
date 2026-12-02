import { tokens } from '@/styles/tokens';
import { sparklinePath } from './options/sparkline';

interface Props {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
}

export default function Sparkline({ values, width = 120, height = 28, color = tokens.accent }: Props) {
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <path d={sparklinePath(values, width, height)} fill="none" stroke={color} strokeWidth={1.5} />
    </svg>
  );
}
