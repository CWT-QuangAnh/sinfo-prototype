import { useTranslation } from 'react-i18next';

export default function WallFooter() {
  const { t } = useTranslation();
  // The legend IS the colour contract the wall is read by, so it lists every hue that carries
  // meaning. The first three are verdicts (Đạt / Cảnh báo / NG); the last three are NOT — pending is
  // a queue state, cyan is progress-done, target is a threshold. --accent (cyan) is legended as
  // "Đã thực hiện" precisely because it must never be mistaken for a verdict: it is the *quantity*
  // filled in on a progress bar (BlockIpqc / BlockPlan lanes), which is why those bars are cyan and
  // not green. --plan (white) is deliberately absent, and stayed out when re-asked: white is not a
  // chosen hue but the default, and it carries two jobs — the KẾ HOẠCH denominator (IqcBlock /
  // BlockOqc cards, BlockPlan lanes) AND plain emphasis (the 07/22 date) — so legending it would
  // promise a one-colour-one-meaning it cannot keep. The KẾ HOẠCH card already says so in words.
  const legend = [
    { key: 'ok', color: 'var(--success)' },
    { key: 'warn', color: 'var(--warn)' },
    { key: 'ng', color: 'var(--danger)' },
    { key: 'pending', color: 'var(--pending)' },
    { key: 'done', color: 'var(--accent)' },
    { key: 'target', color: 'var(--target)' },
  ] as const;
  return (
    <footer className="flex items-center justify-between px-8" style={{ height: 46 }}>
      <div className="flex items-center gap-5 text-sm">
        {legend.map(({ key, color }) => (
          <span key={key} className="flex items-center gap-2">
            <span className="dot" style={{ color, background: color }} />
            <span style={{ color: 'var(--muted)' }}>{t(`wall.status.${key}`)}</span>
          </span>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <span className="chip chip-cyan">SINFONIA MICROTEC</span>
      </div>
    </footer>
  );
}
