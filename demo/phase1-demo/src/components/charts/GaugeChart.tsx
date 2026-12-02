import EChart from './EChart';
import { buildGaugeOption } from './options/gauge';

export default function GaugeChart({ value, height = 220 }: { value: number; height?: number }) {
  return <EChart option={buildGaugeOption(value)} height={height} />;
}
