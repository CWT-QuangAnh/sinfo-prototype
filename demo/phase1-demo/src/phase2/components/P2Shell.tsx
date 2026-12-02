import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import IqcShell from '@/pages/iqc/IqcShell';
import { useAuthStore } from '@/store/auth';
import { useLogoutMutation } from '@/api/auth';
import { roleOf } from '../store';
import { useTr } from '../i18n';
import '../p2.css';
import AssistantPanel from './AssistantPanel';
import DeviceLinkChip from './DeviceLink';

/** Menu Phase 2 — một hàng tab dưới thanh trên, cùng kiểu `.tab` của màn IQC Phase 1. */
const NAV: { to: string; vi: string; ja: string; end?: boolean }[] = [
  { to: '/p2', vi: 'Trang chủ', ja: 'ホーム', end: true },
  { to: '/p2/sheets', vi: 'Phiếu kiểm tra', ja: '検査票' },
  { to: '/p2/spc', vi: 'SPC', ja: 'SPC' },
  { to: '/p2/products', vi: 'Mã hàng', ja: '品番' },
  { to: '/p2/aql', vi: 'Quy tắc AQL', ja: 'AQLルール' },
  { to: '/p2/devices', vi: 'Thiết bị đo', ja: '測定機器' },
];

export const ROLE_LABEL: Record<string, [string, string]> = {
  admin: ['Admin', '管理者'],
  manager: ['Manager', 'マネージャー'],
  leader: ['Leader', 'リーダー'],
  operator: ['Operator', 'オペレーター'],
  viewer: ['Xem', '閲覧'],
};

function UserChip() {
  const tr = useTr();
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);
  const logout = useLogoutMutation();
  const navigate = useNavigate();
  const role = roleOf(user);
  const out = async () => {
    try {
      await logout.mutateAsync();
    } finally {
      clear();
      navigate('/login?next=/p2', { replace: true });
    }
  };
  return (
    <div className="flex items-center gap-2">
      <span className="p2-user" title={user?.username}>
        <b>{user?.fullName}</b>
        <span className="chip chip-cyan">{tr(...ROLE_LABEL[role])}</span>
      </span>
      <button type="button" className="btn btn-ghost" onClick={out} title={tr('Đăng xuất để đổi người dùng', 'ログアウトしてユーザー切替')}>
        {tr('Đăng xuất', 'ログアウト')}
      </button>
    </div>
  );
}

function LangSwitch() {
  const { i18n } = useTranslation();
  return (
    <div className="flex gap-1">
      {(['vi', 'ja'] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => i18n.changeLanguage(l)}
          className={`chip ${i18n.language === l ? 'chip-cyan' : 'chip-gray'}`}
          style={{ cursor: 'pointer' }}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export default function P2Shell({
  current,
  parent,
  backTo,
  actions,
  children,
}: {
  current: ReactNode;
  parent?: { label: ReactNode; to: string };
  backTo?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const tr = useTr();
  return (
    <IqcShell
      current={current}
      parent={parent ?? { label: 'CWT-CQMS', to: '/p2' }}
      backTo={backTo ?? '/'}
      backLabel={backTo ? tr('Quay lại', '戻る') : tr('Dashboard', 'ダッシュボード')}
      screenClass="iqc-screen p2-screen"
      actions={
        <>
          {actions}
          <DeviceLinkChip />
          <LangSwitch />
          <UserChip />
        </>
      }
    >
      <nav className="p2-nav no-print" aria-label="CWT-CQMS">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
            {tr(n.vi, n.ja)}
          </NavLink>
        ))}
      </nav>
      {children}
      <AssistantPanel />
    </IqcShell>
  );
}
