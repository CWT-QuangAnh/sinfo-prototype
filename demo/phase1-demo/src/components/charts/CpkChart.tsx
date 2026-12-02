import ReactECharts from 'echarts-for-react';
import { buildCpkOption, cpkRatingClass } from './options/cpk';

interface Props {
  values: number[];
  usl: number;
  lsl: number;
  height?: number;
}

export default function CpkChart({ values, usl, lsl, height = 220 }: Props) {
  const { option, cpkValue } = buildCpkOption(values, usl, lsl);
  const color = cpkRatingClass(cpkValue);
  return (
    <div>
      <div className="text-right numeric mb-1">
        Cpk <span className={color}>{cpkValue.toFixed(2)}</span>
      </div>
      <ReactECharts option={option} style={{ height }} notMerge />
    </div>
  );
}
