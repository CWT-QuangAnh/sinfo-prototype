import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useTargets, useUpdateTargets } from '@/api/settings/settings';
import type { QcTarget } from '@/api/settings/types';
import type { ComparisonOp } from '@/api/settings/operator';
import { OP_LABEL, OP_ORDER } from '@/api/settings/operator';
import SectionSave from './SectionSave';
import { useAuthStore } from '@/store/auth';
import ReadOnlyBanner from './ReadOnlyBanner';

/** Mockup defaults shown one decimal place; keeps "99.0"/"100.0" rather than "99"/"100". */
const fmtPct = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

const NUM_FIELDS = [
  'claimTarget', 'qualityInfoTarget', 'cooperationTarget',
  'btclMaxDefectRate', 'iqcOkTarget', 'oqcOkTarget', 'ipqcTarget',
] as const;
type NumField = (typeof NUM_FIELDS)[number];

/** The 4 percentage targets — validated 0–100 with ≤2 decimals; the rest are non-negative integers. */
const PCT_FIELDS: NumField[] = ['btclMaxDefectRate', 'iqcOkTarget', 'oqcOkTarget', 'ipqcTarget'];

const OP_FIELDS = [
  'claimTargetOp', 'qualityInfoTargetOp', 'cooperationTargetOp',
  'btclMaxDefectRateOp', 'iqcOkTargetOp', 'oqcOkTargetOp', 'ipqcTargetOp',
] as const;
type OpField = (typeof OP_FIELDS)[number];

type Values = Record<NumField, string>;
type Ops = Record<OpField, ComparisonOp>;

const toValues = (t: QcTarget): Values => ({
  claimTarget: String(t.claimTarget),
  qualityInfoTarget: String(t.qualityInfoTarget),
  cooperationTarget: String(t.cooperationTarget),
  btclMaxDefectRate: fmtPct(t.btclMaxDefectRate),
  iqcOkTarget: fmtPct(t.iqcOkTarget),
  oqcOkTarget: fmtPct(t.oqcOkTarget),
  ipqcTarget: fmtPct(t.ipqcTarget),
});

const toOps = (t: QcTarget): Ops => ({
  claimTargetOp: t.claimTargetOp,
  qualityInfoTargetOp: t.qualityInfoTargetOp,
  cooperationTargetOp: t.cooperationTargetOp,
  btclMaxDefectRateOp: t.btclMaxDefectRateOp,
  iqcOkTargetOp: t.iqcOkTargetOp,
  oqcOkTargetOp: t.oqcOkTargetOp,
  ipqcTargetOp: t.ipqcTargetOp,
});

export default function ThresholdsSection() {
  const { t } = useTranslation();
  const { data } = useTargets();
  const update = useUpdateTargets();
  const canEdit = useAuthStore((s) => s.can('settings.targets.edit'));
  const [v, setV] = useState<Values | null>(null);
  const [ops, setOps] = useState<Ops | null>(null);

  // Seed the editable copy once the server value lands (and re-seed if it changes underneath us).
  useEffect(() => {
    if (data) {
      setV(toValues(data));
      setOps(toOps(data));
    }
  }, [data]);

  // Per-field validation: required, numeric format, integer for counts, 0–100 + ≤2 decimals for %.
  const errorFor = (k: NumField, raw: string): string | null => {
    const s = raw.trim();
    if (s === '') return t('settings.targets.validation.required');
    if (PCT_FIELDS.includes(k)) {
      if (!/^\d+(\.\d+)?$/.test(s)) return t('settings.targets.validation.number');
      if (!/^\d+(\.\d{1,2})?$/.test(s)) return t('settings.targets.validation.decimals');
      const n = Number(s);
      if (n < 0 || n > 100) return t('settings.targets.validation.range');
      return null;
    }
    if (!/^\d+$/.test(s)) return t('settings.targets.validation.integer');
    return null;
  };

  const errors = useMemo(
    () => (v ? Object.fromEntries(NUM_FIELDS.map((k) => [k, errorFor(k, v[k])])) as Record<NumField, string | null> : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [v],
  );
  const hasError = errors ? Object.values(errors).some(Boolean) : true;

  const set = (k: NumField) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV((prev) => (prev ? { ...prev, [k]: e.target.value } : prev));

  const setOp = (k: OpField) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    setOps((prev) => (prev ? { ...prev, [k]: e.target.value as ComparisonOp } : prev));

  const numInput = (k: NumField) => (
    <div className="flex flex-col">
      <input
        className="input numeric"
        value={v?.[k] ?? ''}
        onChange={set(k)}
        data-field={k}
        disabled={!canEdit}
        aria-invalid={!!errors?.[k]}
      />
      {errors?.[k] && (
        <span className="text-[11px] mt-0.5" data-error={k} style={{ color: 'var(--danger)' }}>
          {errors[k]}
        </span>
      )}
    </div>
  );

  const opSelect = (k: OpField) => (
    <select
      className="input"
      value={ops?.[k] ?? 'EQ'}
      onChange={setOp(k)}
      data-op={k}
      disabled={!canEdit}
      style={{ width: 56, textAlign: 'center' }}
    >
      {OP_ORDER.map((op) => (
        <option key={op} value={op}>{OP_LABEL[op]}</option>
      ))}
    </select>
  );

  const onSave = () => {
    if (!v || !ops) return Promise.reject(new Error('not-loaded'));
    const body: QcTarget = {
      claimTarget: Number(v.claimTarget),
      qualityInfoTarget: Number(v.qualityInfoTarget),
      cooperationTarget: Number(v.cooperationTarget),
      btclMaxDefectRate: Number(v.btclMaxDefectRate),
      iqcOkTarget: Number(v.iqcOkTarget),
      oqcOkTarget: Number(v.oqcOkTarget),
      ipqcTarget: Number(v.ipqcTarget),
      ...ops,
    };
    return update.mutateAsync(body);
  };

  return (
    <section id="thresholds" className="panel p-6">
      <div className="section-title">{t('settings.targets.section')}</div>
      {!canEdit && <ReadOnlyBanner />}

      <div className="row">
        <div>
          <div className="label">{t('settings.targets.claim.label')}</div>
          <div className="help">{t('settings.targets.claim.help')}</div>
        </div>
        <div className="flex flex-col gap-2">
          <div className="num-input">
            <span className="unit" style={{ width: 96 }}>{t('settings.targets.claim.claim')}</span>
            {opSelect('claimTargetOp')}
            {numInput('claimTarget')}
            <span className="unit">{t('settings.targets.unit.casesPerYear')}</span>
          </div>
          <div className="num-input">
            <span className="unit" style={{ width: 96 }}>{t('settings.targets.claim.qualityInfo')}</span>
            {opSelect('qualityInfoTargetOp')}
            {numInput('qualityInfoTarget')}
            <span className="unit">{t('settings.targets.unit.casesPerYear')}</span>
          </div>
          <div className="num-input">
            <span className="unit" style={{ width: 96 }}>{t('settings.targets.claim.cooperation')}</span>
            {opSelect('cooperationTargetOp')}
            {numInput('cooperationTarget')}
            <span className="unit">{t('settings.targets.unit.casesPerYear')}</span>
          </div>
        </div>
      </div>

      <div className="row">
        <div>
          <div className="label">{t('settings.targets.btcl.label')}</div>
          <div className="help">{t('settings.targets.btcl.help')}</div>
        </div>
        <div className="num-input">
          <span className="unit" style={{ width: 96 }}>{t('settings.targets.btcl.field')}</span>
          {opSelect('btclMaxDefectRateOp')}
          {numInput('btclMaxDefectRate')}
          <span className="unit">%</span>
        </div>
      </div>

      <div className="row">
        <div>
          <div className="label">{t('settings.targets.iqc.label')}</div>
          <div className="help">{t('settings.targets.iqc.help')}</div>
        </div>
        <div className="num-input">
          <span className="unit" style={{ width: 96 }}>{t('settings.targets.iqc.field')}</span>
          {opSelect('iqcOkTargetOp')}
          {numInput('iqcOkTarget')}
          <span className="unit">%</span>
        </div>
      </div>

      <div className="row">
        <div>
          <div className="label">{t('settings.targets.oqc.label')}</div>
          <div className="help">{t('settings.targets.oqc.help')}</div>
        </div>
        <div className="num-input">
          <span className="unit" style={{ width: 96 }}>{t('settings.targets.oqc.field')}</span>
          {opSelect('oqcOkTargetOp')}
          {numInput('oqcOkTarget')}
          <span className="unit">%</span>
        </div>
      </div>

      <div className="row">
        <div>
          <div className="label">{t('settings.targets.ipqc.label')}</div>
          <div className="help">{t('settings.targets.ipqc.help')}</div>
        </div>
        <div className="num-input">
          <span className="unit" style={{ width: 96 }}>{t('settings.targets.ipqc.field')}</span>
          {opSelect('ipqcTargetOp')}
          {numInput('ipqcTarget')}
          <span className="unit">%</span>
        </div>
      </div>

      {canEdit && (
        <SectionSave
          testId="thresholds"
          label={t('settings.targets.save')}
          disabled={!v || !ops || hasError}
          onSave={onSave}
        />
      )}
    </section>
  );
}
