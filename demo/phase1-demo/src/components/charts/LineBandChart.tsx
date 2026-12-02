import EChart from './EChart';
import { buildLineBandOption, LineBandData } from './options/lineBand';

export default function LineBandChart({ data, height = 220 }: { data: LineBandData; height?: number }) {
  return <EChart option={buildLineBandOption(data)} height={height} />;
}
