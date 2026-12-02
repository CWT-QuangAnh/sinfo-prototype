// Thêm / sửa thiết bị đo — theo form Thiết bị đo của c-QMS (DeviceFormDialog):
//   Hồ sơ thiết bị: mã, tên, loại, hãng, model, độ chia nhỏ nhất, đơn vị, ngày mua, giá mua, nơi mua,
//                   bộ phận quản lý, nơi đang sử dụng, chu kỳ / ngày hiệu chuẩn (hạn tiếp theo tự tính)
//   Kết nối: RS232 · thư mục chia sẻ · U-Wave · Bluetooth · nhập tay — mỗi loại có trường riêng + "Kiểm tra kết nối".
// Bản demo: kiểm tra kết nối là giả lập (không mở cổng serial / thư mục thật).

import { useState } from 'react';
import dayjs from 'dayjs';
import ModalShell from '@/components/common/ModalShell';
import { CONNECTIONS, CONNECTION_FIELDS, CONNECTION_HINT, CONNECTION_LABEL, nextCalibration, useDevices, type Device } from '../../devices';
import { Req, fmtDate, toast } from '../../components/bits';
import { useTr } from '../../i18n';
import ConnectionTestPanel from './ConnectionTestPanel';

type Form = Omit<Device, 'id' | 'status' | 'fromFile' | 'updatedAt'>;

const EMPTY: Form = {
  code: '', name: '', typeId: '', maker: '', model: '', serial: '', spec: '', resolution: '', unit: '',
  purchaseDate: null, purchasePrice: '', vendor: '', department: 'IQC', location: '',
  calibrationMonths: 12, lastCalibratedAt: null, connection: 'rs232',
  config: { parity: 'none', valueFormat: 'text', readingMode: 'perLine', baudRate: '9600', dataBits: '8', stopBits: '1' }, note: '',
};

const DEPARTMENTS = ['IQC', 'IPQC', 'OQC', 'QA'];
const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export default function DeviceFormModal({ device, onClose }: { device: Device | null; onClose: () => void }) {
  const tr = useTr();
  const devices = useDevices((s) => s.devices);
  const types = useDevices((s) => s.types);
  const save = useDevices((s) => s.save);
  const [f, setF] = useState<Form>(device ? { ...device, config: { ...device.config } } : EMPTY);
  const [tried, setTried] = useState(false);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const setCfg = (k: string, v: string) => setF((x) => ({ ...x, config: { ...x.config, [k]: v } }));

  // ─── Kiểm tra dữ liệu (như createDeviceSchema của c-QMS) ───
  const req = tr('Bắt buộc nhập', '必須');
  const errors: Record<string, string> = {};
  if (!f.code.trim()) errors.code = req;
  else if (!CODE_PATTERN.test(f.code.trim())) errors.code = tr('Chỉ chữ, số, dấu . _ -', '英数字と . _ - のみ');
  else if (devices.some((d) => d.code.toLowerCase() === f.code.trim().toLowerCase() && d.id !== device?.id)) errors.code = tr('Mã thiết bị đã tồn tại', '機器コードが重複しています');
  for (const k of ['name', 'maker', 'model', 'unit', 'location'] as const) if (!String(f[k]).trim()) errors[k] = req;
  if (!f.typeId) errors.typeId = tr('Chọn loại thiết bị', '機器種別を選択');
  if (!(Number(f.resolution) > 0)) errors.resolution = tr('Nhập số lớn hơn 0', '0 より大きい数');
  if (f.purchasePrice && !/^\d+$/.test(f.purchasePrice)) errors.purchasePrice = tr('Nhập số lớn hơn 0', '0 より大きい数');
  if (f.purchaseDate && dayjs(f.purchaseDate).isAfter(dayjs(), 'day')) errors.purchaseDate = tr('Không được sau hôm nay', '未来日は不可');
  if (!(f.calibrationMonths > 0)) errors.calibrationMonths = tr('Nhập số lớn hơn 0', '0 より大きい数');
  if (f.lastCalibratedAt && dayjs(f.lastCalibratedAt).isAfter(dayjs(), 'day')) errors.lastCalibratedAt = tr('Ngày hiệu chuẩn không được sau hôm nay', '校正日は未来日不可');
  for (const c of CONNECTION_FIELDS[f.connection]) if (c.required && !(f.config[c.key] ?? '').trim()) errors[`cfg.${c.key}`] = req;
  if (f.connection === 'sharedFile' && f.config.folderPath && !/^(\\\\[^\\]+\\|[A-Za-z]:\\|\/[^/])/.test(f.config.folderPath)) errors['cfg.folderPath'] = tr('Đường dẫn dạng \\\\TÊN-MÁY\\thư-mục, C:\\… hoặc /mnt/…', '\\\\PC名\\フォルダ、C:\\…、/mnt/… 形式');
  if (f.connection === 'uWave' && f.config.receiverId && !/^[A-Za-z0-9_-]+$/.test(f.config.receiverId)) errors['cfg.receiverId'] = tr('Chỉ chữ, số, _ -', '英数字と _ - のみ');
  if (f.connection === 'bluetooth' && f.config.deviceAddress && !/^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/.test(f.config.deviceAddress)) errors['cfg.deviceAddress'] = tr('Dạng AA:BB:CC:DD:EE:FF', 'AA:BB:CC:DD:EE:FF 形式');
  if (f.connection === 'rs232' && f.config.valueFormat === 'text') {
    if (!(f.config.parseRule ?? '').trim()) errors['cfg.parseRule'] = req;
    else {
      try {
        new RegExp(f.config.parseRule);
      } catch {
        errors['cfg.parseRule'] = tr('Regex không hợp lệ', '正規表現が不正');
      }
    }
  }
  const err = (k: string) => (tried && errors[k] ? <span style={{ color: 'var(--danger)', fontSize: 12 }}>{errors[k]}</span> : null);

  // Kiểm tra kết nối: báo lỗi ở ô thông số còn thiếu / sai trước khi chạy.
  const checkConnection = () => {
    const ok = !CONNECTION_FIELDS[f.connection].some((c) => errors[`cfg.${c.key}`]);
    if (!ok) setTried(true);
    return ok;
  };

  const submit = () => {
    setTried(true);
    if (Object.keys(errors).length) return;
    const keep = Object.fromEntries(CONNECTION_FIELDS[f.connection].map((c) => [c.key, f.config[c.key] ?? '']));
    save({ ...f, code: f.code.trim(), name: f.name.trim(), config: keep, id: device?.id });
    toast(device ? tr(`Đã lưu thiết bị ${f.code.trim()}`, `機器 ${f.code.trim()} を保存しました`) : tr(`Đã thêm thiết bị ${f.code.trim()}`, `機器 ${f.code.trim()} を登録しました`));
    onClose();
  };

  const text = (k: keyof Form, label: string, props: Record<string, unknown> = {}) => (
    <label className="field">
      <span>{label.replace(/ \*$/, '')}{/ \*$/.test(label) && <Req />}</span>
      <input className="input" value={String(f[k] ?? '')} onChange={(e) => set(k, e.target.value as never)} {...props} />
      {err(k)}
    </label>
  );

  const next = nextCalibration(f);
  return (
    <ModalShell onClose={onClose} labelledBy="p2-dev-title" maxWidth={980}>
      <div className="flex items-center justify-between mb-3">
        <h2 id="p2-dev-title" className="text-lg font-bold" style={{ color: 'var(--accent-2)' }}>
          {device ? tr(`Chỉnh sửa thiết bị ${device.code}`, `機器 ${device.code} を編集`) : tr('Thêm thiết bị đo', '測定機器を追加')}
        </h2>
        <button type="button" className="btn btn-ghost" onClick={onClose}>{tr('Đóng', '閉じる')}</button>
      </div>

      <div className="card" style={{ padding: '14px 18px' }}>
        <div className="section-label">{tr('Hồ sơ thiết bị', '機器プロフィール')}</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {text('code', tr('Mã thiết bị *', '機器コード *'), { disabled: !!device, placeholder: 'SMTV-201' })}
          {text('name', tr('Tên thiết bị *', '機器名 *'), { placeholder: tr('Thước kẹp 10', 'ノギス 10') })}
          <label className="field">
            <span>{tr('Loại thiết bị', '機器種別')}<Req /></span>
            <select className="select" value={f.typeId} onChange={(e) => { const t = types.find((x) => x.id === e.target.value); setF((x) => ({ ...x, typeId: e.target.value, unit: x.unit || t?.unit || '', calibrationMonths: device ? x.calibrationMonths : t?.months ?? x.calibrationMonths })); }}>
              <option value="">{tr('Chọn loại thiết bị', '機器種別を選択')}</option>
              {types.map((t) => <option key={t.id} value={t.id}>{tr(t.vi, t.ja)}</option>)}
            </select>
            {err('typeId')}
          </label>
          {text('maker', tr('Hãng sản xuất *', 'メーカー *'), { placeholder: 'Mitutoyo' })}
          {text('model', tr('Model *', '型式 *'), { placeholder: '500-151-30 CD-15AX' })}
          <div className="grid grid-cols-2 gap-2">
            {text('resolution', tr('Độ chia nhỏ nhất *', '最小目盛 *'), { placeholder: '0.01' })}
            {text('unit', tr('Đơn vị *', '単位 *'), { placeholder: 'mm' })}
          </div>
          <label className="field">
            <span>{tr('Ngày mua', '購入日')}</span>
            <input className="input" type="date" value={f.purchaseDate ?? ''} onChange={(e) => set('purchaseDate', e.target.value || null)} />
            {err('purchaseDate')}
          </label>
          {text('purchasePrice', tr('Giá mua (₫)', '購入価格 (₫)'), { inputMode: 'numeric', placeholder: '3500000' })}
          {text('vendor', tr('Nơi mua', '購入先'))}
          <label className="field">
            <span>{tr('Bộ phận quản lý', '管理部門')}<Req /></span>
            <select className="select" value={f.department} onChange={(e) => set('department', e.target.value)}>
              {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          {text('location', tr('Nơi đang sử dụng *', '使用場所 *'), { placeholder: tr('Bàn đo, phòng đo, line…', '測定台・測定室・ライン…') })}
          {text('serial', tr('Số máy', '機体番号'))}
          <label className="field">
            <span>{tr('Chu kỳ hiệu chuẩn (tháng)', '校正周期 (月)')}<Req /></span>
            <input className="input numeric" type="number" min={1} value={f.calibrationMonths} onChange={(e) => set('calibrationMonths', Number(e.target.value))} />
            {err('calibrationMonths')}
          </label>
          <label className="field">
            <span>{tr('Ngày hiệu chuẩn gần nhất', '前回校正日')}</span>
            <input className="input" type="date" value={f.lastCalibratedAt ?? ''} onChange={(e) => set('lastCalibratedAt', e.target.value || null)} />
            {err('lastCalibratedAt')}
          </label>
          <div className="field">
            <span>{tr('Hạn hiệu chuẩn tiếp theo', '次回校正期限')}</span>
            <div className="input numeric" style={{ display: 'flex', alignItems: 'center', color: next && next < dayjs().format('YYYY-MM-DD') ? 'var(--danger)' : next ? 'var(--text)' : 'var(--muted)' }}>
              {next ? fmtDate(next) : tr('Tự tính khi lưu', '保存時に自動計算')}
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: '14px 18px' }}>
        <div className="section-label">{tr('Kết nối', '接続')}</div>
        <div className="field mb-3">
          <span>{tr('Phương thức kết nối', '接続方式')}<Req /></span>
          <div className="flex gap-2 flex-wrap">
            {CONNECTIONS.map((c) => (
              <button key={c} type="button" className={`tab ${f.connection === c ? 'active' : ''}`} style={{ padding: '6px 12px', fontSize: 13 }} onClick={() => set('connection', c)}>
                {tr(...CONNECTION_LABEL[c])}
              </button>
            ))}
          </div>
        </div>
        {CONNECTION_HINT[f.connection] && <p className="hint mb-3">{tr(...CONNECTION_HINT[f.connection]!)}</p>}
        {CONNECTION_FIELDS[f.connection].length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
            {CONNECTION_FIELDS[f.connection].map((c) => (
              <label key={c.key} className={c.key === 'folderPath' ? 'field md:col-span-2' : 'field'}>
                <span>{tr(c.vi, c.ja)}{c.required && <Req />}</span>
                {c.options ? (
                  <select className="select" value={f.config[c.key] ?? c.options[0].value} onChange={(e) => setCfg(c.key, e.target.value)}>
                    {c.options.map((o) => <option key={o.value} value={o.value}>{tr(o.vi, o.ja)}</option>)}
                  </select>
                ) : (
                  <input className="input numeric" type={c.secret ? 'password' : 'text'} value={f.config[c.key] ?? ''} placeholder={c.placeholder} onChange={(e) => setCfg(c.key, e.target.value)} />
                )}
                {err(`cfg.${c.key}`)}
              </label>
            ))}
          </div>
        )}
        {f.connection !== 'manual' && <ConnectionTestPanel key={f.connection} target={f} check={checkConnection} />}
      </div>

      <label className="field mb-4">
        <span>{tr('Ghi chú', '備考')}</span>
        <input className="input" value={f.note} onChange={(e) => set('note', e.target.value)} />
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onClose}>{tr('Huỷ', 'キャンセル')}</button>
        <button type="button" className="btn btn-primary" onClick={submit}>{device ? tr('Lưu', '保存') : tr('Thêm thiết bị', '追加')}</button>
      </div>
    </ModalShell>
  );
}
