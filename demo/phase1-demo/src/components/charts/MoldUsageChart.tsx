import EChart from './EChart';
import { buildMoldUsageOption, MoldUsageChartData } from './options/moldUsage';

export default function MoldUsageChart({ data, height = 360 }: { data: MoldUsageChartData; height?: number }) {
  return <EChart option={buildMoldUsageOption(data)} height={height} />;
}
