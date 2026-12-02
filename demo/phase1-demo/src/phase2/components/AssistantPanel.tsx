// Trợ lý AI của Phase 2 — nút nổi góc dưới phải mọi màn Phase 2, mở khung chat bên phải.
// Bản demo trả lời bằng kho câu trả lời mẫu (assistant.ts); gợi ý chủ đề theo màn đang mở.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { create } from 'zustand';
import { useAuthStore } from '@/store/auth';
import { FALLBACK, TOPICS, answerOf, type Topic } from '../assistant';
import { useTr, useIsJa } from '../i18n';

type Msg = { from: 'user' | 'bot'; text: string; topic?: Topic | null; fallback?: boolean };

/** Hội thoại giữ khi chuyển màn (mất khi F5), như Help Chat của c-QMS. */
const useChat = create<{ open: boolean; msgs: Msg[]; setOpen: (v: boolean) => void; push: (m: Msg) => void; reset: () => void }>((set) => ({
  open: false,
  msgs: [],
  setOpen: (open) => set({ open }),
  push: (m) => set((s) => ({ msgs: [...s.msgs, m] })),
  reset: () => set({ msgs: [] }),
}));

/** Chủ đề gợi ý theo màn đang mở. */
function suggestedFor(path: string): string[] {
  if (/^\/p2\/sheets\/\d+/.test(path)) return ['measure', 'approval', 'ncc', 'shipment', 'device'];
  if (path.startsWith('/p2/sheets')) return ['createSheet', 'sampling', 'approval', 'shipment'];
  if (path.startsWith('/p2/spc')) return ['cpk', 'specVsControl', 'spcAlert', 'ncc'];
  if (path.startsWith('/p2/products')) return ['checksheet', 'shipment', 'sampling', 'createSheet'];
  if (path.startsWith('/p2/aql')) return ['sampling', 'createSheet'];
  if (path.startsWith('/p2/devices')) return ['device', 'measure'];
  return ['createSheet', 'measure', 'spcAlert', 'shipment', 'cpk'];
}

/** **đậm** + xuống dòng. */
function rich(text: string): ReactNode {
  return text.split('\n').map((line, i) => (
    <div key={i} style={{ minHeight: line ? undefined : 6 }}>
      {line.split(/(\*\*[^*]+\*\*)/g).map((part, k) => (part.startsWith('**') ? <b key={k} style={{ color: 'var(--text)' }}>{part.slice(2, -2)}</b> : <span key={k}>{part}</span>))}
    </div>
  ));
}

export default function AssistantPanel() {
  const tr = useTr();
  const ja = useIsJa();
  const { pathname } = useLocation();
  const user = useAuthStore((s) => s.user);
  const { open, msgs, setOpen, push, reset } = useChat();
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const L = (pair: [string, string]) => (ja ? pair[1] : pair[0]);
  const suggested = suggestedFor(pathname).map((id) => TOPICS.find((t) => t.id === id)!).filter(Boolean);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs, typing]);

  const ask = (q: string, topic?: Topic) => {
    const question = q.trim();
    if (!question || typing) return;
    push({ from: 'user', text: question });
    setText('');
    setTyping(true);
    setTimeout(() => {
      const t = topic ?? answerOf(question);
      push(t ? { from: 'bot', text: L(t.answer), topic: t } : { from: 'bot', text: L(FALLBACK), fallback: true });
      setTyping(false);
    }, 650);
  };

  return (
    <>
      <button
        type="button"
        className="no-print"
        onClick={() => setOpen(!open)}
        title={tr('Trợ lý AI — hỏi cách dùng hệ thống, thuật ngữ QC', 'AI アシスタント — 使い方・QC 用語')}
        style={{
          position: 'fixed', right: 24, bottom: 24, zIndex: 90, display: open ? 'none' : 'inline-flex', alignItems: 'center', gap: 8,
          padding: '12px 18px', borderRadius: 999, border: '1px solid var(--accent)', background: 'linear-gradient(135deg, #0e7490, #0369a1)',
          color: '#fff', fontWeight: 700, fontSize: 14, boxShadow: '0 8px 28px rgba(56,189,248,0.35)', cursor: 'pointer',
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3l1.9 4.6L18.5 9l-4.6 1.9L12 15.5l-1.9-4.6L5.5 9l4.6-1.4z" /><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z" /></svg>
        {tr('Trợ lý AI', 'AI アシスタント')}
      </button>

      {open && (
        <aside
          className="no-print"
          style={{
            position: 'fixed', right: 16, bottom: 16, top: 90, width: 420, zIndex: 95, display: 'flex', flexDirection: 'column',
            background: 'linear-gradient(160deg, #0F1626, #131C30)', border: '1px solid rgba(56,189,248,0.35)', borderRadius: 14,
            boxShadow: '0 16px 48px rgba(0,0,0,0.55)', color: 'var(--text)', fontFamily: 'Inter, system-ui, sans-serif',
          }}
        >
          <header style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: 'linear-gradient(135deg, #0e7490, #0369a1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✦</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700 }}>{tr('Trợ lý Sinfonia QC', 'Sinfonia QC アシスタント')}</div>
              <div style={{ fontSize: 11.5, color: 'var(--success)' }}>● {tr('Sẵn sàng · chạy trong mạng nhà máy', '準備完了 · 工場ネットワーク内で稼働')}</div>
            </div>
            {msgs.length > 0 && <button type="button" onClick={reset} style={iconBtn} title={tr('Cuộc hội thoại mới', '新しい会話')}>↺</button>}
            <button type="button" onClick={() => setOpen(false)} style={iconBtn} title={tr('Đóng', '閉じる')}>✕</button>
          </header>

          <div style={{ flex: 1, overflow: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13.5, lineHeight: 1.55 }}>
            {msgs.length === 0 && (
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{tr(`Xin chào ${user?.fullName ?? ''}, mình có thể giúp gì?`, `${user?.fullName ?? ''} さん、何をお手伝いしましょうか？`)}</div>
                <div style={{ color: 'var(--muted)', marginTop: 4 }}>
                  {tr('Hỏi về quy trình kiểm tra, cách dùng màn này hoặc thuật ngữ QC (USL/UCL, Cp/Cpk, AQL…).', '検査手順、この画面の使い方、QC 用語 (USL/UCL、Cp/Cpk、AQL…) について質問できます。')}
                </div>
              </div>
            )}
            {msgs.map((m, i) =>
              m.from === 'user' ? (
                <div key={i} style={{ alignSelf: 'flex-end', maxWidth: '85%', background: 'rgba(56,189,248,0.16)', border: '1px solid rgba(56,189,248,0.35)', borderRadius: '12px 12px 2px 12px', padding: '8px 12px' }}>{m.text}</div>
              ) : (
                <div key={i} style={{ alignSelf: 'flex-start', maxWidth: '92%', background: 'rgba(148,163,184,0.08)', border: '1px solid var(--border)', borderRadius: '12px 12px 12px 2px', padding: '10px 12px', color: '#cbd5e1' }}>
                  {rich(m.text)}
                  {m.topic?.link && (
                    <Link to={m.topic.link.to} onClick={() => setOpen(false)} style={{ display: 'inline-block', marginTop: 8, color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}>
                      → {L(m.topic.link.label)}
                    </Link>
                  )}
                  {m.topic && <div style={{ fontSize: 11, color: 'var(--muted-2)', marginTop: 6 }}>{tr('Nguồn: Hướng dẫn thao tác Sinfonia QC (bản demo)', '出典: Sinfonia QC 操作ガイド (デモ)')}</div>}
                  {m.fallback && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {TOPICS.slice(0, 6).map((t) => <Chip key={t.id} onClick={() => ask(L(t.question), t)}>{L(t.title)}</Chip>)}
                    </div>
                  )}
                </div>
              ),
            )}
            {typing && <div style={{ color: 'var(--muted)', fontSize: 12.5 }}>{tr('Trợ lý đang soạn câu trả lời…', '回答を作成中…')}</div>}
            <div ref={endRef} />
          </div>

          <div style={{ padding: '10px 16px 0' }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', marginBottom: 6 }}>{tr('Gợi ý cho màn này', 'この画面の質問例')}</div>
            <div className="flex flex-wrap gap-1">
              {suggested.map((t) => <Chip key={t.id} onClick={() => ask(L(t.question), t)}>{L(t.question)}</Chip>)}
            </div>
          </div>
          <div style={{ padding: 16, display: 'flex', gap: 8 }}>
            <textarea
              value={text}
              rows={2}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  ask(text);
                }
              }}
              placeholder={tr('Nhập câu hỏi, vd: Phiếu có NG thì duyệt thế nào?', '質問を入力 (例: NG がある検査票の承認は？)')}
              style={{ flex: 1, resize: 'none', background: 'rgba(15,22,38,0.8)', border: '1px solid rgba(56,189,248,0.25)', borderRadius: 10, padding: '8px 12px', color: 'var(--text)', fontSize: 13.5, outline: 'none' }}
            />
            <button type="button" onClick={() => ask(text)} disabled={!text.trim() || typing} style={{ borderRadius: 10, border: 'none', padding: '0 16px', background: 'var(--accent)', color: '#0A0E1A', fontWeight: 700, cursor: 'pointer', opacity: !text.trim() || typing ? 0.4 : 1 }}>
              {tr('Gửi', '送信')}
            </button>
          </div>
          <div style={{ padding: '0 16px 12px', fontSize: 11, color: 'var(--muted-2)' }}>
            {tr('Bản demo dùng câu trả lời mẫu. Bản triển khai chạy AI local on-premise — câu hỏi và dữ liệu không ra khỏi nhà máy. Trợ lý chỉ hướng dẫn, không phán định chất lượng.', 'デモはサンプル回答。本番は社内設置 (オンプレミス) の AI — 質問・データは工場外に出ません。アシスタントは案内のみで品質判定はしません。')}
          </div>
        </aside>
      )}
    </>
  );
}

const iconBtn: React.CSSProperties = { width: 30, height: 30, borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--muted)', cursor: 'pointer' };

function Chip({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} style={{ border: '1px solid rgba(56,189,248,0.35)', background: 'rgba(56,189,248,0.07)', color: 'var(--accent)', borderRadius: 999, padding: '4px 10px', fontSize: 12, cursor: 'pointer', textAlign: 'left' }}>
      {children}
    </button>
  );
}
