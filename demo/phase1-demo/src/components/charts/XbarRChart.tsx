import ReactECharts from 'echarts-for-react';
import { buildXbarROption } from './options/xbarR';

export default function XbarRChart({ subgroups, height = 160 }: { subgroups: number[][]; height?: number }) {
  const { xbar, r } = buildXbarROption(subgroups);
  return (
    <div className="flex flex-col gap-2">
      <ReactECharts option={xbar} style={{ height }} notMerge />
      <ReactECharts option={r} style={{ height }} notMerge />
    </div>
  );
}
