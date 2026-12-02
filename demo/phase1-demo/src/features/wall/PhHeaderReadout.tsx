import { useTranslation } from 'react-i18next';
import { usePhSummary } from '@/api/ph/summary';

function Line({ label, value, alert }: { label: string; value: number | null | undefined; alert: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2 leading-tight">
      <span className="uppercase tracking-wider text-[16px]" style={{ color: 'var(--muted)' }}>{label}</span>
      <span className={`numeric font-bold text-xl glow-${alert ? 'red' : 'cyan'}`}>
        {value != null ? value : t('wall.ph.noData')}
      </span>
    </div>
  );
}

export default function PhHeaderReadout() {
  const { t } = useTranslation();
  const { data } = usePhSummary();
  // The "(5-9PH)" suffix is interpolated from the SAME server-side bounds that raise the alert
  // flag, so the label can never advertise a range the colouring does not use. Empty until the
  // first fetch lands — the value beside it reads "—" at that point anyway.
  return (
    <div className="flex flex-col gap-1 justify-self-start">
      <Line
        label={t('wall.ph.stp', { range: data?.stpRange ?? '' })}
        value={data?.phStpValue}
        alert={data?.stpAlert ?? false}
      />
      <Line
        label={t('wall.ph.wwtp', { range: data?.wwtpRange ?? '' })}
        value={data?.phWwtpValue}
        alert={data?.wwtpAlert ?? false}
      />
    </div>
  );
}
