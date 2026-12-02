import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import ModalShell from '@/components/common/ModalShell';
import { SearchableSelect } from '@/components/common/SearchableSelect';
import { useAuthStore } from '@/store/auth';
import { PRODUCTS, productById } from '../../data/catalog';
import { fmtNum, statsOf, type Severity } from '../../logic';
import { ASSIGNABLE, displayName, roleOf, suggestSampling, useP2 } from '../../store';
import { readNccFile, NccReadError, type NccReadResult } from '../../excel/nccReader';
import type { InspType, NccData } from '../../types';
import { useTr } from '../../i18n';
import { Req, TypeChip, fmtDate, partnerLabel, toast } from '../../components/bits';
import LotHistoryModal from './LotHistoryModal';
import { activeCavsOf, moldFor, moldRatio, pct, projectRatio, shotsFor, useMolds } from '../../molds';
import { cavLabel, cavRangeLabel, moldStatusOf } from '../../data/moldSeed';
import { MoldRatioChip } from '../measure/CavPanel';

export const SEVERITY_LABEL: Record<Severity, [string, string]> = {
  tightened: ['Kỹ (A)', 'きつい (A)'],
  normal: ['Thông thường (B)', '通常 (B)'],
  reduced: ['Nới lỏng (C)', '緩和 (C)'],
};

export default function CreateSheetModal({ onClose }: { onClose: () => void }) {
  const tr = useTr();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const role = roleOf(user);
  const aql = useP2((s) => s.aql);
  const createSheet = useP2((s) => s.createSheet);
  const molds = useMolds((s) => s.molds);

  const [type, setType] = useState<InspType>('IQC');
  const [productId, setProductId] = useState<string>('');
  const [lotNo, setLotNo] = useState('');
  const [qty, setQty] = useState('');
  const [samples, setSamples] = useState('');
  const [visualSamples, setVisualSamples] = useState('');
  const [assignee, setAssignee] = useState(role === 'operator' ? user!.username : 'operator');
  const [note, setNote] = useState('');
  const [ncc, setNcc] = useState<NccReadResult | null>(null);
  const [nccErr, setNccErr] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const product = productId ? productById(productId) : undefined;
  const options = useMemo(
    () => PRODUCTS.filter((p) => p.type === type).map((p) => ({ value: p.id, label: `${p.code} — ${p.name} · ${p.partnerName}${p.real ? ' ★' : ''}` })),
    [type],
  );
  const qtyNum = Number(qty) || 0;
  const sug = product && qtyNum > 0 ? suggestSampling(product, qtyNum, aql) : null;
  // Mức kiểm và vị trí lô trong chuỗi không phụ thuộc cỡ lô → hiện ngay khi chọn mã (số mẫu mới cần số lượng lô).
  const aqlState = useMemo(() => (product ? suggestSampling(product, 1, aql)?.state ?? null : null), [product, aql]);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Vị trí của lô này trong chuỗi lô đạt liên tiếp của mức hiện tại (vd lô thứ 7 / 10 để lên Nới lỏng).
  const lotPos = aqlState
    ? (() => {
        const sev = aqlState.next;
        const need = sev === 'tightened' ? aql.tightenedToNormal : sev === 'normal' ? aql.normalToReduced : aql.reducedToExempt;
        const toLabel: [string, string] =
          sev === 'tightened' ? SEVERITY_LABEL.normal : sev === 'normal' ? SEVERITY_LABEL.reduced : ['đánh giá miễn kiểm', '免除評価'];
        return { index: Math.min(aqlState.streak + 1, need), need, toLabel, exempt: aqlState.exemptReady };
      })()
    : null;
  const defaultSamples = sug ? sug.plan.dimension : (product?.defaultSamples ?? 5);
  // IQC: 2 số mẫu theo bảng SMTV (kích thước / ngoại quan); phiếu ghi số lớn hơn làm "số lần kiểm tra".
  const split = type === 'IQC';
  const hasVisual = !!product?.items.some((it) => it.kind === 'confirm');
  const defaultVisual = sug ? sug.plan.visual : defaultSamples;
  const dimCount = Number(samples) || defaultSamples;
  const visualCount = split ? Number(visualSamples) || defaultVisual : dimCount;
  const sampleCount = split && hasVisual ? Math.max(dimCount, visualCount) : dimCount;
  // Mã IQC có khuôn: tuổi thọ khuôn hiện tại → sau lô này (shot = SL ÷ số CAV đang chạy).
  const mold = product && type === 'IQC' ? moldFor(molds, product.code.split(' · ')[0]) : undefined;
  const moldActive = mold ? activeCavsOf(mold) : [];
  const moldAfter = mold && qtyNum > 0 ? projectRatio(mold, qtyNum, moldActive.length) : null;

  const pickType = (t: InspType) => {
    setType(t);
    setProductId('');
    setNcc(null);
    setNccErr(null);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    setNccErr(null);
    try {
      setNcc(await readNccFile(file));
    } catch (e) {
      setNcc(null);
      setNccErr(
        e instanceof NccReadError && e.message === 'no-points'
          ? tr('Không tìm thấy bảng số đo theo mẫu DIMENSION DATA (cột B vị trí, cột L–N giá trị).', 'DIMENSION DATA 形式の測定表が見つかりません (B列 位置、L〜N列 値)。')
          : tr('Không đọc được file. Chỉ hỗ trợ file .xlsx.', 'ファイルを読めません。.xlsx のみ対応。'),
      );
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const nccMatch = product && ncc ? product.items.filter((it) => it.kind === 'measure' && ncc.points[it.no]?.length) : [];
  const nccPartMismatch = !!(product && ncc?.part && ncc.part !== product.code);
  const canCreate = !!product && lotNo.trim() !== '' && qtyNum > 0 && dimCount > 0 && visualCount > 0 && sampleCount <= 200;

  const submit = () => {
    if (!product) return;
    const nccData: NccData | null = ncc
      ? { fileName: ncc.fileName, measured: ncc.measured, produced: ncc.produced, points: ncc.points, cavs: ncc.cavs, importedBy: user!.username, importedAt: new Date().toISOString() }
      : null;
    const sheet = createSheet({
      productId: product.id,
      lotNo: lotNo.trim(),
      qty: qtyNum,
      sampleCount,
      dimCount: split ? dimCount : undefined,
      visualCount: split && hasVisual ? visualCount : undefined,
      aqlLevel: aqlState?.next,
      assignee,
      note: note.trim(),
      ncc: nccData,
    });
    toast(tr(`Đã tạo phiếu ${sheet.code}`, `検査票 ${sheet.code} を作成しました`));
    onClose();
    navigate(`/p2/sheets/${sheet.id}`);
  };

  const assignees = Array.from(new Set([...ASSIGNABLE, user!.username]));

  return (
    <ModalShell onClose={onClose} labelledBy="p2-create-title" maxWidth={860}>
      <h2 id="p2-create-title" className="text-lg font-bold mb-4" style={{ color: 'var(--accent-2)' }}>
        {tr('Tạo phiếu kiểm tra', '検査票作成')}
      </h2>

      <div className="flex gap-2 mb-4">
        {(['IQC', 'IPQC', 'OQC'] as InspType[]).map((t) => (
          <button key={t} type="button" className={`tab ${type === t ? 'active' : ''}`} onClick={() => pickType(t)}>
            {t}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="field md:col-span-2">
          <span>{tr('Mã hàng', '品番')} · {partnerLabel(tr, type)}<Req /></span>
          <SearchableSelect
            options={options}
            value={productId}
            onChange={(v) => {
              setProductId(v);
              setNcc(null);
            }}
            placeholder={tr('Chọn mã hàng…', '品番を選択…')}
            searchPlaceholder={tr('Tìm mã / tên / đối tác', '品番・品名・取引先で検索')}
          />
        </label>
        <label className="field">
          <span>{type === 'IPQC' ? tr('Lô / ca', 'ロット / 直') : tr('Số lô', 'ロット No.')}<Req /></span>
          <input className="input" value={lotNo} onChange={(e) => setLotNo(e.target.value)} placeholder={type === 'IQC' ? dayjs().format('YYYY.MM.DD') : dayjs().format('YYMMDD')} />
        </label>
        <label className="field">
          <span>{tr('Số lượng lô', 'ロット数量')}<Req /></span>
          <input className="input numeric" type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        {split ? (
          <div className="field">
            <span>
              {tr('Số mẫu', 'サンプル数')}<Req />
              {aqlState && <> · <span style={{ color: 'var(--accent)' }}>AQL SMTV: {tr(...SEVERITY_LABEL[aqlState.next])}</span></>}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <label className="field">
                <span className="hint">{tr('Kích thước', '寸法')}</span>
                <input className="input numeric" type="number" min={1} max={200} value={samples} placeholder={String(defaultSamples)} onChange={(e) => setSamples(e.target.value)} />
              </label>
              <label className="field">
                <span className="hint">{tr('Ngoại quan', '外観')}</span>
                <input className="input numeric" type="number" min={1} max={200} value={visualSamples} placeholder={String(defaultVisual)} disabled={!!product && !hasVisual} onChange={(e) => setVisualSamples(e.target.value)} />
              </label>
            </div>
            <span className="hint">
              {tr('Số lần kiểm tra ghi trên phiếu', '検査票に記録する検査数')}: <b className="numeric" style={{ color: 'var(--accent)' }}>{sampleCount}</b>
              {hasVisual && ` (${tr('số lớn hơn của ngoại quan / kích thước', '外観 / 寸法の大きい方')})`}
              {lotPos && (
                <>
                  <br />
                  <button type="button" className="link" style={{ textAlign: 'left' }} onClick={() => setHistoryOpen(true)} title={tr('Xem lịch sử lô', 'ロット履歴を表示')}>
                    {lotPos.exempt
                      ? tr(`Đủ ${lotPos.need} lô đạt liên tiếp ở mức Nới lỏng → đủ ĐK đánh giá miễn kiểm`, `緩和で連続合格 ${lotPos.need} → 免除評価可`)
                      : tr(`Lô thứ ${lotPos.index} / ${lotPos.need} lô đạt liên tiếp để chuyển ${lotPos.toLabel[0]}`, `連続合格 ${lotPos.index} / ${lotPos.need} ロット目 → ${lotPos.toLabel[1]}`)}
                  </button>
                </>
              )}
            </span>
          </div>
        ) : (
          <label className="field">
            <span>{tr('Số mẫu / hạng mục', '項目あたりサンプル数')}<Req /></span>
            <input className="input numeric" type="number" min={1} max={200} value={samples} placeholder={String(defaultSamples)} onChange={(e) => setSamples(e.target.value)} />
            <span className="hint">{tr('Theo form của khách', '顧客様式どおり')}{product?.formNo ? ` · ${product.formNo}` : ''}</span>
          </label>
        )}
        <label className="field">
          <span>{tr('Người đo', '測定者')}<Req /></span>
          <select className="select" value={assignee} onChange={(e) => setAssignee(e.target.value)} disabled={role === 'operator'}>
            {assignees.map((u) => (
              <option key={u} value={u}>{displayName(u)} ({u})</option>
            ))}
          </select>
        </label>
        <label className="field md:col-span-2">
          <span>{tr('Ghi chú', '備考')}</span>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>

      {mold && (
        <div className={`banner mt-4 ${moldAfter != null && moldAfter >= 1 ? 'banner-red' : moldStatusOf(moldAfter ?? moldRatio(mold)) === 'WARN' ? 'banner-warn' : 'banner-info'}`} style={{ marginBottom: 0 }}>
          <div className="grow">
            <div className="flex items-center gap-2 flex-wrap">
              <b>{tr('Khuôn', '金型')} <span className="numeric">{mold.moldCode}</span></b>
              <span className="numeric">{mold.cavs.length} CAV ({cavRangeLabel(mold.cavs)}){mold.stoppedCavs.length > 0 && ` · ${tr('ngừng', '停止')} ${mold.stoppedCavs.map(cavLabel).join(', ')}`}</span>
              <MoldRatioChip ratio={moldRatio(mold)} />
              {moldAfter != null && (
                <span className="numeric">
                  → {tr('sau lô', 'ロット後')} <b>{pct(moldAfter)}</b> (+{shotsFor(qtyNum, moldActive.length).toLocaleString()} shot)
                </span>
              )}
              {mold.simulated && <span className="hint">· {tr('số shot giả lập', 'ショット数は模擬')}</span>}
            </div>
            {moldAfter != null && moldAfter >= 1 && (
              <div className="mt-1">{tr('Lô này làm khuôn vượt tuổi thọ — báo NCC kiểm tra / bảo dưỡng khuôn. Vẫn tạo phiếu được.', 'このロットで金型寿命を超過 — 仕入先に点検・保全を依頼。作成は可能。')}</div>
            )}
          </div>
        </div>
      )}

      {historyOpen && aqlState && product && <LotHistoryModal code={product.code} state={aqlState} onClose={() => setHistoryOpen(false)} />}

      {type === 'IQC' && (
        <div className="card mt-4" style={{ marginBottom: 0 }}>
          <div className="flex items-center gap-2 mb-2">
            <span className="section-label">{tr('Số đo của NCC (không bắt buộc)', '仕入先測定値 (任意)')}</span>
          </div>
          <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          {!ncc ? (
            <div className="dropzone" onClick={() => fileRef.current?.click()} role="button" tabIndex={0}>
              {reading ? tr('Đang đọc file…', '読込中…') : tr('Bấm để chọn file Excel số đo của NCC (.xlsx)', 'クリックして仕入先測定 Excel (.xlsx) を選択')}
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <span className="chip chip-green">✓ {tr('Đã đọc', '読込済')}</span>
                <b style={{ fontSize: 13 }}>{ncc.fileName}</b>
                <span className="hint">
                  {tr('Mã', '品番')} {ncc.part ?? '—'} · {tr('ngày SX', '製造日')} {fmtDate(ncc.produced)} · {tr('ngày đo', '測定日')} {fmtDate(ncc.measured)} · {Object.keys(ncc.points).length} {tr('vị trí', '箇所')}
                </span>
                <button type="button" className="btn btn-ghost ml-auto" onClick={() => setNcc(null)}>{tr('Bỏ file', '取消')}</button>
              </div>
              {nccPartMismatch && (
                <div className="banner banner-red mt-2">{tr(`Mã trong file (${ncc.part}) khác mã hàng của phiếu (${product?.code}).`, `ファイルの品番 (${ncc.part}) が検査票の品番 (${product?.code}) と異なります。`)}</div>
              )}
              {product && (
                <div className="mt-2" style={{ maxHeight: 220, overflow: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>{tr('Hạng mục', '項目')}</th>
                        <th>{tr('Spec bản vẽ', '図面規格')}</th>
                        <th className="num">n</th>
                        <th className="num">{tr('TB NCC', '仕入先平均')}</th>
                        <th className="num">Cpk NCC</th>
                      </tr>
                    </thead>
                    <tbody>
                      {product.items.filter((it) => it.kind === 'measure').map((it) => {
                        const vals = ncc.points[it.no] ?? [];
                        const st = statsOf(vals, it.lsl, it.usl);
                        return (
                          <tr key={it.key}>
                            <td className="numeric">{it.no}</td>
                            <td>{it.name}</td>
                            <td className="numeric">{it.spec}</td>
                            <td className="num numeric">{vals.length || '—'}</td>
                            <td className="num numeric">{fmtNum(st?.mean)}</td>
                            <td className={`num numeric ${st?.cpk != null && st.cpk < 1.33 ? 'val-warn' : ''}`}>{fmtNum(st?.cpk, 2)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="hint mt-1">
                    {tr(`Khớp ${nccMatch.length}/${product.items.filter((it) => it.kind === 'measure').length} hạng mục theo số vị trí bản vẽ.`, `図面位置で ${nccMatch.length}/${product.items.filter((it) => it.kind === 'measure').length} 項目一致。`)}
                  </div>
                </div>
              )}
            </div>
          )}
          {nccErr && <div className="banner banner-red mt-2">{nccErr}</div>}
        </div>
      )}

      {product && (
        <div className="hint mt-3 flex items-center gap-2 flex-wrap">
          <TypeChip type={product.type} />
          {split && hasVisual
            ? tr(`${product.items.filter((it) => it.kind === 'measure').length} hạng mục kích thước × ${dimCount} mẫu · ${product.items.filter((it) => it.kind === 'confirm').length} hạng mục ngoại quan × ${visualCount} mẫu`,
                `寸法 ${product.items.filter((it) => it.kind === 'measure').length} 項目 × ${dimCount} · 外観 ${product.items.filter((it) => it.kind === 'confirm').length} 項目 × ${visualCount}`)
            : `${product.items.length} ${tr('hạng mục', '項目')} × ${dimCount} ${tr('mẫu', 'サンプル')}`}
          {product.formNo && <> · {tr('Form', '様式')} {product.formNo}</>}
          {product.hasGuide && <span className="chip chip-cyan">{tr('Có hướng dẫn đo', '測定手順あり')}</span>}
          {product.drawing && <span className="chip chip-cyan">{tr('Có bản vẽ', '図面あり')}</span>}
          {product.templateCode && <span className="chip chip-cyan">{tr('Có file checksheet Excel', 'チェックシート Excel あり')}</span>}
        </div>
      )}

      <div className="flex justify-end gap-2 mt-5">
        <button type="button" className="btn btn-ghost" onClick={onClose}>{tr('Huỷ', 'キャンセル')}</button>
        <button type="button" className="btn btn-primary" disabled={!canCreate} onClick={submit}>
          {assignee === user?.username ? tr('Tạo & bắt đầu đo', '作成して測定開始') : tr('Tạo & giao phiếu', '作成して割当')}
        </button>
      </div>
    </ModalShell>
  );
}
