import { ReactNode, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLogoutMutation } from '@/api/auth';
import { useAuthStore } from '@/store/auth';
import AccountsSection from './AccountsSection';
import RolesSection from './RolesSection';
import SuppliersSection from './SuppliersSection';
import CustomersSection from './CustomersSection';
import OqcProductsSection from './OqcProductsSection';
import IqcComponentsSection from './IqcComponentsSection';
import IpqcCodesSection from './IpqcCodesSection';
import ThresholdsSection from './ThresholdsSection';
import DkmtThresholdsSection from './DkmtThresholdsSection';
import PhThresholdsSection from './PhThresholdsSection';
import MoldDisplaySection from './MoldDisplaySection';
import IpqcDisplaySection from './IpqcDisplaySection';
import AlertsSection from './AlertsSection';
import PasswordSection from './PasswordSection';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import './settings.css';

const LogoutIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
  </svg>
);

type SectionId = 'thresholds' | 'dkmt-thresholds' | 'ph-thresholds' | 'mold-display' | 'ipqc-display' | 'alerts' | 'roles' | 'accounts' | 'suppliers' | 'customers' | 'oqc-products' | 'iqc-components' | 'ipqc-codes' | 'password' | 'logout';

/** `requires` = mã quyền cần có để THẤY mục đó. Không có `requires` ⇒ luôn hiện (các màn ngưỡng
 *  vẫn đọc được, chỉ hiện ReadOnlyBanner khi không đủ quyền ghi). */
const NAV: { group: string; items: { id: SectionId; labelKey: string; icon: ReactNode; requires?: string }[] }[] = [
  {
    group: 'settings.group.quality',
    items: [
      {
        id: 'thresholds',
        labelKey: 'settings.nav.targets',
        icon: <path d="M3 12l4-4 4 4 4-8 6 12" />,
      },
      {
        id: 'dkmt-thresholds',
        labelKey: 'settings.nav.dkmt',
        icon: <path d="M14 4v10.5a4 4 0 1 1-4 0V4a2 2 0 1 1 4 0z" />,
      },
      {
        id: 'ph-thresholds',
        labelKey: 'settings.nav.ph',
        icon: <path d="M12 3s5 6 5 9.5A5 5 0 0 1 7 12.5C7 9 12 3 12 3z" />,
      },
      {
        id: 'mold-display',
        labelKey: 'settings.nav.mold',
        icon: (
          <>
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="M3 10h18M9 10v9" />
          </>
        ),
      },
      {
        id: 'ipqc-display',
        labelKey: 'settings.nav.ipqc',
        icon: (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M8 12l3 3 5-6" />
          </>
        ),
      },
      {
        id: 'alerts',
        labelKey: 'settings.nav.alerts',
        icon: (
          <>
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
            <path d="M10 21a2 2 0 0 0 4 0" />
          </>
        ),
      },
    ],
  },
  {
    group: 'settings.group.permissions',
    items: [
      {
        id: 'roles',
        labelKey: 'settings.nav.roles',
        icon: (
          <>
            <path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4z" />
            <path d="M9 12l2 2 4-4" />
          </>
        ),
      },
      {
        id: 'accounts',
        labelKey: 'settings.nav.accounts',
        requires: 'settings.account.manage',
        icon: (
          <>
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
          </>
        ),
      },
    ],
  },
  {
    group: 'settings.group.master',
    items: [
      {
        id: 'suppliers',
        labelKey: 'settings.nav.suppliers',
        requires: 'settings.master.edit',
        icon: (
          <>
            <path d="M3 7h18M3 7l1.5 12a2 2 0 0 0 2 1.8h11a2 2 0 0 0 2-1.8L21 7M3 7l3-4h12l3 4" />
          </>
        ),
      },
      {
        id: 'customers',
        labelKey: 'settings.nav.customers',
        requires: 'settings.master.edit',
        icon: (
          <>
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
          </>
        ),
      },
      {
        id: 'oqc-products',
        labelKey: 'settings.nav.oqcProducts',
        requires: 'settings.master.edit',
        icon: (
          <>
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M3 9h18M8 4v16" />
          </>
        ),
      },
      {
        id: 'iqc-components',
        labelKey: 'settings.nav.iqcComponents',
        requires: 'settings.master.edit',
        icon: (
          <>
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M7 8h10M7 12h10M7 16h6" />
          </>
        ),
      },
      {
        id: 'ipqc-codes',
        labelKey: 'settings.nav.ipqcCodes',
        requires: 'settings.master.edit',
        icon: (
          <>
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M7 8h4M7 12h4M7 16h4M14 8h3M14 12h3" />
          </>
        ),
      },
    ],
  },
  {
    group: 'settings.group.account',
    items: [
      {
        id: 'password',
        labelKey: 'settings.nav.password',
        icon: (
          <>
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </>
        ),
      },
      {
        id: 'logout',
        labelKey: 'settings.nav.logout',
        icon: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
      },
    ],
  },
];

export default function SettingsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const email = useAuthStore((s) => s.user?.email ?? '');
  const clear = useAuthStore((s) => s.clear);
  const isAdmin = useAuthStore((s) => s.hasRole('ADMIN'));
  const logoutMut = useLogoutMutation();

  // Ẩn hẳn mục nào user không có quyền tương ứng; "Vai trò & quyền" chỉ ADMIN thấy (backend
  // cũng gate bằng hasRole('ADMIN') — xem RolePermissionController).
  const can = useAuthStore((s) => s.can);
  const visible = (item: { id: SectionId; requires?: string }) =>
    item.id === 'roles' ? isAdmin : !item.requires || can(item.requires);
  const navGroups = NAV.map((g) => ({ ...g, items: g.items.filter(visible) }))
    .filter((g) => g.items.length > 0);

  // Một hash trỏ tới mục đã bị ẩn thì rơi về màn mặc định thay vì hiện một trang trắng.
  const initialRaw = (window.location.hash.slice(1) || 'thresholds') as SectionId;
  const allowed = navGroups.flatMap((g) => g.items.map((i) => i.id));
  const initial: SectionId = allowed.includes(initialRaw) ? initialRaw : 'thresholds';
  const [active, setActive] = useState<SectionId>(initial);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const show = (id: SectionId) => {
    setActive(id);
    window.history.replaceState(null, '', '#' + id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const doLogout = async () => {
    try {
      await logoutMut.mutateAsync();
    } catch {
      /* even if the call fails, drop the local session below */
    }
    clear();
    navigate('/login', { replace: true });
  };

  return (
    <div className="settings-screen min-h-screen">
      <header className="settings-topnav px-8 py-4">
        <div className="max-w-[1400px] mx-auto flex items-center gap-4">
          <Link to="/" className="btn btn-ghost" title={t('settings.back_dashboard')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            {t('settings.back_dashboard')}
          </Link>
          <div className="breadcrumb">
            <Link to="/">Sinfonia QC</Link>
            <span className="sep">/</span>
            <span style={{ color: 'var(--text)' }}>{t('settings.breadcrumb')}</span>
          </div>
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto px-8 py-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold" style={{ color: 'var(--accent-2)', textShadow: '0 0 14px rgba(125,211,252,0.3)' }}>
            {t('settings.title')}
          </h1>
          <div className="text-sm mt-1" style={{ color: 'var(--muted)' }}>{t('settings.subtitle')}</div>
        </div>

        <div className="grid grid-cols-[240px_1fr] gap-6">
          {/* Sidebar */}
          <aside className="panel p-3 side-nav h-fit sticky" style={{ top: 88 }}>
            {navGroups.map((g) => (
              <div key={g.group}>
                <div className="group-label">{t(g.group)}</div>
                {g.items.map((item) => (
                  <a
                    key={item.id}
                    href={'#' + item.id}
                    className={active === item.id ? 'active' : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      show(item.id);
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      {item.icon}
                    </svg>
                    {t(item.labelKey)}
                  </a>
                ))}
              </div>
            ))}
          </aside>

          {/* Content — one section at a time, matching the mockup's tab-switch behavior */}
          <div className="flex flex-col gap-6">
            {active === 'thresholds' && <ThresholdsSection />}
            {active === 'dkmt-thresholds' && <DkmtThresholdsSection />}
            {active === 'ph-thresholds' && <PhThresholdsSection />}
            {active === 'mold-display' && <MoldDisplaySection />}
            {active === 'ipqc-display' && <IpqcDisplaySection />}
            {active === 'alerts' && <AlertsSection />}
            {active === 'roles' && isAdmin && <RolesSection />}
            {active === 'accounts' && can('settings.account.manage') && <AccountsSection />}
            {active === 'suppliers' && can('settings.master.edit') && <SuppliersSection />}
            {active === 'customers' && can('settings.master.edit') && <CustomersSection />}
            {active === 'oqc-products' && can('settings.master.edit') && <OqcProductsSection />}
            {active === 'iqc-components' && can('settings.master.edit') && <IqcComponentsSection />}
            {active === 'ipqc-codes' && can('settings.master.edit') && <IpqcCodesSection />}
            {active === 'password' && <PasswordSection />}
            {active === 'logout' && (
              <section id="logout" className="panel p-6">
                <div className="section-title">{t('settings.logout.section')}</div>
                <div className="row">
                  <div>
                    <div className="label">{t('settings.logout.currentLabel')}</div>
                    <div className="help">{t('settings.logout.help')}</div>
                  </div>
                  <div className="numeric font-semibold">{email}</div>
                </div>
                <div className="mt-5 flex justify-end">
                  <button
                    className="btn btn-ghost"
                    style={{ color: 'var(--danger)', borderColor: 'rgba(239,68,68,0.3)' }}
                    id="logout-btn"
                    onClick={() => setLogoutOpen(true)}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                    </svg>
                    {t('settings.logout.button')}
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      </main>

      {/* Logout confirm modal */}
      {logoutOpen && (
        <ConfirmDialog
          idPrefix="logout"
          icon={<LogoutIcon />}
          title={t('settings.logout.modal.title')}
          body={t('settings.logout.modal.body')}
          cancelLabel={t('settings.logout.modal.cancel')}
          confirmLabel={t('settings.logout.modal.confirm')}
          loading={logoutMut.isPending}
          onCancel={() => setLogoutOpen(false)}
          onConfirm={doLogout}
        />
      )}
    </div>
  );
}
