// Tab "Bản vẽ & hướng dẫn đo" của mã hàng:
//   - Bản vẽ: xem, tải lên / thay (ảnh), chế độ "Đặt balloon" (chọn hạng mục → bấm lên bản vẽ), gỡ balloon.
//   - Hướng dẫn đo theo hạng mục: xem, thêm / sửa (dụng cụ, điều kiện, ghi chú, ảnh cách gá / đo).
// Sửa: Manager / Admin. Màn đo đọc lại đúng bản vẽ, balloon, hướng dẫn này.

import { useRef, useState, type MouseEvent } from 'react';
import ModalShell from '@/components/common/ModalShell';
import { useAuthStore } from '@/store/auth';
import { drawingOf, guideOf, markerOf, readAsDataUrl, useMedia } from '../../media';
import { displayName, roleOf } from '../../store';
import { fmtDateTime, toast } from '../../components/bits';
import GuideModal from '../measure/GuideModal';
import { useTr } from '../../i18n';
import type { P2Item, P2Product } from '../../types';

export default function DrawingGuidePanel({ product }: { product: P2Product }) {
  const tr = useTr();
  const role = roleOf(useAuthStore((s) => s.user));
  const canEdit = role === 'admin' || role === 'manager';
  const media = useMedia();
  const { setDrawing, setMarker } = media;
  const drawing = drawingOf(product, media);
  const [sel, setSel] = useState<string | null>(product.items[0]?.key ?? null);
  const [placing, setPlacing] = useState(false);
  const [viewGuide, setViewGuide] = useState<P2Item | null>(null);
  const [editGuide, setEditGuide] = useState<P2Item | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const item = product.items.find((it) => it.key === sel) ?? null;
  const placed = product.items.filter((it) => markerOf(product, it, media)).length;
  const guided = product.items.filter((it) => guideOf(product, it, media)).length;

  const upload = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast(tr('Chọn file ảnh (PNG / JPG). File PDF: xuất trang bản vẽ ra ảnh rồi tải lên.', '画像 (PNG / JPG) を選択。PDF は図面ページを画像に変換してください。'), true);
      return;
    }
    setDrawing(product.id, { src: await readAsDataUrl(file), name: file.name });
    setPlacing(true);
    toast(tr('Đã tải bản vẽ — chọn hạng mục rồi bấm lên bản vẽ để đặt balloon', '図面を登録 — 項目を選び図面をクリックしてバルーンを配置'));
    if (fileRef.current) fileRef.current.value = '';
  };

  const onDrawingClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!placing || !item || !canEdit) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * 1000) / 10;
    const y = Math.round(((e.clientY - r.top) / r.height) * 1000) / 10;
    setMarker(product.id, item.key, { x, y });
    // Tự chuyển sang hạng mục kế tiếp chưa có balloon.
    const idx = product.items.findIndex((it) => it.key === item.key);
    const next = product.items.slice(idx + 1).find((it) => !markerOf(product, it, media) && it.key !== item.key);
    if (next) setSel(next.key);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_400px] gap-4">
      <div className="panel p-3" style={{ minWidth: 0 }}>
        <div className="flex items-center gap-2 mb-2 flex-wrap px-1">
          <span className="section-label">{tr('Bản vẽ', '図面')}</span>
          {drawing && <span className="hint">{drawing.name}{drawing.by && ` · ${displayName(drawing.by)} ${fmtDateTime(drawing.at)}`}</span>}
          {canEdit && (
            <div className="ml-auto flex gap-2">
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
              <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}>{drawing ? tr('Thay bản vẽ', '図面を差替') : tr('Tải bản vẽ lên', '図面を登録')}</button>
              {drawing && (
                <button type="button" className={`btn ${placing ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setPlacing(!placing)}>
                  {placing ? tr('Xong đặt balloon', 'バルーン配置を終了') : tr('Đặt balloon', 'バルーン配置')}
                </button>
              )}
            </div>
          )}
        </div>
        {placing && item && (
          <div className="banner banner-info">
            {tr(`Bấm lên bản vẽ để đặt balloon #${item.no} ${item.name}`, `図面をクリックして #${item.no} ${item.name} のバルーンを配置`)}
          </div>
        )}
        {drawing ? (
          <div
            onClick={onDrawingClick}
            style={{ position: 'relative', background: '#fff', borderRadius: 8, overflow: 'hidden', cursor: placing ? 'crosshair' : 'default' }}
          >
            <img src={drawing.src} alt="" style={{ width: '100%', display: 'block', pointerEvents: 'none' }} />
            {product.items.map((it) => {
              const m = markerOf(product, it, media);
              if (!m) return null;
              const on = it.key === sel;
              return (
                <button
                  key={it.key}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSel(it.key);
                  }}
                  title={`#${it.no} ${it.name}`}
                  style={{
                    position: 'absolute', left: `${m.x}%`, top: `${m.y}%`, transform: 'translate(-50%,-50%)',
                    minWidth: 22, height: 22, padding: '0 4px', borderRadius: 11, fontSize: 11, fontWeight: 700, cursor: 'pointer',
                    border: '1px solid #0369a1', color: on ? '#fff' : '#0369a1', background: on ? '#0284c7' : 'rgba(255,255,255,0.92)',
                    boxShadow: on ? '0 0 0 3px rgba(2,132,199,0.35)' : 'none',
                  }}
                >
                  {it.no}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="dropzone" style={{ padding: '80px 20px' }} onClick={() => canEdit && fileRef.current?.click()} role={canEdit ? 'button' : undefined}>
            {canEdit
              ? tr('Chưa có bản vẽ. Bấm để tải ảnh bản vẽ lên (PNG / JPG), rồi đặt balloon cho từng hạng mục.', '図面なし。クリックして図面画像 (PNG / JPG) を登録し、各項目にバルーンを配置。')
              : tr('Chưa có bản vẽ cho mã này.', 'この品番の図面はありません。')}
          </div>
        )}
      </div>

      <div className="panel p-4">
        <div className="flex items-center gap-2 mb-2">
          <span className="section-label">{tr('Hạng mục', '項目')}</span>
          <span className="hint ml-auto">{tr(`balloon ${placed}/${product.items.length} · hướng dẫn ${guided}/${product.items.length}`, `バルーン ${placed}/${product.items.length} · 手順 ${guided}/${product.items.length}`)}</span>
        </div>
        <div style={{ maxHeight: 'calc(100vh - 330px)', overflow: 'auto' }}>
          {product.items.map((it) => {
            const m = markerOf(product, it, media);
            const g = guideOf(product, it, media);
            const on = it.key === sel;
            return (
              <div
                key={it.key}
                onClick={() => setSel(it.key)}
                style={{ padding: '8px 10px', borderRadius: 8, marginBottom: 4, cursor: 'pointer', border: `1px solid ${on ? 'var(--accent)' : 'transparent'}`, background: on ? 'rgba(56,189,248,0.08)' : 'transparent' }}
              >
                <div className="flex items-center gap-2">
                  <span className="numeric" style={{ color: 'var(--accent)', fontWeight: 700 }}>#{it.no}</span>
                  <span style={{ fontSize: 13, flex: 1 }}>{it.name}</span>
                  {m ? <span className="chip chip-cyan" title={tr('Đã có balloon', 'バルーンあり')}>●</span> : <span className="chip chip-gray" title={tr('Chưa có balloon', 'バルーンなし')}>○</span>}
                </div>
                <div className="hint numeric">{it.spec}</div>
                <div className="flex gap-3 mt-1" style={{ fontSize: 12 }}>
                  {g ? (
                    <button type="button" className="link" onClick={(e) => { e.stopPropagation(); setViewGuide(it); }}>
                      📘 {tr(`Hướng dẫn đo (${g.images.length} ảnh)`, `測定手順 (${g.images.length} 枚)`)}
                    </button>
                  ) : (
                    <span className="muted">{tr('Chưa có hướng dẫn đo', '測定手順なし')}</span>
                  )}
                  {canEdit && (
                    <button type="button" className="link" onClick={(e) => { e.stopPropagation(); setEditGuide(it); }}>
                      {g ? tr('Sửa hướng dẫn', '手順を編集') : tr('+ Thêm hướng dẫn', '+ 手順を追加')}
                    </button>
                  )}
                  {canEdit && m && (
                    <button type="button" className="link" style={{ color: 'var(--muted)' }} onClick={(e) => { e.stopPropagation(); setMarker(product.id, it.key, null); }}>
                      {tr('Gỡ balloon', 'バルーン解除')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {viewGuide && <GuideModal product={product} item={viewGuide} onClose={() => setViewGuide(null)} />}
      {editGuide && <GuideEditModal product={product} item={editGuide} onClose={() => setEditGuide(null)} />}
    </div>
  );
}

function GuideEditModal({ product, item, onClose }: { product: P2Product; item: P2Item; onClose: () => void }) {
  const tr = useTr();
  const media = useMedia();
  const cur = guideOf(product, item, media);
  const [tool, setTool] = useState(cur?.tool ?? item.tool ?? '');
  const [condition, setCondition] = useState(cur?.condition ?? '23 ± 2 °C ; 55 ± 5 %');
  const [note, setNote] = useState(cur?.note ?? '');
  const [images, setImages] = useState<{ src: string }[]>(cur?.images ?? []);
  const fileRef = useRef<HTMLInputElement>(null);

  const add = async (files: FileList | null) => {
    if (!files) return;
    const list = await Promise.all(Array.from(files).filter((f) => f.type.startsWith('image/')).map(async (f) => ({ src: await readAsDataUrl(f) })));
    setImages((x) => [...x, ...list]);
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <ModalShell onClose={onClose} labelledBy="p2-guide-edit" maxWidth={820}>
      <h2 id="p2-guide-edit" className="text-lg font-bold mb-1" style={{ color: 'var(--accent-2)' }}>
        {cur ? tr('Sửa hướng dẫn đo', '測定手順を編集') : tr('Thêm hướng dẫn đo', '測定手順を追加')} · #{item.no} {item.name}
      </h2>
      <div className="hint mb-3">{product.code} · {item.spec}</div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="field">
          <span>{tr('Dụng cụ', '測定具')}</span>
          <input className="input" value={tool} onChange={(e) => setTool(e.target.value)} placeholder={tr('Thước cặp, panme, pin gauge…', 'ノギス・マイクロメータ・ピンゲージ…')} />
        </label>
        <label className="field">
          <span>{tr('Điều kiện đo', '測定条件')}</span>
          <input className="input" value={condition} onChange={(e) => setCondition(e.target.value)} />
        </label>
        <label className="field md:col-span-2">
          <span>{tr('Cách đo / lưu ý', '測定方法 / 注意')}</span>
          <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('Vd: gá chi tiết lên khối V, đo 3 điểm cách đều, lấy giá trị nhỏ nhất…', '例: V ブロックに置き、等間隔 3 点を測定し最小値を採用…')} />
        </label>
      </div>
      <div className="section-label mt-4 mb-2">{tr('Ảnh cách gá / đo', '段取り・測定写真')}</div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {images.map((img, i) => (
          <div key={i} style={{ position: 'relative', background: '#fff', borderRadius: 8, padding: 4 }}>
            <img src={img.src} alt="" style={{ width: '100%', height: 110, objectFit: 'contain' }} />
            <button type="button" className="act-btn" style={{ position: 'absolute', top: 4, right: 4, width: 24, height: 24, background: 'rgba(15,22,38,0.8)' }} onClick={() => setImages(images.filter((_, k) => k !== i))} title={tr('Bỏ ảnh', '削除')}>✕</button>
          </div>
        ))}
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => add(e.target.files)} />
        <div className="dropzone" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 118 }} onClick={() => fileRef.current?.click()} role="button">
          + {tr('Thêm ảnh', '写真を追加')}
        </div>
      </div>
      <div className="flex justify-end gap-2 mt-5">
        <button type="button" className="btn btn-ghost" onClick={onClose}>{tr('Huỷ', 'キャンセル')}</button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!tool.trim() && !note.trim() && images.length === 0}
          onClick={() => {
            media.setGuide(product.id, item.key, { tool: tool.trim(), condition: condition.trim(), note: note.trim(), images, size: cur?.size, formCode: cur?.formCode });
            toast(tr('Đã lưu hướng dẫn đo', '測定手順を保存しました'));
            onClose();
          }}
        >
          {tr('Lưu', '保存')}
        </button>
      </div>
    </ModalShell>
  );
}
