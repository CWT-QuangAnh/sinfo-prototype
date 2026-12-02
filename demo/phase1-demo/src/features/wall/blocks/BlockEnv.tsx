import { useTranslation } from 'react-i18next';
import BlockFrame from './BlockFrame';
import BlockEmptyState from './BlockEmptyState';
import type { EnvData } from './dkmtMapper';

export type { EnvData, EnvSensor, EnvGroup } from './dkmtMapper';

const fmtTemp = (t: number | null) => (t == null ? '—' : t.toFixed(1));
// At most 1 decimal, no forced trailing zero (52 → "52", 52.55 → "52.6"). Rounding here also keeps a
// long-decimal sensor reading from widening the row and breaking the tile layout.
const fmtHum = (h: number | null) => (h == null ? '—' : String(Math.round(h * 10) / 10));

/** Badge phán định ngưng tụ ở header — chỉ hiện OK/NG, không kèm nhãn. Là chữ phẳng trong hộp `.sub`
 *  chuẩn của header (không pill lồng bên trong): hộp duy nhất được tô xanh/đỏ theo verdict qua CSS
 *  `.sub:has(...)`, giữ "một hue cho một trạng thái" mà không lồng hai viền. */
function CondensationBadge({ verdict }: { verdict: 'OK' | 'NG' }) {
  return (
    <span className={`env-verdict ${verdict === 'NG' ? 'env-verdict-red' : 'env-verdict-green'}`}>
      {verdict}
    </span>
  );
}

export default function BlockEnv({ data, gridArea }: { data: EnvData | null; gridArea: string }) {
  const { t } = useTranslation();
  return (
    <BlockFrame
      num={8}
      title={t('wall.block.env')}
      gridArea={gridArea}
      state="ready"
      sub={data?.condensation ? <CondensationBadge verdict={data.condensation} /> : undefined}
    >
      {data ? (
        <>
          <div className="flex flex-col flex-1 min-h-0 justify-between overflow-hidden">
            {data.groups.map((g) => (
              <div key={`${g.factory}-${g.floor}`}>
                <div
                  className="flex items-center gap-1.5 numeric"
                  style={{ fontSize: '16px', fontWeight: 700, letterSpacing: '0.08em', color: 'var(--accent)', opacity: 0.9, margin: '0 2px 3px', textTransform: 'uppercase' }}
                >
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--accent)', boxShadow: '0 0 6px rgba(56,189,248,0.6)' }} />
                  {g.factory}·{g.floor}
                </div>
                {g.areas.map((s) => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between${s.alert ? ' pulse' : ''}`}
                    style={
                      s.alert
                        ? { padding: '2px 7px', borderLeft: '2px solid var(--danger)', background: 'rgba(239,68,68,0.07)', borderRadius: '0 6px 6px 0' }
                        : { padding: '2px 7px' }
                    }
                  >
                    <span className="flex items-center gap-1 truncate min-w-0" style={{ fontSize: '18px', lineHeight: 1.2, color: 'var(--text)' }}>
                      {s.alert && <span className="glow-red shrink-0" style={{ fontSize: '12px' }}>▲</span>}
                      <span className="truncate">{t(`wall.env.area.${s.id}`, { defaultValue: s.name })}</span>
                    </span>
                    <span className="flex items-baseline gap-0.5 shrink-0">
                      {/* A reading is a measurement, not a verdict: both numbers stay white until the
                          area breaches its threshold, and only then does the row go red (with ▲). Temp
                          used to be green and humidity cyan, which told a passing worker "OK" about a
                          number that carries no pass/fail at all — the one thing the wall's colour code
                          must never do. Red here is the SAME red as NG everywhere else. */}
                      <span className="numeric" style={{ fontSize: '24px', lineHeight: 1, fontWeight: 700, color: s.alert ? 'var(--danger)' : 'var(--text)' }}>{fmtTemp(s.temp)}</span>
                      <span style={{ fontSize: '12px', color: s.alert ? 'var(--danger)' : 'var(--muted)' }}>°C</span>
                      <span className="numeric ml-1.5" style={{ fontSize: '20px', lineHeight: 1, fontWeight: 700, color: s.alert ? 'var(--danger)' : 'var(--text)' }}>{fmtHum(s.humidity)}</span>
                      <span style={{ fontSize: '12px', color: s.alert ? 'var(--danger)' : 'var(--muted)' }}>%</span>
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      ) : (
        <BlockEmptyState />
      )}
    </BlockFrame>
  );
}
