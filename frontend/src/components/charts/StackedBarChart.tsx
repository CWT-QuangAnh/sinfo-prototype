import EChart from './EChart';
import { buildStackedBarOption, StackedBarData } from './options/stackedBar';

export default function StackedBarChart({ data, height = 220 }: { data: StackedBarData; height?: number }) {
  return <EChart option={buildStackedBarOption(data)} height={height} />;
}
