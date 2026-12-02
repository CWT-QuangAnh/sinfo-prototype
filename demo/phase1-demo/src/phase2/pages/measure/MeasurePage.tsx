import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ModalShell from '@/components/common/ModalShell';
import { useAuthStore } from '@/store/auth';
import P2Shell from '../../components/P2Shell';
import { ApprovalSteps, Req, StatusChip, TypeChip, VerdictMark, fmtDate, fmtDateTime, partnerLabel, toast } from '../../components/bits';
import { productForSheet } from '../../data/catalog';
import { fmtNum, missingCountermeasures, nccCompare, numbersOf, sheetVerdicts, statsOf } from '../../logic';
import { displayName, isLead, roleOf, useP2 } from '../../store';
import { readNccFile } from '../../excel/nccReader';
import { cellsOf, download, exportToTemplate, inputOfSheet } from '../../excel/checksheetExport';
import { useTr } from '../../i18n';
import MeasureGrid, { type CellPos } from './MeasureGrid';
import GuideModal, { useHasGuide } from './GuideModal';
import ItemCapabilityModal from './ItemCapabilityModal';
import { drawingOf, markerOf, useMedia } from '../../media';
import CountermeasureModal from './CountermeasureModal';
import NccRunChart from './NccRunChart';
import ShipmentModal from './ShipmentModal';
import { SEVERITY_LABEL } from '../sheets/CreateSheetModal';
import type { P2Item, P2Product, P2Sheet } from '../../types';
import type { Severity } from '../../logic';
import { cavCoverage, pct, useSheetMold } from '../../molds';
import { MOLD_WARN } from '../../data/moldSeed';
import { CavCoverageBanner, CavMissingModal, CavMissingNote, MoldHeaderItem, MoldUsageBanner, NccCavCompare } from './CavPanel';
import { DeviceLinkPanel } from '../../components/DeviceLink';
import { useLinkStatus } from '../../deviceLink';

/** Thiết bị đo ở màn đo: trạng thái kết nối, số vừa nhận, nút kết nối / ngắt. */
function MeasureDeviceBar() {
  const tr = useTr();
  const { linked } = useLinkStatus();
  return (
    <div className={`dev-link-bar ${linked ? 'connected' : ''}`}>
      <DeviceLinkPanel />
      <div className="hint">{tr('F9 = giả lập · Shift + F9 = NG · D = thiết bị · M = nhập tay', 'F9 = 疑似値 · Shift + F9 = NG · D = 機器 · M = 手入力')}</div>
    </div>
  );
}

export default function MeasurePage() {
  const tr = useTr();
  const { id } = useParams();
  const sheet = useP2((s) => s.sheets.find((x) => x.id === Number(id)));
  const user = useAuthStore((s) => s.user);
  const role = roleOf(user);
  const { setValue, remeasure, complete, approve, returnSheet, setNcc, start, setCav, autoCavs } = useP2.getState();
  const allSheets = useP2((s) => s.sheets);
  const [active, setActive] = useState<CellPos | null>(null);
  const [sel, setSel] = useState(0);
  const [guide, setGuide] = useState<P2Item | null>(null);
  const [capability, setCapability] = useState<P2Item | null>(null);
  const [cmOpen, setCmOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [shipOpen, setShipOpen] = useState(false);
  const [returnNote, setReturnNote] = useState('');
  const [exporting, setExporting] = useState(false);
  const [cavModal, setCavModal] = useState<number[] | null>(null);
  const nccRef = useRef<HTMLInputElement>(null);
  const hasGuide = useHasGuide();
  // Gọi hook trước return sớm (sheet có thể chưa có) — productForSheet chỉ khi có phiếu.
  const mold = useSheetMold(sheet ? productForSheet(sheet) : null, sheet ?? null);

  if (!sheet) {
    return (
      <P2Shell current="—" backTo="/p2/sheets">
        <div className="empty-state">{tr('Không tìm thấy phiếu', '検査票が見つかりません')}</div>
      </P2Shell>
    );
  }
  const product = productForSheet(sheet);
  const v = sheetVerdicts(product, sheet);
  const missing = missingCountermeasures(product, sheet);
  const isAssignee = sheet.assignee === user?.username;
  const canMeasure = (sheet.status === 'waiting' || sheet.status === 'measuring') && (isAssignee || role === 'admin');
  const canLeader = sheet.status === 'leader' && (role === 'leader' || role === 'admin');
  const canManager = sheet.status === 'manager' && (role === 'manager' || role === 'admin');
  const canCm = sheet.status !== 'approved' && isLead(role);
  const item = product.items[sel] ?? product.items[0];
  const lastReturn = [...sheet.approvals].reverse().find((a) => a.action === 'return');
  const cov = mold ? cavCoverage(sheet, mold) : null;
  const cavReady = !cov || cov.unassigned === 0;

  const doComplete = () => {
    if (cov && cov.missing.length > 0) {
      setCavModal(cov.missing);
      return;
    }
    complete(sheet.id, null);
    toast(tr('Đã gửi Leader duyệt', 'リーダーへ承認依頼しました'));
  };

  const doApprove = () => {
    if (missing.length > 0) {
      toast(tr(`Còn ${missing.length} hạng mục NG / △ chưa có đối sách`, `NG / △ 対策未記入が ${missing.length} 項目あります`), true);
      setCmOpen(true);
      return;
    }
    approve(sheet.id);
    const u = useP2.getState().sheets.find((x) => x.id === sheet.id)?.moldUsage;
    if (u && u.ratioBefore < 1 && u.ratioAfter >= 1) {
      toast(tr(`Khuôn ${u.moldCode} vượt tuổi thọ: ${pct(u.ratioAfter)} — cần bảo dưỡng / thay khuôn`, `金型 ${u.moldCode} 寿命超過: ${pct(u.ratioAfter)}`), true);
      return;
    }
    if (u && u.ratioBefore <= MOLD_WARN && u.ratioAfter > MOLD_WARN) {
      toast(tr(`Khuôn ${u.moldCode} qua 60% tuổi thọ (${pct(u.ratioAfter)})`, `金型 ${u.moldCode} 寿命 60% 超 (${pct(u.ratioAfter)})`), true);
      return;
    }
    toast(
      sheet.status === 'leader'
        ? tr('Đã duyệt — chuyển Manager', '承認しました — マネージャーへ')
        : tr('Đã duyệt xong — phiếu đã chuyển sang Dashboard', '承認完了 — Dashboard に反映しました'),
    );
  };

  const doExport = async () => {
    setExporting(true);
    try {
      const { blob, fileName } = await exportToTemplate(inputOfSheet(sheet), product);
      download(blob, fileName);
    } catch {
      toast(tr('Không xuất được file Excel', 'Excel を出力できません'), true);
    } finally {
      setExporting(false);
    }
  };

  const changeNcc = async (file?: File) => {
    if (!file) return;
    try {
      const r = await readNccFile(file);
      setNcc(sheet.id, { fileName: r.fileName, measured: r.measured, produced: r.produced, points: r.points, cavs: r.cavs, importedBy: user!.username, importedAt: new Date().toISOString() });
      toast(tr('Đã đọc file số đo NCC', '仕入先測定ファイルを読込みました'));
    } catch {
      toast(tr('Không đọc được file NCC (mẫu DIMENSION DATA .xlsx)', '仕入先ファイルを読めません (DIMENSION DATA .xlsx)'), true);
    } finally {
      if (nccRef.current) nccRef.current.value = '';
    }
  };

  const phase1Link = sheet.phase1LotId
    ? product.type === 'IQC' ? `/iqc/phieu/${sheet.phase1LotId}` : product.type === 'OQC' ? `/oqc/phieu/${sheet.phase1LotId}` : `/ipqc/phieu/${sheet.phase1LotId}`
    : null;

  return (
    <P2Shell
      current={<span className="numeric">{sheet.code}</span>}
      parent={{ label: tr('Phiếu kiểm tra', '検査票'), to: '/p2/sheets' }}
      backTo="/p2/sheets"
    >
      {/* Đầu phiếu */}
      <div className="panel p-5 mb-4">
        <div className="flex items-start gap-4 flex-wrap">
          <div className="flex-1 min-w-[320px]">
            <div className="flex items-center gap-2 flex-wrap">
              <TypeChip type={product.type} />
              <h1 className="page-title text-xl font-bold numeric">{sheet.code}</h1>
              <StatusChip sheet={sheet} />
              <VerdictMark v={v.overall} />
            </div>
            <dl className="kv-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
              <div><dt>{tr('Mã hàng', '品番')}</dt><dd className="numeric">{product.code}{product.real && <span style={{ color: 'var(--accent)' }}> ★</span>}</dd></div>
              <div><dt>{tr('Tên', '品名')}</dt><dd>{product.name}</dd></div>
              <div><dt>{partnerLabel(tr, product.type)}</dt><dd>{product.partnerName}</dd></div>
              <div><dt>{tr('Lô', 'ロット')}</dt><dd className="numeric">{sheet.lotNo}</dd></div>
              <div><dt>{tr('SL lô', '数量')}</dt><dd className="numeric">{sheet.qty.toLocaleString()}</dd></div>
              <div>
                <dt>{tr('Số lần kiểm tra', '検査数')}</dt>
                <dd className="numeric">
                  {sheet.sampleCount}
                  {sheet.aqlLevel && <span className="hint"> · {tr(...SEVERITY_LABEL[sheet.aqlLevel as Severity])}</span>}
                  {sheet.visualCount != null && sheet.dimCount != null && (
                    <div className="hint">{tr(`ngoại quan ${sheet.visualCount} · kích thước ${sheet.dimCount}`, `外観 ${sheet.visualCount} · 寸法 ${sheet.dimCount}`)}</div>
                  )}
                </dd>
              </div>
              <div><dt>{tr('Người đo', '測定者')}</dt><dd>{displayName(sheet.assignee)}</dd></div>
              <div><dt>{tr('Form', '様式')}</dt><dd className="numeric">{product.formNo ?? '—'} · v{sheet.formVersion ?? 1}</dd></div>
              {mold && <MoldHeaderItem mold={mold} />}
            </dl>
            {sheet.note && <div className="hint mt-2">{tr('Ghi chú', '備考')}: {sheet.note}</div>}
          </div>
          <div className="flex flex-col items-end gap-3">
            <ApprovalSteps status={sheet.status} />
            <div className="flex gap-2 flex-wrap justify-end">
              {sheet.status === 'waiting' && isAssignee && (
                <button type="button" className="btn btn-primary" onClick={() => start(sheet.id)}>{tr('Bắt đầu đo', '測定開始')}</button>
              )}
              {canMeasure && sheet.status === 'measuring' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!v.done || !cavReady}
                  title={!v.done ? tr('Còn ô chưa đo', '未測定セルあり') : !cavReady ? tr('Còn mẫu chưa chọn CAV', 'CAV 未選択のサンプルあり') : ''}
                  onClick={doComplete}
                >
                  {tr('Hoàn thành đo', '測定完了')} ({v.filled}/{v.total})
                </button>
              )}
              {(canLeader || canManager) && (
                <>
                  <button type="button" className="btn btn-ghost" onClick={() => setReturnOpen(true)}>{tr('Yêu cầu đo lại', '再測定依頼')}</button>
                  <button type="button" className="btn btn-primary" onClick={doApprove}>{tr('Phê duyệt', '承認')}</button>
                </>
              )}
              <button type="button" className="btn btn-ghost" onClick={() => setCmOpen(true)}>
                {tr('Đối sách & 4M', '対策・4M')}
                {missing.length > 0 && <span className="chip chip-red">{missing.length}</span>}
              </button>
              {cellsOf(product) && product.type !== 'OQC' && (
                <button type="button" className="btn btn-ghost" disabled={exporting} onClick={doExport}>{tr('Xuất Excel checksheet', 'チェックシート Excel 出力')}</button>
              )}
              {product.type === 'OQC' && cellsOf(product) && sheet.status !== 'waiting' && (
                <button type="button" className="btn btn-primary" onClick={() => setShipOpen(true)} title={tr('Ghi số đo vào file form của khách → Excel / PDF gửi khách', '顧客様式へ記入 → Excel / PDF')}>
                  {tr('Data xuất hàng', '出荷データ')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Thông báo */}
      {missing.length > 0 && (
        <div className="banner banner-warn">
          <span className="grow">
            {isLead(role)
              ? tr(`Còn ${missing.length} hạng mục NG / △ chưa có biện pháp đối sách: ${missing.map((m) => '#' + m.no).join(', ')}`, `NG / △ 対策未記入: ${missing.map((m) => '#' + m.no).join(', ')}`)
              : tr(`Có ${missing.length} hạng mục NG / △ — Leader / Manager sẽ ghi biện pháp đối sách.`, `NG / △ ${missing.length} 項目 — リーダー / マネージャーが対策を記入します。`)}
          </span>
          {canCm && <button type="button" className="btn btn-ghost" onClick={() => setCmOpen(true)}>{tr('Ghi đối sách', '対策を記入')}</button>}
        </div>
      )}
      {lastReturn && sheet.status === 'measuring' && (
        <div className="banner banner-red">{tr('Yêu cầu đo lại', '再測定依頼')} — {displayName(lastReturn.by)}: “{lastReturn.note}”</div>
      )}
      {sheet.cavMissing && sheet.status !== 'measuring' && sheet.status !== 'waiting' && <CavMissingNote cm={sheet.cavMissing} />}
      {sheet.status === 'approved' && <MoldUsageBanner sheet={sheet} />}
      {mold && sheet.status !== 'approved' && (
        <CavCoverageBanner sheet={sheet} mold={mold} editable={canMeasure} onAuto={() => autoCavs(sheet.id)} />
      )}
      {sheet.docs4m.length > 0 && (
        <div className="banner banner-info">{tr(`Phiếu có ${sheet.docs4m.length} tài liệu 4M`, `4M 資料 ${sheet.docs4m.length} 件`)}: {sheet.docs4m.map((d) => d.title).join(' · ')}</div>
      )}
      {sheet.status === 'approved' && (
        <div className="banner banner-ok">
          <span className="grow">{tr('Phiếu đã duyệt xong và đã chuyển sang Dashboard.', '承認済み。Dashboard に反映済み。')}</span>
          {phase1Link && <Link to={phase1Link} className="btn btn-ghost">{tr('Mở lô ở Dashboard', 'Dashboard のロットを開く')}</Link>}
        </div>
      )}
      {canMeasure && <MeasureDeviceBar />}

      <div className="grid grid-cols-1 2xl:grid-cols-[1fr_380px] gap-4">
        <MeasureGrid
          product={product}
          sheet={sheet}
          editable={canMeasure}
          active={active}
          onActive={setActive}
          selectedItem={sel}
          onSelectItem={setSel}
          onSet={(it, k, val, src, dev) => setValue(sheet.id, it.key, k, val, src, dev)}
          onCapability={isLead(role) ? setCapability : undefined}
          onRemeasure={(it, k, reason) => {
            remeasure(sheet.id, it.key, k, reason);
            toast(tr(`Đo lại #${it.no} mẫu ${k + 1} — nhập giá trị mới`, `#${it.no} サンプル ${k + 1} を再測定 — 新しい値を入力`));
          }}
          onGuide={setGuide}
          guideFor={(it) => hasGuide(product, it)}
          mold={mold}
          onCav={(k, c) => setCav(sheet.id, k, c)}
        />
        <ItemPanel product={product} sheet={sheet} item={item} onSelect={(i) => setSel(i)} />
      </div>

      {product.type === 'IQC' && (
        <div className="panel p-5 mt-4">
          <div className="flex items-center gap-3 mb-3 flex-wrap">
            <h2 className="section-label">{tr('Số đo NCC ⇄ nội bộ đo', '仕入先測定 ⇄ 社内測定')}</h2>
            {sheet.ncc ? (
              <span className="hint">
                {sheet.ncc.fileName} · {tr('ngày SX', '製造日')} {fmtDate(sheet.ncc.produced)} · {tr('nhập bởi', '取込')} {displayName(sheet.ncc.importedBy)} {fmtDateTime(sheet.ncc.importedAt)}
              </span>
            ) : (
              <span className="hint">{tr('Chưa nhập file số đo của NCC.', '仕入先測定ファイル未取込。')}</span>
            )}
            {sheet.status !== 'approved' && role !== 'viewer' && (
              <>
                <input ref={nccRef} type="file" accept=".xlsx" hidden onChange={(e) => changeNcc(e.target.files?.[0])} />
                <button type="button" className="btn btn-ghost ml-auto" onClick={() => nccRef.current?.click()}>
                  {sheet.ncc ? tr('Đổi file NCC', '仕入先ファイル変更') : tr('Nhập file Excel NCC', '仕入先 Excel 取込')}
                </button>
              </>
            )}
          </div>
          {sheet.ncc && <NccTable product={product} sheet={sheet} onSelect={(key) => setSel(product.items.findIndex((x) => x.key === key))} />}
        </div>
      )}

      {sheet.approvals.length > 0 && (
        <div className="panel p-5 mt-4">
          <h2 className="section-label mb-2">{tr('Lịch sử duyệt', '承認履歴')}</h2>
          <table className="data-table">
            <tbody>
              {sheet.approvals.map((a, i) => (
                <tr key={i}>
                  <td className="numeric" style={{ width: 160 }}>{fmtDateTime(a.at)}</td>
                  <td style={{ width: 200 }}>{displayName(a.by)}</td>
                  <td>
                    {a.step === 'complete' ? tr('Hoàn thành đo, gửi duyệt', '測定完了・承認依頼')
                      : a.action === 'return' ? tr('Yêu cầu đo lại', '再測定依頼')
                      : a.step === 'leader' ? tr('Leader duyệt', 'リーダー承認') : tr('Manager duyệt', 'マネージャー承認')}
                    {a.note && <span className="muted"> — “{a.note}”</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {guide && <GuideModal product={product} item={guide} onClose={() => setGuide(null)} />}
      {capability && <ItemCapabilityModal product={product} item={capability} sheet={sheet} sheets={allSheets} onClose={() => setCapability(null)} />}
      {shipOpen && <ShipmentModal product={product} sheet={sheet} onClose={() => setShipOpen(false)} />}
      {cavModal && (
        <CavMissingModal
          missing={cavModal}
          onClose={() => setCavModal(null)}
          onConfirm={(cm) => {
            complete(sheet.id, cm);
            setCavModal(null);
            toast(tr('Đã gửi Leader duyệt (kèm lý do thiếu CAV)', 'リーダーへ承認依頼しました (CAV 不足理由付き)'));
          }}
        />
      )}
      {cmOpen && <CountermeasureModal product={product} sheet={sheet} canEdit={canCm} onClose={() => setCmOpen(false)} />}
      {returnOpen && (
        <ModalShell onClose={() => setReturnOpen(false)} labelledBy="p2-return-title" maxWidth={520}>
          <h2 id="p2-return-title" className="text-lg font-bold mb-3" style={{ color: 'var(--accent-2)' }}>{tr('Yêu cầu đo lại', '再測定依頼')}</h2>
          <label className="field">
            <span>{tr('Lý do', '理由')}<Req /></span>
            <textarea className="input" rows={3} value={returnNote} onChange={(e) => setReturnNote(e.target.value)} />
          </label>
          <div className="flex justify-end gap-2 mt-4">
            <button type="button" className="btn btn-ghost" onClick={() => setReturnOpen(false)}>{tr('Huỷ', 'キャンセル')}</button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!returnNote.trim()}
              onClick={() => {
                returnSheet(sheet.id, returnNote.trim());
                setReturnOpen(false);
                setReturnNote('');
                toast(tr('Đã trả phiếu cho người đo', '測定者へ差し戻しました'));
              }}
            >
              {tr('Gửi yêu cầu', '送信')}
            </button>
          </div>
        </ModalShell>
      )}
    </P2Shell>
  );
}

// ─── Khung phải: hạng mục đang chọn ─────────────────────────────────────────

function ItemPanel({ product, sheet, item, onSelect }: { product: P2Product; sheet: P2Sheet; item: P2Item; onSelect: (i: number) => void }) {
  const tr = useTr();
  const vals = numbersOf(sheet.values[item.key]);
  const st = item.kind === 'measure' ? statsOf(vals, item.lsl, item.usl) : null;
  const nccVals = sheet.ncc?.points[item.no] ?? [];
  const nst = nccVals.length ? statsOf(nccVals, item.lsl, item.usl) : null;
  const d = item.unit === 'Ω' ? 2 : 3;
  // Bản vẽ + balloon theo màn Mã hàng (bản vẽ thật của khách hoặc bản tải lên).
  const media = useMedia();
  const drawing = drawingOf(product, media);
  return (
    <div className="flex flex-col gap-4">
      <div className="panel p-5">
        <div className="section-label">{tr('Hạng mục', '項目')} #{item.no}</div>
        <div className="text-base font-bold mt-1">{item.name}</div>
        <dl className="kv-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div><dt>{tr('Quy cách', '規格')}</dt><dd className="numeric">{item.spec || '—'}</dd></div>
          <div><dt>{tr('Dụng cụ', '測定具')}</dt><dd>{item.tool || '—'}</dd></div>
          {item.kind === 'measure' && (
            <>
              <div><dt>LSL</dt><dd className="numeric">{item.lsl ?? '—'}</dd></div>
              <div><dt>USL</dt><dd className="numeric">{item.usl ?? '—'}</dd></div>
              <div><dt>n · X̄</dt><dd className="numeric">{st ? `${st.n} · ${fmtNum(st.mean, d + 1)}` : '—'}</dd></div>
              <div><dt>R · σ</dt><dd className="numeric">{st ? `${fmtNum(st.range, d)} · ${fmtNum(st.sd, d + 1)}` : '—'}</dd></div>
              <div><dt>Cp</dt><dd className="numeric">{fmtNum(st?.cp, 2)}</dd></div>
              <div><dt>Cpk</dt><dd className={`numeric ${st?.cpk != null && st.cpk < 1.33 ? 'val-warn' : ''}`}>{fmtNum(st?.cpk, 2)}</dd></div>
            </>
          )}
        </dl>
        {nst && (
          <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
            <div className="section-label">{tr('NCC báo (cùng vị trí)', '仕入先値 (同位置)')}</div>
            <div className="numeric text-sm mt-1">
              n {nst.n} · X̄ {fmtNum(nst.mean, d + 1)} · Cpk {fmtNum(nst.cpk, 2)}
            </div>
          </div>
        )}
        {item.kind === 'measure' && (
          <div className="hint mt-3">{tr('○ trong 80% dung sai · △ ngoài 80% · ✕ ngoài dung sai (F01-Q-QC-PR-005).', '○ 公差80%以内 · △ 80%超 · ✕ 公差外 (F01-Q-QC-PR-005)。')}</div>
        )}
      </div>
      {drawing && (
        <div className="panel p-3">
          <div className="section-label mb-2 px-2">{tr('Bản vẽ', '図面')} · {product.code}</div>
          <div style={{ position: 'relative', background: '#fff', borderRadius: 8, overflow: 'hidden' }}>
            <a href={drawing.src} target="_blank" rel="noreferrer"><img src={drawing.src} alt="" style={{ width: '100%', display: 'block' }} /></a>
            {product.items.map((it, i) => {
              const mk = markerOf(product, it, media);
              return mk ? (
                <button
                  key={it.key}
                  type="button"
                  onClick={() => onSelect(i)}
                  title={`#${it.no} ${it.name}`}
                  style={{
                    position: 'absolute', left: `${mk.x}%`, top: `${mk.y}%`, transform: 'translate(-50%,-50%)',
                    width: 18, height: 18, borderRadius: 9, fontSize: 10, fontWeight: 700, cursor: 'pointer',
                    border: '1px solid #0369a1', color: it.key === item.key ? '#fff' : '#0369a1',
                    background: it.key === item.key ? '#0284c7' : 'rgba(255,255,255,0.9)',
                    boxShadow: it.key === item.key ? '0 0 0 3px rgba(2,132,199,0.35)' : 'none',
                  }}
                >
                  {it.no}
                </button>
              ) : null;
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Bảng so NCC ─────────────────────────────────────────────────────────────

function NccTable({ product, sheet, onSelect }: { product: P2Product; sheet: P2Sheet; onSelect: (key: string) => void }) {
  const tr = useTr();
  const rows = nccCompare(product, sheet);
  // Mặc định biểu đồ mở hạng mục lệch nhiều nhất; bấm dòng để đổi.
  const [picked, setPicked] = useState<string | null>(null);
  const worst = [...rows].sort((a, b) => Math.abs(b.diffPct ?? -1) - Math.abs(a.diffPct ?? -1))[0];
  const cur = rows.find((r) => r.item.key === picked) ?? worst;
  if (rows.length === 0) return <div className="empty-state">{tr('File NCC không có vị trí nào trùng hạng mục của phiếu.', '検査票の項目と一致する位置がありません。')}</div>;
  return (
    <>
      <table className="data-table">
        <thead>
          <tr>
            <th>#</th>
            <th>{tr('Hạng mục', '項目')}</th>
            <th>{tr('Spec', '規格')}</th>
            <th className="num">n NCC</th>
            <th className="num">{tr('TB NCC', '仕入先平均')}</th>
            <th className="num">Cpk NCC</th>
            <th className="num">{tr('n nội bộ', '社内 n')}</th>
            <th className="num">{tr('TB nội bộ', '社内平均')}</th>
            <th className="num">{tr('Cpk nội bộ', '社内 Cpk')}</th>
            <th className="num">{tr('Lệch TB / dung sai', '平均差 / 公差')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.item.key}
              style={{ cursor: 'pointer', background: cur?.item.key === r.item.key ? 'rgba(56,189,248,0.10)' : undefined }}
              onClick={() => {
                setPicked(r.item.key);
                onSelect(r.item.key);
              }}
            >
              <td className="numeric">{r.item.no}</td>
              <td>{r.item.name}</td>
              <td className="numeric">{r.item.spec}</td>
              <td className="num numeric">{r.ncc?.n}{r.nccOut > 0 && <span className="val-out"> ({r.nccOut} NG)</span>}</td>
              <td className="num numeric">{fmtNum(r.ncc?.mean, 4)}</td>
              <td className={`num numeric ${r.ncc?.cpk != null && r.ncc.cpk < 1.33 ? 'val-warn' : ''}`}>{fmtNum(r.ncc?.cpk, 2)}</td>
              <td className="num numeric">{r.ours?.n ?? '—'}</td>
              <td className="num numeric">{fmtNum(r.ours?.mean, 4)}</td>
              <td className={`num numeric ${r.ours?.cpk != null && r.ours.cpk < 1.33 ? 'val-warn' : ''}`}>{fmtNum(r.ours?.cpk, 2)}</td>
              <td className={`num numeric ${r.flag ? 'val-out' : ''}`}>{r.diffPct == null ? '—' : `${r.diffPct > 0 ? '+' : ''}${r.diffPct.toFixed(1)}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint mt-2">{tr('Đỏ: lệch > 10% dung sai hoặc NCC ngoài spec', '赤: 差 > 公差10% または仕入先値が規格外')}</p>
      {cur && <NccRunChart item={cur.item} nccValues={sheet.ncc!.points[cur.item.no] ?? []} ourValues={numbersOf(sheet.values[cur.item.key])} diffPct={cur.diffPct} />}
      {cur && <NccCavCompare item={cur.item} sheet={sheet} />}
    </>
  );
}
