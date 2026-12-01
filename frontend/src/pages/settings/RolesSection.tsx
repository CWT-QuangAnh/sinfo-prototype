import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRoleMatrix, useUpdateRolePermissions } from '@/api/settings/roles';
import type { PermissionDef, RoleWithPermissions } from '@/api/settings/roles';
import SectionSave from './SectionSave';

/** Nhóm quyền theo group_code, giữ nguyên thứ tự sortOrder do backend trả về. */
const groupsOf = (perms: PermissionDef[]): { group: string; items: PermissionDef[] }[] => {
  const out: { group: string; items: PermissionDef[] }[] = [];
  perms.forEach((p) => {
    const last = out[out.length - 1];
    if (last && last.group === p.group) last.items.push(p);
    else out.push({ group: p.group, items: [p] });
  });
  return out;
};

export default function RolesSection() {
  const { t, i18n } = useTranslation();
  const ja = i18n.language.startsWith('ja');
  const { data } = useRoleMatrix();
  const update = useUpdateRolePermissions();

  /** roleCode -> tập mã quyền đang chỉnh. Chỉ chứa các vai trò sửa được (ADMIN bị loại). */
  const [draft, setDraft] = useState<Record<string, string[]> | null>(null);

  useEffect(() => {
    if (!data) return;
    const next: Record<string, string[]> = {};
    data.roles.filter((r) => !r.locked).forEach((r) => { next[r.code] = r.permissions; });
    setDraft(next);
  }, [data]);

  const checked = (role: RoleWithPermissions, code: string) =>
    role.locked ? true : !!draft?.[role.code]?.includes(code);

  const toggle = (roleCode: string, code: string) =>
    setDraft((prev) => {
      if (!prev) return prev;
      const cur = prev[roleCode] ?? [];
      return {
        ...prev,
        [roleCode]: cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code],
      };
    });

  const onSave = async () => {
    if (!data || !draft) throw new Error('not-loaded');
    // Chỉ gửi vai trò thực sự đổi — mỗi PUT ghi một dòng audit, đừng ghi 3 dòng cho 1 thao tác.
    const changed = data.roles.filter(
      (r) => !r.locked && [...(draft[r.code] ?? [])].sort().join() !== [...r.permissions].sort().join(),
    );
    for (const r of changed) {
      await update.mutateAsync({ roleCode: r.code, codes: draft[r.code] ?? [] });
    }
  };

  const roles = data?.roles ?? [];

  return (
    <section id="roles" className="panel p-6">
      <div className="section-title">{t('settings.roles.section')}</div>
      <div className="help" style={{ marginBottom: 16 }}>{t('settings.roles.help')}</div>

      <table className="w-full text-sm" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ color: 'var(--muted)', borderBottom: '1px solid var(--border)', fontSize: 10.5, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            <th className="text-left py-2 font-semibold">{t('settings.roles.col.permission')}</th>
            {roles.map((r) => (
              <th key={r.code} className="py-2 font-semibold" style={{ width: 130, textAlign: 'center' }}>
                {ja ? r.nameJa : r.nameVi}
                {r.locked && (
                  <div style={{ color: 'var(--muted-2)', fontSize: 9, textTransform: 'none', letterSpacing: 0 }}>
                    {t('settings.roles.adminFull')}
                  </div>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groupsOf(data?.permissions ?? []).map((g) => (
            <Fragment key={g.group}>
              <tr>
                <td colSpan={roles.length + 1} className="pt-4 pb-1"
                    style={{ color: 'var(--accent-2)', fontSize: 10.5, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                  {t(`settings.roles.group.${g.group}`)}
                </td>
              </tr>
              {g.items.map((p) => (
                <tr key={p.code} style={{ borderBottom: '1px solid rgba(148,163,184,0.06)' }}>
                  <td className="py-2">
                    {ja ? p.nameJa : p.nameVi}
                    {p.code === 'settings.account.manage' && (
                      <div className="help" style={{ color: 'var(--warn)', fontSize: 11 }}>
                        {t('settings.roles.warnAccountManage')}
                      </div>
                    )}
                  </td>
                  {roles.map((r) => (
                    <td key={r.code} style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        data-testid={`perm-${r.code}-${p.code}`}
                        checked={checked(r, p.code)}
                        disabled={r.locked}
                        style={r.locked ? { opacity: 0.4 } : undefined}
                        onChange={() => toggle(r.code, p.code)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>

      <SectionSave testId="roles" label={t('settings.roles.save')} disabled={!draft} onSave={onSave} />
    </section>
  );
}
