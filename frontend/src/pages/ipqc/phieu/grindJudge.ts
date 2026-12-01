/**
 * Per-sample ○/△/X judging for the GRIND phiếu. Mirrors the backend GrindJudge exactly (spec §5):
 * values are rounded to 3 dp HALF_UP, NG outside [lsl, usl] (inclusive), WARN beyond the 10% bands
 * CHD/CHT, else OK. A one-sided spec (lsl = 0) has no lower band (CHD = 0).
 */
export type Mark = 'OK' | 'WARN' | 'NG';

/** Round to `dp` places, half away from zero. The toFixed(10) pass strips binary noise first, so
 *  0.1005 (stored as 0.10049999…) rounds up the way BigDecimal HALF_UP does on the decimal text. */
function roundHalfUp(v: number, dp: number): number {
  const clean = Number(Math.abs(v).toFixed(10));
  const r = Number(`${Math.round(Number(`${clean}e${dp}`))}e-${dp}`);
  return v < 0 ? -r : r;
}

export function judge(values: number[], lsl: number, usl: number): Mark {
  const span = usl - lsl;
  const chd = lsl === 0 ? 0 : Number((lsl + 0.1 * span).toFixed(10));
  const cht = Number((usl - 0.1 * span).toFixed(10));
  const rounded = values.map((v) => roundHalfUp(v, 3));
  if (rounded.some((v) => v < lsl || v > usl)) return 'NG';
  if (rounded.some((v) => v < chd || v > cht)) return 'WARN';
  return 'OK';
}

const FILE_MARK: Record<string, Mark> = { '○': 'OK', '△': 'WARN', X: 'NG', '×': 'NG' };

/**
 * Mark for each of the 10 samples. `perSample` is how many consecutive readings belong to a sample
 * (1 for flatness Tổng, 3 for Lượng cắt mài ①②③). A sample with no value has no mark. When the item
 * carries no spec, the workbook's own mark is used — only for samples that have a measured value.
 */
export function sampleMarks(
  item: { readings: (number | null)[]; lsl: number | null; usl: number | null },
  perSample: 1 | 3,
  fileMarks?: (string | null)[],
): (Mark | null)[] {
  return Array.from({ length: 10 }, (_, i) => {
    const values: number[] = [];
    for (let p = 0; p < perSample; p++) {
      const v = item.readings[i * perSample + p];
      if (v != null) values.push(v);
    }
    if (values.length === 0) return null;
    if (item.lsl != null && item.usl != null) return judge(values, item.lsl, item.usl);
    const fm = fileMarks?.[i];
    return fm ? (FILE_MARK[fm.trim()] ?? null) : null;
  });
}
