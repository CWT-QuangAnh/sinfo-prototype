// "Kiểm tra kết nối" — như ConnectionTestPanel của c-QMS, dùng ở form thiết bị và popup từ dòng bảng.
// Bản demo: giả lập (không mở cổng serial / thư mục thật).

import { useState } from 'react';
import dayjs from 'dayjs';
import { hash } from '@/mock/data/seed';
import type { Connection, Device } from '../../devices';
import { useTr } from '../../i18n';
import { DeviceLinkPanel } from '../../components/DeviceLink';

type Test = { state: 'idle' | 'running' | 'ok' | 'fail'; lines?: [string, string][]; error?: string; hint?: string };
export type TestTarget = Pick<Device, 'code' | 'connection' | 'config' | 'resolution' | 'unit'> & { id?: number; real?: boolean };

/** `check`: trả false nếu thông số kết nối còn thiếu / sai (form tự hiện lỗi). */
export default function ConnectionTestPanel({ target, check }: { target: TestTarget; check?: () => boolean }) {
  const tr = useTr();
  const [test, setTest] = useState<Test>({ state: 'idle' });

  // Thiết bị thật: kết nối thật qua trình duyệt và giữ kết nối (dùng luôn ở màn đo).
  if (target.real && target.id != null) {
    return (
      <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px', background: 'rgba(15,22,38,0.5)' }}>
        <DeviceLinkPanel deviceId={target.id} compact />
      </div>
    );
  }

  if (target.connection === 'manual') {
    return <p className="hint">{tr('Thiết bị không kết nối: giá trị do operator nhập tay nên không có gì để kiểm tra.', '未接続：値はオペレーターが手入力するため、テストする対象がありません。')}</p>;
  }

  const run = () => {
    if (check && !check()) {
      setTest({ state: 'fail', error: tr('Thiếu / sai thông số kết nối', '接続設定が不足 / 不正') });
      return;
    }
    setTest({ state: 'running' });
    setTimeout(() => {
      const h = hash(`${target.code}|${JSON.stringify(target.config)}|${Date.now()}`);
      const res = Number(target.resolution) || 0.01;
      const d = Math.max(0, Math.round(-Math.log10(res)));
      const value = (5 + (h % 2000) * res).toFixed(d);
      if (target.connection === 'sharedFile') {
        const file = `${dayjs().format('YYYYMMDD')}_${dayjs().subtract(h % 50, 'minute').format('HHmm')}.csv`;
        setTest({ state: 'ok', lines: [[tr('File đã đọc', '読み取ったファイル'), file], [tr('Giá trị đo', '測定値'), `${value}; ${(Number(value) + res).toFixed(d)}; ${(Number(value) - res).toFixed(d)} … (24)`]] });
      } else if (target.connection === 'bluetooth') {
        setTest({
          state: 'ok',
          lines: [[tr('Thiết bị đã kết nối', '接続した機器'), target.config.deviceName || target.config.deviceAddress]],
          hint: tr('Trình duyệt chỉ xác nhận ghép cặp và kết nối được; không đọc được giá trị đo và địa chỉ MAC qua Bluetooth.', 'ブラウザはペアリングと接続のみ確認でき、Bluetooth 経由で測定値や MAC アドレスは読み取れません。'),
        });
      } else {
        const raw = target.connection === 'uWave' ? `01A+${value.padStart(8, '0')}` : target.config.valueFormat === 'asciiHexFrame' ? `${Math.round(Number(value) / res).toString(16).toUpperCase().padStart(5, '0')}\\r` : `+${value}\\r\\n`;
        setTest({ state: 'ok', lines: [[tr('Dữ liệu thô', '受信データ'), raw], [tr('Giá trị đo', '測定値'), `${value} ${target.unit}`]] });
      }
    }, 1000);
  };

  const testing = test.state === 'running';
  const waiting: Record<Exclude<Connection, 'manual'>, [string, string]> = {
    rs232: [`Đang mở cổng ${target.config.port || 'COM'}, bấm gửi dữ liệu trên thiết bị…`, `${target.config.port || 'COM'} を開いています。測定器からデータを送信してください…`],
    uWave: ['Nhấn nút DATA trên thiết bị…', '測定器の DATA ボタンを押してください…'],
    bluetooth: ['Đang ghép cặp thiết bị Bluetooth…', 'Bluetooth 機器とペアリング中…'],
    sharedFile: ['Đang đọc thư mục chia sẻ…', '共有フォルダを読込中…'],
  };

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px', background: 'rgba(15,22,38,0.5)' }}>
      <div className="flex items-center gap-3 flex-wrap">
        <button type="button" className="btn btn-ghost" onClick={run} disabled={testing}>{testing ? tr('Đang kiểm tra…', 'テスト中…') : tr('Kiểm tra kết nối', '接続テスト')}</button>
        {test.state === 'ok' && <span className="chip chip-green">✓ {tr('Kết nối thành công', '接続に成功しました')}</span>}
        {test.state === 'fail' && <span className="chip chip-red">✕ {test.error}</span>}
      </div>
      {testing && <p className="hint mt-2">{tr(...waiting[target.connection as Exclude<Connection, 'manual'>])}</p>}
      {test.lines && (
        <dl className="kv-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', marginTop: 8 }}>
          {test.lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="numeric">{v}</dd></div>)}
        </dl>
      )}
      {test.hint && <p className="hint mt-2">{test.hint}</p>}
    </div>
  );
}
