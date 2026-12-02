import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import IqcShell from './IqcShell';
import { useInitialEvalDetail } from '@/api/iqc/initialEval';
import { SearchableSelect, SelectOption } from '@/components/common/SearchableSelect';
import {
  VerdictKind,
  verdictKind,
  parseLimit,
  isOutOfLimit,
  itemVerdict,
  summarize,
} from './initialEvalView';
import './iqc.css';

/** Null/undefined/empty → em dash. */
const f = (v: string | number | null | undefined): string => (v != null ? String(v) : '—');

/** Strip floating-point noise from computed limits (e.g. 5.0600000000000005 → "5.06"). */
const fmtLim = (n: number): string => String(Number(n.toFixed(4)));

const CHIP: Record<VerdictKind, string> = {
  ok: 'chip-green',
  warn: 'chip-yellow',
  ng: 'chip-red',
  none: 'chip-cyan',
};
const SYM: Record<VerdictKind, string> = { ok: '○', warn: '△', ng: '✕', none: '—' };

export default function IqcInitialEvalPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const { data, isLoading } = useInitialEvalDetail(Number(id));

  const [pos, setPos] = useState('all');
  const [onlyIssues, setOnlyIssues] = useState(false);

  const items = data?.items ?? [];
  const summary = useMemo(() => summarize(items), [items]);

  // The position dropdown lists only △/✕ positions when "only issues" is on, so the picker itself
  // becomes the shortlist of problems. Selecting a No filters the cards down to that one position.
  const pool = useMemo(() => {
    if (!onlyIssues) return items;
    return items.filter((it) => {
      const v = itemVerdict(it);
      return v === 'warn' || v === 'ng';
    });
  }, [items, onlyIssues]);
  const posOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: t('iqc.initialEval.detail.all_positions') },
      ...pool.map((it) => ({ value: String(it.no), label: `No ${f(it.no)} · ${f(it.specNominal)}` })),
    ],
    [pool, t],
  );
  const visible = useMemo(
    () => pool.filter((it) => pos === 'all' || String(it.no) === pos),
    [pool, pos],
  );

  if (!data) {
    return (
      <IqcShell current={t('iqc.initialEval.detail.title')} parent={{ label: 'IQC', to: '/iqc#eval' }}>
        {isLoading ? (
          <p className="empty-state">{t('common.label.loading')}</p>
        ) : (
          <p className="empty-state">{t('iqc.initialEval.detail.not_found')}</p>
        )}
      </IqcShell>
    );
  }

  const overall = verdictKind(data.overallVerdict);

  return (
    <IqcShell current={data.drawingNo} parent={{ label: 'IQC', to: '/iqc#eval' }}>
      {/* Header card — NCC + part metadata + roll-up counts */}
      <section className="card eval-header">
        <div className="eval-header-top">
          <h2 className="page-title">{t('iqc.initialEval.detail.title')}</h2>
          <span className={`chip ${CHIP[overall]}`} style={{ fontSize: 13, padding: '4px 14px' }}>
            {SYM[overall]} {f(data.overallVerdict)}
          </span>
        </div>
        <dl className="kv-grid">
          <div><dt>{t('iqc.initialEval.detail.ncc')}</dt><dd>{f(data.supplierCode ?? data.supplierName)}</dd></div>
          <div><dt>{t('iqc.initialEval.detail.component')}</dt><dd>{f(data.drawingNo)}</dd></div>
          <div><dt>{t('iqc.initialEval.detail.part')}</dt><dd>{f(data.partName)}</dd></div>
          <div><dt>{t('iqc.initialEval.detail.date')}</dt><dd>{f(data.inspectionDate)}</dd></div>
        </dl>
        <div className="eval-counts">
          <div><span className="ec-num numeric">{summary.positions}</span><span className="ec-lbl">{t('iqc.initialEval.detail.summary_positions')}</span></div>
          <div><span className="ec-num numeric">{summary.cavities}</span><span className="ec-lbl">{t('iqc.initialEval.detail.summary_cavities')}</span></div>
          <div className="ec-tally">
            <span className="chip chip-green">○ {summary.ok}</span>
            <span className="chip chip-yellow">△ {summary.warn}</span>
            <span className="chip chip-red">✕ {summary.ng}</span>
          </div>
        </div>
      </section>

      {/* Quick filter — pick a measurement position without scrolling */}
      <section className="card eval-toolbar">
        <div className="eval-pos-select">
          <SearchableSelect
            options={posOptions}
            value={pos}
            onChange={setPos}
            searchPlaceholder={t('iqc.initialEval.detail.filter_placeholder')}
            ariaLabel={t('iqc.initialEval.detail.summary_positions')}
          />
        </div>
        <button
          type="button"
          className={`btn ${onlyIssues ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => {
            setOnlyIssues((v) => !v);
            setPos('all');
          }}
          aria-pressed={onlyIssues}
        >
          {t('iqc.initialEval.detail.filter_only_issues')}
        </button>
        <span className="eval-count-badge numeric">
          {t('iqc.initialEval.detail.count', { shown: visible.length, total: items.length })}
        </span>
      </section>

      {visible.length === 0 && <p className="empty-state">{t('iqc.initialEval.detail.no_match')}</p>}

      {/* One card per measurement position; values split into per-sample columns */}
      {visible.map((item, idx) => {
        const lower = parseLimit(item.limitLower);
        const upper = parseLimit(item.limitUpper);
        const sampleCount = item.cavities.reduce((m, c) => Math.max(m, c.samples.length), 0);
        const headKind = itemVerdict(item);
        return (
          <section className="card eval-item" key={item.no ?? idx}>
            <header className="eval-item-head">
              <span className="eval-no">{t('iqc.initialEval.detail.no')} {f(item.no)}</span>
              <span className={`chip ${CHIP[headKind]}`}>{SYM[headKind]}</span>
              <span>{t('iqc.initialEval.detail.spec')}: <b>{f(item.specNominal)}</b></span>
              <span>{t('iqc.initialEval.detail.tol')}: {f(item.toleranceRaw)}</span>
              {lower != null && upper != null && (
                <span className="numeric">{t('iqc.initialEval.detail.limit')}: {fmtLim(lower)}–{fmtLim(upper)}</span>
              )}
              <span>{t('iqc.initialEval.detail.tool')}: {f(item.tool)}</span>
            </header>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('iqc.initialEval.detail.cavity')}</th>
                  {Array.from({ length: sampleCount }, (_, i) => (
                    <th key={i} className="num">{t('iqc.initialEval.detail.sample')} {i + 1}</th>
                  ))}
                  <th className="center">{t('iqc.initialEval.detail.verdict')}</th>
                </tr>
              </thead>
              <tbody>
                {item.cavities.map((c, ci) => {
                  const kind = verdictKind(c.verdictSymbol);
                  return (
                    <tr key={`${idx}-${ci}`}>
                      <td className="eval-cav">{f(c.cavityLabel)}</td>
                      {Array.from({ length: sampleCount }, (_, si) => {
                        const s = c.samples[si];
                        const out = isOutOfLimit(s ?? null, lower, upper);
                        return (
                          <td key={si} className={`num numeric${out ? ' val-out' : ''}`}>
                            {f(s)}
                          </td>
                        );
                      })}
                      <td className="center">
                        <span className={`chip ${CHIP[kind]}`}>{c.verdictSymbol ?? SYM[kind]}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
    </IqcShell>
  );
}
