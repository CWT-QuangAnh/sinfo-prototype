import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

const p = (n: number) => String(n).padStart(2, '0');

function time(d: Date): string {
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export default function Clock() {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  // Weekday localized per locale (mockup wall-v2 shows e.g. "27-05-2026 · THỨ TƯ").
  const days = t('wall.clock.days', { returnObjects: true }) as string[];
  const date = `${p(now.getDate())}-${p(now.getMonth() + 1)}-${now.getFullYear()} · ${days[now.getDay()]}`;
  return (
    <div data-testid="wall-clock" className="text-right">
      <div className="numeric text-4xl font-bold" style={{ textShadow: '0 0 14px var(--glow-cyan)' }}>
        {time(now)}
      </div>
      <div className="numeric text-sm" style={{ color: 'var(--muted)' }}>
        {date}
      </div>
    </div>
  );
}
