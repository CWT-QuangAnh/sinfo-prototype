import EChart from './EChart';
import { buildSpcHistogramOption, SpcHistogramData } from './options/spcHistogram';

/** SPC histogram from backend-computed, spec-window bins (with hover tooltip + nominal line). */
export default function SpcHistogramChart({ data, height = 208 }: { data: SpcHistogramData; height?: number }) {
  return <EChart option={buildSpcHistogramOption(data)} height={height} />;
}
