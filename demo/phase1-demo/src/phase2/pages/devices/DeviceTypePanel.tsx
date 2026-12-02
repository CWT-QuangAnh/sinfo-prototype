// Tab Loại thiết bị — theo DeviceTypePanel của c-QMS: tìm + lọc "Thiết bị" (đã có / chưa có), bảng
// Mã loại · Tên loại · Đơn vị mặc định · Chu kỳ hiệu chuẩn · Số thiết bị (bấm → tab Thiết bị lọc theo loại)
// · Ghi chú · Cập nhật. Loại còn thiết bị thì không xoá được.

import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import ModalShell from '@/components/common/ModalShell';
import { cycleLabel, useDevices, type DeviceType } from '../../devices';
import { Req, toast } from '../../components/bits';
import { useTr } from '../../i18n';
import { Icon, SortTh, useSortedPage } from './listKit';

type Row = DeviceType & { count: number };
type Key = 'code' | 'name' | 'months' | 'count' | 'updatedAt';
const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]*$/;
const MONTH_PRESETS = [1, 3, 6, 12];

export default function DeviceTypePanel({ canManage, onShowDevices }: { canManage: boolean; onShowDevices: (typeId: string) => void }) {
  const tr = useTr();
  const types = useDevices((s) => s.types);
  const devices = useDevices((s) => s.devices);
  const saveType = useDevices((s) => s.saveType);
  const removeType = useDevices((s) => s.removeType);
  const [q, setQ] = useState('');
  const [usage, setUsage] = useState<'' | 'used' | 'unused'>('');
  const [editing, setEditing] = useState<{ t: DeviceType; isNew: boolean } | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [tried, setTried] = useState(false);

  const rows = useMemo<Row[]>(() => {
    const kw = q.trim().toLowerCase();
    return types
      .map((t) => ({ ...t, count: devices.filter((d) => d.typeId === t.id).length }))
      .filter((r) => {
        if (kw && ![r.code, r.vi, r.ja].some((s) => s.toLowerCase().includes(kw))) return false;
        if (usage === 'used' && r.count === 0) return false;
        if (usage === 'unused' && r.count > 0) return false;
        return true;
      });
  }, [types, devices, q, usage]);
  const { slice, sort, toggle, pager, resetPage } = useSortedPage<Row, Key>(rows, (r, k) => (k === 'name' ? tr(r.vi, r.ja) : r[k]));

  const errors: Record<string, string> = {};
  if (editing) {
    const t = editing.t;
    const req = tr('Bắt buộc nhập', '必須項目です');
    if (editing.isNew) {
      if (!t.code.trim()) errors.code = req;
      else if (!CODE_PATTERN.test(t.code.trim().toUpperCase())) errors.code = tr('Chỉ dùng chữ in hoa, số, dấu - và _', '大文字英字・数字・- と _ のみ使用できます');
      else if (types.some((x) => x.code === t.code.trim().toUpperCase())) errors.code = tr('Mã loại đã tồn tại', '種別コードが既に存在します');
    }
    if (!t.vi.trim()) errors.vi = req;
    if (!t.unit.trim()) errors.unit = req;
    if (!(Number.isInteger(t.months) && t.months >= 1 && t.months <= 120)) errors.months = tr('Nhập số tháng nguyên từ 1 đến 120', '1〜120 の整数（月）を入力してください');
  }
  const err = (k: string) => (tried && errors[k] ? <span style={{ color: 'var(--danger)', fontSize: 12 }}>{errors[k]}</span> : null);
  const edit = (patch: Partial<DeviceType>) => editing && setEditing({ ...editing, t: { ...editing.t, ...patch } });

  const submit = () => {
    if (!editing) return;
    setTried(true);
    if (Object.keys(errors).length) return;
    const t = editing.t;
    const code = editing.isNew ? t.code.trim().toUpperCase() : t.code;
    saveType({ ...t, id: editing.isNew ? code.toLowerCase() : t.id, code, vi: t.vi.trim(), ja: t.ja.trim() || t.vi.trim(), unit: t.unit.trim(), note: t.note.trim() }, editing.isNew);
    toast(editing.isNew ? tr(`Đã thêm loại thiết bị ${code}`, `種別 ${code} を追加しました`) : tr(`Đã cập nhật loại thiết bị ${code}`, `種別 ${code} を更新しました`));
    setEditing(null);
    setTried(false);
  };

  const askDelete = (r: Row) => {
    if (r.count > 0) {
      toast(tr(`Không xoá được ${r.code}: vẫn còn thiết bị thuộc loại này. Hãy đổi loại hoặc xoá các thiết bị đó trước.`, `${r.code} は削除できません: この種別の測定器がまだあります。`));
      return;
    }
    setDeleting(r);
  };

  const open = (t: DeviceType | null) => {
    setTried(false);
    setEditing(t ? { t: { ...t }, isNew: false } : { t: { id: '', code: '', vi: '', ja: '', unit: 'mm', months: 12, note: '', updatedAt: '' }, isNew: true });
  };

  return (
    <>
      <div className="panel p-3 mb-3 flex items-center gap-2 flex-wrap">
        <input className="input" style={{ width: 260 }} placeholder={tr('Tìm mã, tên, từ khoá', 'コード・名称・キーワードで検索')} value={q} onChange={(e) => { setQ(e.target.value); resetPage(); }} />
        <select className="select" style={{ width: 200 }} value={usage} onChange={(e) => { setUsage(e.target.value as typeof usage); resetPage(); }}>
          <option value="">{tr('Thiết bị', '測定器')}: {tr('Tất cả', 'すべて')}</option>
          <option value="used">{tr('Đã có thiết bị', '測定器あり')}</option>
          <option value="unused">{tr('Chưa có thiết bị', '測定器なし')}</option>
        </select>
        <button type="button" className="btn btn-ghost" onClick={() => { setQ(''); setUsage(''); resetPage(); }}>{tr('Đặt lại', 'リセット')}</button>
        {canManage && (
          <button type="button" className="btn btn-primary ml-auto" style={{ whiteSpace: 'nowrap' }} onClick={() => open(null)}>+ {tr('Thêm loại thiết bị', '種別を追加')}</button>
        )}
      </div>

      <div className="panel overflow-hidden">
        <div style={{ overflowX: 'auto' }}>
          <table className="detail">
            <thead>
              <tr>
                <SortTh k="code" sort={sort} toggle={toggle}>{tr('Mã loại', '種別コード')}</SortTh>
                <SortTh k="name" sort={sort} toggle={toggle}>{tr('Tên loại', '種別名')}</SortTh>
                <th>{tr('Đơn vị mặc định', '既定の単位')}</th>
                <SortTh k="months" sort={sort} toggle={toggle}>{tr('Chu kỳ hiệu chuẩn', '校正周期')}</SortTh>
                <SortTh k="count" sort={sort} toggle={toggle} num>{tr('Số thiết bị', '測定器数')}</SortTh>
                <th>{tr('Ghi chú', '備考')}</th>
                <SortTh k="updatedAt" sort={sort} toggle={toggle}>{tr('Cập nhật', '更新日時')}</SortTh>
                {canManage && <th />}
              </tr>
            </thead>
            <tbody>
              {slice.length === 0 && <tr><td colSpan={8} className="empty-state">{tr('Không có dữ liệu', 'データなし')}</td></tr>}
              {slice.map((r) => (
                <tr key={r.id}>
                  <td className="numeric" style={{ fontWeight: 600 }}>{r.code}</td>
                  <td>{canManage ? <button type="button" className="link" style={{ textAlign: 'left' }} onClick={() => open(r)}>{tr(r.vi, r.ja)}</button> : tr(r.vi, r.ja)}</td>
                  <td className="numeric">{r.unit}</td>
                  <td>{tr(...cycleLabel(r.months))}</td>
                  <td className="num">
                    {r.count > 0 ? <button type="button" className="link" onClick={() => onShowDevices(r.id)}>{tr(`${r.count} thiết bị`, `${r.count} 台`)}</button> : <span className="muted">—</span>}
                  </td>
                  <td>{r.note}</td>
                  <td className="numeric" style={{ whiteSpace: 'nowrap' }}>{dayjs(r.updatedAt).format('DD/MM/YYYY HH:mm')}</td>
                  {canManage && (
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button type="button" className="act-btn" title={tr('Sửa', '編集')} onClick={() => open(r)}>{Icon.edit}</button>{' '}
                      <button type="button" className="act-btn" title={tr('Xoá', '削除')} style={{ color: 'var(--danger)' }} onClick={() => askDelete(r)}>{Icon.trash}</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pager}
      </div>

      {editing && (
        <ModalShell onClose={() => setEditing(null)} labelledBy="p2-devtype-title" maxWidth={560}>
          <h2 id="p2-devtype-title" className="text-lg font-bold mb-3" style={{ color: 'var(--accent-2)' }}>
            {editing.isNew ? tr('Thêm loại thiết bị đo', '測定器種別を追加') : tr(`Chỉnh sửa loại thiết bị ${editing.t.code}`, `測定器種別 ${editing.t.code} を編集`)}
          </h2>
          <div className="section-label">{tr('Tên hiển thị', '表示名')}</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
            <label className="field">
              <span>{tr('Mã loại', '種別コード')}<Req /></span>
              <input className="input numeric" value={editing.t.code} disabled={!editing.isNew} placeholder="CALIPER" onChange={(e) => edit({ code: e.target.value.toUpperCase() })} />
              {err('code')}
            </label>
            <label className="field">
              <span>{tr('Tên loại thiết bị (VI)', '測定器種別名 (VI)')}<Req /></span>
              <input className="input" value={editing.t.vi} placeholder="Thước cặp" onChange={(e) => edit({ vi: e.target.value })} />
              {err('vi')}
            </label>
            <label className="field">
              <span>{tr('Tên loại thiết bị (JA)', '測定器種別名 (JA)')}</span>
              <input className="input" value={editing.t.ja} placeholder="ノギス" onChange={(e) => edit({ ja: e.target.value })} />
            </label>
          </div>
          <div className="section-label">{tr('Giá trị mặc định', '初期値')}</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
            <label className="field">
              <span>{tr('Đơn vị', '単位')}<Req /></span>
              <input className="input numeric" value={editing.t.unit} placeholder="mm" onChange={(e) => edit({ unit: e.target.value })} />
              {err('unit')}
            </label>
            <label className="field">
              <span>{tr('Chu kỳ hiệu chuẩn', '校正周期')}<Req /></span>
              <select className="select" value={MONTH_PRESETS.includes(editing.t.months) ? String(editing.t.months) : 'custom'} onChange={(e) => edit({ months: e.target.value === 'custom' ? 24 : Number(e.target.value) })}>
                {MONTH_PRESETS.map((m) => <option key={m} value={m}>{tr(...cycleLabel(m))}</option>)}
                <option value="custom">{tr('Tuỳ chỉnh số tháng', '月数を指定')}</option>
              </select>
              {err('months')}
            </label>
            {!MONTH_PRESETS.includes(editing.t.months) && (
              <label className="field">
                <span>{tr('Số tháng', '月数')}</span>
                <input className="input numeric" type="number" min={1} max={120} value={editing.t.months} onChange={(e) => edit({ months: Number(e.target.value) })} />
              </label>
            )}
          </div>
          <label className="field">
            <span>{tr('Ghi chú', '備考')}</span>
            <textarea className="input" rows={2} value={editing.t.note} onChange={(e) => edit({ note: e.target.value })} />
          </label>
          <div className="flex justify-end gap-2 mt-4">
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>{tr('Huỷ', 'キャンセル')}</button>
            <button type="button" className="btn btn-primary" onClick={submit}>{editing.isNew ? tr('Lưu', '保存') : tr('Cập nhật', '更新')}</button>
          </div>
        </ModalShell>
      )}
      {deleting && (
        <ConfirmDialog
          idPrefix="p2-devtype-delete"
          title={tr('Xoá loại thiết bị đo?', '測定器種別を削除しますか？')}
          body={tr(`Loại ${deleting.code} — ${deleting.vi} sẽ bị xoá khỏi danh sách. Thao tác này không thể hoàn tác.`, `種別 ${deleting.code} — ${deleting.ja} を一覧から削除します。この操作は元に戻せません。`)}
          confirmLabel={tr('Xoá', '削除')}
          cancelLabel={tr('Huỷ', 'キャンセル')}
          onConfirm={() => {
            removeType(deleting.id);
            toast(tr(`Đã xoá loại thiết bị ${deleting.code}`, `種別 ${deleting.code} を削除しました`));
            setDeleting(null);
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  );
}
