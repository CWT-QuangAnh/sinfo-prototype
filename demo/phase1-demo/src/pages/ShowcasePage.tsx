import GaugeChart from '@/components/charts/GaugeChart';
import LineBandChart from '@/components/charts/LineBandChart';
import StackedBarChart from '@/components/charts/StackedBarChart';
import Sparkline from '@/components/charts/Sparkline';
import HistogramChart from '@/components/charts/HistogramChart';
import XbarRChart from '@/components/charts/XbarRChart';
import CpkChart from '@/components/charts/CpkChart';
import {
  gaugeFixture, lineBandFixture, stackedBarFixture, sparklineFixture,
  sampleFixture, xbarRFixture, cpkFixture,
} from '@/components/charts/__fixtures__/charts';

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="panel p-4">
      <h3 className="panel-title mb-2">{label}</h3>
      {children}
    </div>
  );
}

export default function ShowcasePage() {
  return (
    <div className="p-8 grid gap-6" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
      <Cell label="Gauge"><GaugeChart value={gaugeFixture.value} /></Cell>
      <Cell label="LineBand"><LineBandChart data={lineBandFixture} /></Cell>
      <Cell label="StackedBar"><StackedBarChart data={stackedBarFixture} /></Cell>
      <Cell label="Sparkline"><Sparkline values={sparklineFixture} width={240} height={48} /></Cell>
      <Cell label="Histogram"><HistogramChart values={sampleFixture} /></Cell>
      <Cell label="XbarR"><XbarRChart subgroups={xbarRFixture} /></Cell>
      <Cell label="Cpk"><CpkChart values={cpkFixture.values} usl={cpkFixture.usl} lsl={cpkFixture.lsl} /></Cell>
    </div>
  );
}
