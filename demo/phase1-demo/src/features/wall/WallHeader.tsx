import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Clock from './Clock';
import LangToggle from './LangToggle';
import PhHeaderReadout from './PhHeaderReadout';
import Phase2Switch from '@/components/common/Phase2Switch';

/** Gear icon for the settings entry point (mockup wall-v2 header). */
function GearIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.03z" />
    </svg>
  );
}

export default function WallHeader() {
  const { t } = useTranslation();
  return (
    <header
      className="grid grid-cols-[1fr_auto_1fr] items-center gap-6 px-8"
      style={{ height: 68 }}
    >
      {/* Andon status (left) — PH water-treatment latest readings */}
      <div className="flex items-center gap-4 justify-self-start">
        <PhHeaderReadout />
      </div>
      {/* Title (center) */}
      <div className="text-center">
        <h1
          className="panel-title text-4xl font-bold whitespace-nowrap"
          style={{
            display: 'inline-block',
            border: 'none',
            padding: 0,
            margin: 0,
            letterSpacing: '0.06em',
          }}
        >
          {t('wall.title')}
        </h1>
      </div>
      {/* Clock + lang + settings (right) */}
      <div className="flex items-center gap-5 justify-self-end">
        <Phase2Switch size="lg" />
        <Clock />
        <LangToggle />
        {/* Router Link (not <a href>) so navigation preserves the in-memory access token. */}
        <Link to="/settings" title="Cài đặt" className="settings-btn" aria-label="Cài đặt">
          <GearIcon />
        </Link>
      </div>
    </header>
  );
}
