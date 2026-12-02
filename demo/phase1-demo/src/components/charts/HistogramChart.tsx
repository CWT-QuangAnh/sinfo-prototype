import EChart from './EChart';
import { buildHistogramOption } from './options/histogram';

export default function HistogramChart({ values, bins = 8, height = 220 }: { values: number[]; bins?: number; height?: number }) {
  return <EChart option={buildHistogramOption(values, bins)} height={height} />;
}
