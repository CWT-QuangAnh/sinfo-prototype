import EChart from './EChart';
import { buildSampleRunOption, SampleRunData } from './options/sampleRun';

export default function SampleRunChart({ data, height = 220 }: { data: SampleRunData; height?: number }) {
  return <EChart option={buildSampleRunOption(data)} height={height} />;
}
