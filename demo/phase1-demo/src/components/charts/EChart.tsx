import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';

/**
 * Thin wrapper over ReactECharts shared by the single-chart components: a full-replace (`notMerge`)
 * render at a fixed pixel height. Extracted from the eight wrappers that rendered the identical
 * `<ReactECharts option style={{ height }} notMerge />`. CpkChart and XbarRChart render extra DOM
 * around their chart(s) and keep their own ReactECharts usage.
 */
export default function EChart({ option, height }: { option: EChartsOption; height: number }) {
  return <ReactECharts option={option} style={{ height }} notMerge />;
}
