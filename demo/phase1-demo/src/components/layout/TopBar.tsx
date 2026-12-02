import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/auth';
import { useLogoutMutation } from '@/api/auth';
import { useNavigate } from 'react-router-dom';

export default function TopBar() {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);
  const logoutMut = useLogoutMutation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logoutMut.mutateAsync();
    clear();
    navigate('/login');
  };

  return (
    <header className="flex items-center justify-between bg-slate-800 text-white px-6 h-14">
      <h1 className="text-lg font-semibold">SMTV QC Dashboard</h1>
      <div className="flex items-center gap-4">
        <select
          value={i18n.language}
          onChange={(e) => i18n.changeLanguage(e.target.value)}
          className="bg-slate-700 px-2 py-1 rounded"
        >
          <option value="vi">VI</option>
          <option value="ja">JA</option>
        </select>
        <span>{user?.fullName} ({user?.role})</span>
        <button onClick={handleLogout} className="bg-red-600 px-3 py-1 rounded">
          {t('auth.logout')}
        </button>
      </div>
    </header>
  );
}
