import { useTranslation } from 'react-i18next';
import { IpqcItem } from '@/api/ipqc/types';
import { judge, Mark, sampleMarks } from './grindJudge';

interface Props {
  items: IpqcItem[];
  selectedOrdinal: number | null;
  onSelectDim: (item: IpqcItem) => void;
  /** `IpqcLotDetail.extra` — tools, outCount, fileMarks (all optional). */
  extra: Record<string, unknown> | null;
}

const FLAT_BEFORE = 'Độ phẳng trước mài';
const FLAT_AFTER = 'Độ phẳng sau mài';
const CUT = 'Lượng cắt mài';
const THICK_BEFORE = 'Độ dày trước mài';
const THICK_AFTER = 'Độ dày sau mài';
const POINTS = ['①', '②', '③'];
const MAX_SAMPLES = 10;
const MARK_GLYPH: Record<Mark, string> = { OK: '○', WARN: '△', NG: 'X' };
const MARK_CLS: Record<Mark, string> = { OK: 'ok', WARN: 'warn', NG: 'ng' };

/** "0.1" one-sided spec (lsl 0) reads "≤ 0.1"; a two-sided spec keeps the file's own text. */
function specLabel(item: IpqcItem | undefined): string {
  if (!item) return '—';
  if (item.lsl === 0 && item.usl != null) return `≤ ${item.usl}`;
  return item.stdText ?? '—';
}

/**
 * Rows to show: up to the last sample that has any reading (in either table), so a lot measured on
 * 5 samples shows rows 1–5 instead of 5 blank trailing rows. Gaps before that sample keep their row.
 * The cut item holds 3 readings per sample. At least one row so an empty lot still shows the grid.
 */
function visibleSamples(items: IpqcItem[]): number {
  let n = 0;
  for (const it of items) {
    const per = it.name === CUT ? 3 : 1;
    it.readings.forEach((v, i) => {
      if (v != null) n = Math.max(n, Math.floor(i / per) + 1);
    });
  }
  return Math.min(Math.max(n, 1), MAX_SAMPLES);
}

/**
 * Sheet layout for the GRIND machine (Máy mài), mirroring the paper form "BẢNG ĐIỀU TRA LINH KIỆN MÀI":
 * table 1 = flatness before/after (OUT1..n + Tổng) with a ○/△/X per sample; table 2 = thickness
 * before/after ①②③ + the cut amount ①②③ with a ○/△/X per sample. One row per sample up to the last
 * measured one (see visibleSamples), values are positional so a blank sample keeps its row. The spec'd columns (Tổng ×2, Lượng mài) have a
 * clickable header that opens the SPC panel; OUT and thickness columns are display-only.
 */
export default function SheetGrind({ items, selectedOrdinal, onSelectDim, extra }: Props) {
  const { t } = useTranslation();
  const byName = new Map(items.map((i) => [i.name, i]));
  const outCount = [1, 2, 3, 4].filter(
    (k) => byName.has(`${FLAT_BEFORE} – OUT${k}`) || byName.has(`${FLAT_AFTER} – OUT${k}`),
  ).length;
  const tools = (extra?.tools ?? {}) as Record<string, string>;
  const fileMarks = (extra?.fileMarks ?? {}) as Record<string, (string | null)[]>;

  const flatBefore = byName.get(FLAT_BEFORE);
  const flatAfter = byName.get(FLAT_AFTER);
  const cut = byName.get(CUT);
  const toolOf = (name: string) => tools[name] ?? '—';

  const fmt = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(3));
  const plainCell = (key: string, v: number | null | undefined, testId?: string) => (
    <td
      key={key}
      data-testid={testId}
      className="val"
      style={v == null ? { color: 'var(--muted-2)' } : undefined}
    >
      {fmt(v)}
    </td>
  );
  /** A spec'd value: NG red / WARN orange per the same rule that marks the sample. */
  const specCell = (key: string, v: number | null | undefined, item: IpqcItem | undefined, testId: string) => {
    if (v == null) return plainCell(key, v, testId);
    const m = item?.lsl != null && item.usl != null ? judge([v], item.lsl, item.usl) : 'OK';
    return (
      <td key={key} data-testid={testId} className={m === 'OK' ? 'val' : MARK_CLS[m]}>
        {fmt(v)}
      </td>
    );
  };
  const markCell = (key: string, m: Mark | null, testId: string) => (
    <td key={key} data-testid={testId} className={m ? MARK_CLS[m] : 'val'}>
      {m ? MARK_GLYPH[m] : '—'}
    </td>
  );
  const selectableTh = (item: IpqcItem | undefined, testId: string, label: string) => (
    <th
      data-testid={testId}
      className={item && selectedOrdinal === item.ordinal ? 'sel' : undefined}
      style={item ? { cursor: 'pointer' } : undefined}
      title={item ? t('ipqc.phieu.tooltip_chart') : undefined}
      onClick={item ? () => onSelectDim(item) : undefined}
    >
      {label}
      {item && <span style={{ marginLeft: 4 }}>↗</span>}
    </th>
  );

  const flatMarksBefore = flatBefore ? sampleMarks(flatBefore, 1, fileMarks[FLAT_BEFORE]) : [];
  const flatMarksAfter = flatAfter ? sampleMarks(flatAfter, 1, fileMarks[FLAT_AFTER]) : [];
  const cutMarks = cut ? sampleMarks(cut, 3, fileMarks[CUT]) : [];
  const outs = Array.from({ length: outCount }, (_, k) => k + 1);
  const thick = (base: string, p: number) => byName.get(`${base} ${POINTS[p]}`);

  const samples = visibleSamples(items);
  /** Spec/tool values: centered and in body text color — the muted .std default is hard to read on dark. */
  const center = { textAlign: 'center', color: 'var(--text)', fontSize: 12.5 } as const;
  /**
   * Fixed widths for No and mark columns so both tables line up and don't reflow per lot.
   * Each group is `dataCols` value columns followed by one mark column.
   */
  const colgroup = (groups: number[]) => (
    <colgroup>
      <col style={{ width: 96 }} />
      {groups.flatMap((dataCols, g) => [
        ...Array.from({ length: dataCols }, (_, i) => <col key={`d${g}-${i}`} />),
        <col key={`m${g}`} style={{ width: 120 }} />,
      ])}
    </colgroup>
  );
  const tableStyle = { tableLayout: 'fixed' } as const;
  /**
   * ①②③ glyphs render tiny in the UI font, so draw the point number as a CSS circle badge instead.
   * The glyph stays as the accessible label so the header still reads ①/②/③.
   */
  const pointGlyph = (p: string) => (
    <span
      aria-label={p}
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20,
        borderRadius: '50%', border: '1.5px solid currentColor', fontSize: 11.5, fontWeight: 700, lineHeight: 1,
      }}
    >
      {POINTS.indexOf(p) + 1}
    </span>
  );
  const notMeasured = (cols: number, testId: string) => (
    <tr>
      <td colSpan={cols} data-testid={testId} style={{ textAlign: 'center', color: 'var(--muted)', fontStyle: 'italic' }}>
        {t('ipqc.grind.not_measured')}
      </td>
    </tr>
  );
  const hasAny = (list: (IpqcItem | undefined)[]) => list.some((it) => it?.readings.some((v) => v != null));
  const flatItems = [flatBefore, flatAfter, ...outs.flatMap((k) => [
    byName.get(`${FLAT_BEFORE} – OUT${k}`), byName.get(`${FLAT_AFTER} – OUT${k}`)])];
  const thickItems = [cut, ...[0, 1, 2].flatMap((p) => [thick(THICK_BEFORE, p), thick(THICK_AFTER, p)])];
  const specRow = (label: string, cells: (JSX.Element | null)[]) => (
    <tr>
      <th>{label}</th>
      {cells}
    </tr>
  );

  return (
    <div className="overflow-auto" data-testid="sheet-grind">
      {/* Table 1 — flatness */}
      <table className="sheet" style={{ ...tableStyle, marginBottom: 20 }}>
        {/* Each group's mark sits right after its Tổng, so a value and its ○/△/X read together. */}
        {colgroup([outCount + 1, outCount + 1])}
        <thead>
          <tr>
            <th rowSpan={2}>{t('ipqc.grind.no')}</th>
            <th colSpan={outCount + 2}>{t('ipqc.grind.flat_before')}</th>
            <th colSpan={outCount + 2}>{t('ipqc.grind.flat_after')}</th>
          </tr>
          <tr>
            {outs.map((k) => <th key={`b${k}`}>{`OUT${k}`}</th>)}
            {selectableTh(flatBefore, 'hdr-flat-before', t('ipqc.grind.total'))}
            <th data-testid="hdr-mark-flat-before">{t('ipqc.grind.mark')}</th>
            {outs.map((k) => <th key={`a${k}`}>{`OUT${k}`}</th>)}
            {selectableTh(flatAfter, 'hdr-flat-after', t('ipqc.grind.total'))}
            <th data-testid="hdr-mark-flat-after">{t('ipqc.grind.mark')}</th>
          </tr>
          {specRow(t('ipqc.grind.spec'), [
            <td key="s1" className="std" colSpan={outCount + 1} style={center}>{specLabel(flatBefore)}</td>,
            <td key="s1m" />,
            <td key="s2" className="std" colSpan={outCount + 1} style={center}>{specLabel(flatAfter)}</td>,
            <td key="s2m" />,
          ])}
          {specRow(t('ipqc.grind.tool'), [
            <td key="t1" className="std" colSpan={outCount + 1} style={center}>{toolOf(FLAT_BEFORE)}</td>,
            <td key="t1m" />,
            <td key="t2" className="std" colSpan={outCount + 1} style={center}>{toolOf(FLAT_AFTER)}</td>,
            <td key="t2m" />,
          ])}
        </thead>
        <tbody>
          {!hasAny(flatItems) && notMeasured(2 * (outCount + 2) + 1, 'flat-not-measured')}
          {hasAny(flatItems) && Array.from({ length: samples }, (_, i) => (
            <tr key={i}>
              <td className="lbl" style={{ textAlign: 'center' }}>{i + 1}</td>
              {outs.map((k) => plainCell(`b${k}`, byName.get(`${FLAT_BEFORE} – OUT${k}`)?.readings[i]))}
              {specCell('bt', flatBefore?.readings[i], flatBefore, `flat-before-${i + 1}`)}
              {markCell('mb', flatMarksBefore[i] ?? null, `mark-flat-before-${i + 1}`)}
              {outs.map((k) => plainCell(`a${k}`, byName.get(`${FLAT_AFTER} – OUT${k}`)?.readings[i]))}
              {specCell('at', flatAfter?.readings[i], flatAfter, `flat-after-${i + 1}`)}
              {markCell('ma', flatMarksAfter[i] ?? null, `mark-flat-after-${i + 1}`)}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Table 2 — thickness + cut amount */}
      <table className="sheet" style={tableStyle}>
        {colgroup([9])}
        <thead>
          <tr>
            <th rowSpan={2}>{t('ipqc.grind.no')}</th>
            <th colSpan={3}>{t('ipqc.grind.thick_before')}</th>
            <th colSpan={3}>{t('ipqc.grind.thick_after')}</th>
            {/* The cut item spans all 3 points, so the SPC link sits on the group header, not on ①. */}
            <th
              colSpan={3}
              data-testid="hdr-grind"
              className={cut && selectedOrdinal === cut.ordinal ? 'sel' : undefined}
              style={cut ? { cursor: 'pointer' } : undefined}
              title={cut ? t('ipqc.phieu.tooltip_chart') : undefined}
              onClick={cut ? () => onSelectDim(cut) : undefined}
            >
              {t('ipqc.grind.cut')}
              {cut && <span style={{ marginLeft: 4 }}>↗</span>}
            </th>
            <th rowSpan={2}>{t('ipqc.grind.mark')}</th>
          </tr>
          <tr>
            {POINTS.map((p, k) => <th key={`tb${k}`} data-testid={`hdr-thick-before-${k + 1}`}>{pointGlyph(p)}</th>)}
            {POINTS.map((p, k) => <th key={`ta${k}`} data-testid={`hdr-thick-after-${k + 1}`}>{pointGlyph(p)}</th>)}
            {POINTS.map((p, k) => <th key={`c${k}`}>{pointGlyph(p)}</th>)}
          </tr>
          {specRow(t('ipqc.grind.spec'), [
            <td key="s1" className="std" colSpan={6} />,
            <td key="s2" className="std" colSpan={3} style={center}>{specLabel(cut)}</td>,
            <td key="s3" />,
          ])}
          {specRow(t('ipqc.grind.tool'), [
            <td key="t1" className="std" colSpan={6} />,
            <td key="t2" className="std" colSpan={3} style={center}>{toolOf(CUT)}</td>,
            <td key="t3" />,
          ])}
        </thead>
        <tbody>
          {!hasAny(thickItems) && notMeasured(11, 'thick-not-measured')}
          {hasAny(thickItems) && Array.from({ length: samples }, (_, i) => (
            <tr key={i}>
              <td className="lbl" style={{ textAlign: 'center' }}>{i + 1}</td>
              {POINTS.map((_p, p) => plainCell(`tb${p}`, thick(THICK_BEFORE, p)?.readings[i]))}
              {POINTS.map((_p, p) => plainCell(`ta${p}`, thick(THICK_AFTER, p)?.readings[i]))}
              {POINTS.map((_p, p) => specCell(`c${p}`, cut?.readings[i * 3 + p], cut, `grind-${i + 1}-${p + 1}`))}
              {markCell('mc', cutMarks[i] ?? null, `mark-grind-${i + 1}`)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
