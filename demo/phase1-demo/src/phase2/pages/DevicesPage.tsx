// Thiết bị đo (mục 1) — theo DeviceListPage của c-QMS:
//   tab Thiết bị / Loại thiết bị · 4 ô thống kê (tổng, sắp hạn, quá hạn hiệu chuẩn, theo phương thức kết nối)
//   · bộ lọc (tìm, Loại, Kết nối, Trạng thái, Nơi sử dụng) · bảng 12 cột, sắp xếp, 20 dòng / trang
//   · thao tác dòng: Kiểm tra kết nối, Sửa, Xoá. Thêm / sửa / xoá: Manager · Admin.

import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import ModalShell from '@/components/common/ModalShell';
import { useAuthStore } from '@/store/auth';
import P2Shell from '../components/P2Shell';
import { fmtDate, toast } from '../components/bits';
import {
  CONNECTIONS, CONNECTION_COLOR, CONNECTION_LABEL, CONNECTION_SHORT, DEVICE_STATUS_LABEL, calibrationState, chipStyle, connectionSummary, cycleLabel,
  nextCalibration, useDevices, type Connection, type Device, type DeviceStatus,
} from '../devices';
import { isLinked, useDeviceLink } from '../deviceLink';
import DeviceTypePanel from './devices/DeviceTypePanel';
import ConnectionTestPanel from './devices/ConnectionTestPanel';
import { Icon, Kpi, SortTh, useSortedPage } from './devices/listKit';
import { roleOf } from '../store';
import { useTr } from '../i18n';
import DeviceFormModal from './devices/DeviceFormModal';

/** Thiết bị thật: trạng thái kết nối sống ngay cạnh tên. */
function RealDeviceInfo({ device }: { device: Device }) {
  const tr = useTr();
  const linked = useDeviceLink((s) => isLinked(s, device.id));
  return (
    <>
      <span className="chip chip-cyan" style={{ marginLeft: 6 }}>{tr('thiết bị thật', '実機')}</span>
      <span className={`chip ${linked ? 'chip-green' : 'chip-gray'}`} style={{ marginLeft: 6, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <span className={`dev-link-dot ${linked ? 'connected' : 'idle'}`} style={{ width: 7, height: 7 }} />
        {linked ? tr('Đã kết nối', '接続済み') : tr('Chưa kết nối', '未接続')}
      </span>
    </>
  );
}

type Filters = { type: string; connection: string; status: string; location: string };
const FILTER_INIT: Filters = { type: '', connection: '', status: '', location: '' };
type Key = 'code' | 'name' | 'type' | 'maker' | 'resolution' | 'months' | 'next' | 'connection' | 'location' | 'department' | 'status' | 'updatedAt';

export default function DevicesPage() {
  const tr = useTr();
  const role = roleOf(useAuthStore((s) => s.user));
  const canManage = role === 'admin' || role === 'manager';
  const devices = useDevices((s) => s.devices);
  const types = useDevices((s) => s.types);
  const remove = useDevices((s) => s.remove);
  const [tab, setTab] = useState<'devices' | 'types'>('devices');
  const [filters, setFilters] = useState<Filters>(FILTER_INIT);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Device | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Device | null>(null);
  const [testing, setTesting] = useState<Device | null>(null);

  const typeName = (id: string) => {
    const t = types.find((x) => x.id === id);
    return t ? tr(t.vi, t.ja) : id;
  };
  const locations = useMemo(() => Array.from(new Set(devices.map((d) => d.location).filter(Boolean))).sort((a, b) => a.localeCompare(b)), [devices]);

  const kpi = useMemo(() => {
    const byConn = Object.fromEntries(CONNECTIONS.map((c) => [c, 0])) as Record<Connection, number>;
    let dueSoon = 0;
    let overdue = 0;
    for (const d of devices) {
      byConn[d.connection] += 1;
      const st = calibrationState(d);
      if (st === 'dueSoon') dueSoon += 1;
      if (st === 'overdue') overdue += 1;
    }
    return { byConn, dueSoon, overdue };
  }, [devices]);

  const rows = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return devices.filter((d) => {
      if (kw && ![d.code, d.name, d.model, d.maker].some((s) => s.toLowerCase().includes(kw))) return false;
      if (filters.type && d.typeId !== filters.type) return false;
      if (filters.connection && d.connection !== filters.connection) return false;
      if (filters.status && d.status !== filters.status) return false;
      if (filters.location && d.location !== filters.location) return false;
      return true;
    });
  }, [devices, q, filters]);

  const { slice, sort, toggle, pager, resetPage } = useSortedPage<Device, Key>(rows, (d, k) =>
    k === 'type' ? typeName(d.typeId)
      : k === 'resolution' ? Number(d.resolution) || 0
      : k === 'months' ? d.calibrationMonths
      : k === 'next' ? nextCalibration(d) ?? ''
      : k === 'connection' ? d.connection
      : (d[k] as string),
  );

  const setFilter = (k: keyof Filters, v: string) => {
    setFilters((f) => ({ ...f, [k]: v }));
    resetPage();
  };
  const reset = () => {
    setFilters(FILTER_INIT);
    setQ('');
    resetPage();
  };
  const all = tr('Tất cả', 'すべて');

  return (
    <P2Shell current={tr('Thiết bị đo', '測定機器')}>
      <div className="flex gap-2 mb-4">
        <button type="button" className={`tab ${tab === 'devices' ? 'active' : ''}`} onClick={() => setTab('devices')}>{tr('Thiết bị', '測定器')}</button>
        <button type="button" className={`tab ${tab === 'types' ? 'active' : ''}`} onClick={() => setTab('types')}>{tr('Loại thiết bị', '測定器種別')}</button>
      </div>

      {tab === 'types' ? (
        <DeviceTypePanel
          canManage={canManage}
          onShowDevices={(typeId) => {
            setFilters({ ...FILTER_INIT, type: typeId });
            setQ('');
            resetPage();
            setTab('devices');
          }}
        />
      ) : (
        <>
          <div className="grid gap-3 mb-3 grid-cols-1 sm:grid-cols-2 xl:[grid-template-columns:repeat(3,minmax(0,1fr))_minmax(0,1.6fr)]">
            <Kpi icon={Icon.ruler} color="#38bdf8" label={tr('Tổng thiết bị', '測定器総数')} value={devices.length} />
            <Kpi icon={Icon.calendar} color="#fb923c" label={tr('Sắp đến hạn hiệu chuẩn', '校正期限間近')} value={kpi.dueSoon} />
            <Kpi icon={Icon.calendarX} color="#f87171" label={tr('Đã qua hạn hiệu chuẩn', '校正期限切れ')} value={kpi.overdue} />
            <Kpi icon={Icon.hub} color="#94a3b8" label={tr('Theo phương thức kết nối', '接続方式別')}>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {CONNECTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="chip"
                    style={{ ...chipStyle(CONNECTION_COLOR[c]), cursor: 'pointer', outline: filters.connection === c ? `1px solid ${CONNECTION_COLOR[c]}` : 'none', outlineOffset: 1 }}
                    onClick={() => setFilter('connection', filters.connection === c ? '' : c)}
                  >
                    {tr(...CONNECTION_SHORT[c])} · {kpi.byConn[c]}
                  </button>
                ))}
              </div>
            </Kpi>
          </div>

          <div className="panel p-3 mb-3 flex items-center gap-2 flex-wrap">
            <input className="input" style={{ width: 230 }} placeholder={tr('Tìm mã, tên, model thiết bị', '測定器コード・名称・型式で検索')} value={q} onChange={(e) => { setQ(e.target.value); resetPage(); }} />
            <select className="select" style={{ width: 190 }} value={filters.type} onChange={(e) => setFilter('type', e.target.value)}>
              <option value="">{tr('Loại', '種類')}: {all}</option>
              {types.map((t) => <option key={t.id} value={t.id}>{tr(t.vi, t.ja)}</option>)}
            </select>
            <select className="select" style={{ width: 170 }} value={filters.connection} onChange={(e) => setFilter('connection', e.target.value)}>
              <option value="">{tr('Kết nối', '接続方式')}: {all}</option>
              {CONNECTIONS.map((c) => <option key={c} value={c}>{tr(...CONNECTION_LABEL[c])}</option>)}
            </select>
            <select className="select" style={{ width: 165 }} value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
              <option value="">{tr('Trạng thái', '状態')}: {all}</option>
              {(Object.keys(DEVICE_STATUS_LABEL) as DeviceStatus[]).map((s) => <option key={s} value={s}>{tr(DEVICE_STATUS_LABEL[s][0], DEVICE_STATUS_LABEL[s][1])}</option>)}
            </select>
            <select className="select" style={{ width: 180 }} value={filters.location} onChange={(e) => setFilter('location', e.target.value)}>
              <option value="">{tr('Nơi sử dụng', '使用場所')}: {all}</option>
              {locations.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <button type="button" className="btn btn-ghost" onClick={reset}>{tr('Đặt lại', 'リセット')}</button>
            {canManage && (
              <button type="button" className="btn btn-primary ml-auto" style={{ whiteSpace: 'nowrap' }} onClick={() => setEditing('new')}>+ {tr('Thêm thiết bị', '測定器を追加')}</button>
            )}
          </div>

          <div className="panel overflow-hidden">
            <div style={{ overflowX: 'auto' }}>
              <table className="detail">
                <thead>
                  <tr>
                    <SortTh k="code" sort={sort} toggle={toggle}>{tr('Mã thiết bị', '測定器コード')}</SortTh>
                    <SortTh k="name" sort={sort} toggle={toggle}>{tr('Tên thiết bị', '測定器名')}</SortTh>
                    <SortTh k="type" sort={sort} toggle={toggle}>{tr('Loại', '種類')}</SortTh>
                    <SortTh k="maker" sort={sort} toggle={toggle}>{tr('Hãng / Model', 'メーカー / 型式')}</SortTh>
                    <SortTh k="resolution" sort={sort} toggle={toggle} num>{tr('Độ chia nhỏ nhất', '分解能')}</SortTh>
                    <SortTh k="months" sort={sort} toggle={toggle}>{tr('Chu kỳ hiệu chuẩn', '校正周期')}</SortTh>
                    <SortTh k="next" sort={sort} toggle={toggle}>{tr('Hạn hiệu chuẩn', '校正期限')}</SortTh>
                    <SortTh k="connection" sort={sort} toggle={toggle}>{tr('Phương thức kết nối', '接続方式')}</SortTh>
                    <SortTh k="location" sort={sort} toggle={toggle}>{tr('Nơi đang sử dụng', '使用場所')}</SortTh>
                    <SortTh k="department" sort={sort} toggle={toggle}>{tr('Bộ phận', '管理部署')}</SortTh>
                    <SortTh k="status" sort={sort} toggle={toggle}>{tr('Trạng thái', '状態')}</SortTh>
                    <SortTh k="updatedAt" sort={sort} toggle={toggle}>{tr('Cập nhật', '更新日時')}</SortTh>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {slice.length === 0 && <tr><td colSpan={13} className="empty-state">{tr('Không có dữ liệu', 'データなし')}</td></tr>}
                  {slice.map((d) => {
                    const next = nextCalibration(d);
                    const overdue = calibrationState(d) === 'overdue';
                    const summary = connectionSummary(d);
                    return (
                      <tr key={d.id}>
                        <td className="numeric" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{d.code}</td>
                        <td>
                          {canManage ? <button type="button" className="link" style={{ textAlign: 'left' }} onClick={() => setEditing(d)}>{d.name}</button> : d.name}
                          {d.real && <RealDeviceInfo device={d} />}
                        </td>
                        <td>{typeName(d.typeId)}</td>
                        <td>{d.maker}<div className="hint numeric">{d.model}</div></td>
                        <td className="num numeric" style={{ whiteSpace: 'nowrap' }}>{d.resolution ? `${d.resolution} ${d.unit}` : '—'}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{tr(...cycleLabel(d.calibrationMonths))}</td>
                        <td className={`numeric ${overdue ? 'val-out' : ''}`} style={{ whiteSpace: 'nowrap', fontWeight: overdue ? 600 : undefined }}>{next ? fmtDate(next) : '—'}</td>
                        <td style={{ maxWidth: 250 }}>
                          <span className="chip" style={chipStyle(CONNECTION_COLOR[d.connection])}>{tr(...CONNECTION_LABEL[d.connection])}</span>
                          {d.connection !== 'manual' && <div className="hint numeric" title={summary} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{summary}</div>}
                        </td>
                        <td>{d.location}</td>
                        <td>{d.department}</td>
                        <td><span className={`chip ${DEVICE_STATUS_LABEL[d.status][2]}`}>{tr(DEVICE_STATUS_LABEL[d.status][0], DEVICE_STATUS_LABEL[d.status][1])}</span></td>
                        <td className="numeric" style={{ whiteSpace: 'nowrap' }}>{dayjs(d.updatedAt).format('DD/MM/YYYY HH:mm')}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <button type="button" className="act-btn" title={tr('Kiểm tra kết nối', '接続テスト')} disabled={d.connection === 'manual'} style={{ opacity: d.connection === 'manual' ? 0.35 : 1 }} onClick={() => setTesting(d)}>{Icon.plug}</button>
                          {canManage && (
                            <>
                              {' '}<button type="button" className="act-btn" title={tr('Sửa', '編集')} onClick={() => setEditing(d)}>{Icon.edit}</button>
                              {' '}<button type="button" className="act-btn" title={tr('Xoá', '削除')} style={{ color: 'var(--danger)' }} onClick={() => setDeleting(d)}>{Icon.trash}</button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {pager}
          </div>
        </>
      )}

      {editing && <DeviceFormModal device={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {testing && (
        <ModalShell onClose={() => setTesting(null)} labelledBy="p2-devtest-title" maxWidth={600}>
          <h2 id="p2-devtest-title" className="text-lg font-bold mb-3" style={{ color: 'var(--accent-2)' }}>{tr('Kiểm tra kết nối', '接続テスト')} · {testing.code}</h2>
          <div className="flex items-center gap-3 mb-3" style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>{testing.name}</div>
              <div className="hint numeric">{tr(...CONNECTION_LABEL[testing.connection])} · {connectionSummary(testing)}</div>
            </div>
            <span className={`chip ${DEVICE_STATUS_LABEL[testing.status][2]}`}>{tr(DEVICE_STATUS_LABEL[testing.status][0], DEVICE_STATUS_LABEL[testing.status][1])}</span>
          </div>
          <ConnectionTestPanel target={testing} />
          <div className="flex justify-end mt-4">
            <button type="button" className="btn btn-ghost" onClick={() => setTesting(null)}>{tr('Đóng', '閉じる')}</button>
          </div>
        </ModalShell>
      )}
      {deleting && (
        <ConfirmDialog
          idPrefix="p2-device-delete"
          title={tr('Xoá thiết bị đo?', '測定器を削除しますか？')}
          body={tr(`Thiết bị ${deleting.code} — ${deleting.name} sẽ bị xoá khỏi danh sách. Thao tác này không thể hoàn tác.`, `測定器 ${deleting.code} — ${deleting.name} を一覧から削除します。この操作は元に戻せません。`)}
          confirmLabel={tr('Xoá', '削除')}
          cancelLabel={tr('Huỷ', 'キャンセル')}
          onConfirm={() => {
            remove(deleting.id);
            toast(tr(`Đã xoá thiết bị ${deleting.code}`, `測定器 ${deleting.code} を削除しました`));
            setDeleting(null);
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </P2Shell>
  );
}
