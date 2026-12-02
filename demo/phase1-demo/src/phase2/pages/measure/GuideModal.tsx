import ModalShell from '@/components/common/ModalShell';
import { displayName } from '../../store';
import { guideOf, useMedia } from '../../media';
import type { P2Item, P2Product } from '../../types';
import { fmtDateTime } from '../../components/bits';
import { useTr } from '../../i18n';

/** Có hướng dẫn đo cho hạng mục không (file thật của khách hoặc thêm trên màn Mã hàng). */
export function useHasGuide() {
  const media = useMedia();
  return (p: P2Product, it: P2Item) => !!guideOf(p, it, media);
}

export default function GuideModal({ product, item, onClose }: { product: P2Product; item: P2Item; onClose: () => void }) {
  const tr = useTr();
  const media = useMedia();
  const g = guideOf(product, item, media);
  return (
    <ModalShell onClose={onClose} labelledBy="p2-guide-title" maxWidth={900}>
      <div className="flex items-start justify-between gap-4 mb-3">
        <div>
          <h2 id="p2-guide-title" className="text-lg font-bold" style={{ color: 'var(--accent-2)' }}>
            {tr('Hướng dẫn đo', '測定手順')} · #{item.no} {item.name}
          </h2>
          <div className="hint">{product.code} · {item.spec}</div>
        </div>
        <button type="button" className="btn btn-ghost" onClick={onClose}>{tr('Đóng', '閉じる')}</button>
      </div>
      {!g ? (
        <div className="empty-state">
          {tr('Chưa có hướng dẫn đo cho hạng mục này. Thêm ở màn Mã hàng → tab Bản vẽ & hướng dẫn đo.', 'この項目の測定手順はまだありません。品番 → 図面・測定手順 タブで追加できます。')}
        </div>
      ) : (
        <>
          <dl className="kv-grid" style={{ marginTop: 0 }}>
            <div><dt>{tr('Dụng cụ', '測定具')}</dt><dd className="numeric">{g.tool || '—'}</dd></div>
            {g.size && <div><dt>{tr('Kích thước', '寸法')}</dt><dd className="numeric">{g.size}</dd></div>}
            <div><dt>{tr('Điều kiện đo', '測定条件')}</dt><dd>{g.condition || '—'}</dd></div>
            <div>
              <dt>{tr('Nguồn', '出典')}</dt>
              <dd>{g.source === 'file' ? `${tr('File SMTV', 'SMTV ファイル')} ${g.formCode ?? ''}` : `${displayName(g.by ?? '')} · ${fmtDateTime(g.at)}`}</dd>
            </div>
          </dl>
          {g.note && <p className="mt-3" style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{g.note}</p>}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">
            {g.images.map((img, i) => (
              <a key={i} href={img.src} target="_blank" rel="noreferrer" className="card" style={{ padding: 8, marginBottom: 0, background: '#fff' }}>
                <img src={img.src} alt="" style={{ width: '100%', height: 220, objectFit: 'contain' }} />
              </a>
            ))}
          </div>
        </>
      )}
    </ModalShell>
  );
}
