// ─── Phase 2 — song ngữ VI / JP ──────────────────────────────────────────────
// Chữ Phase 2 viết cặp Việt / Nhật ngay tại chỗ dùng: tr('Phiếu kiểm tra', '検査票'). Ngôn ngữ theo nút VI / JP
// của Phase 1 (i18next, localStorage "smtv.lang").

import { useTranslation } from 'react-i18next';

export type Tr = (vi: string, ja: string) => string;

export function useTr(): Tr {
  const { i18n } = useTranslation();
  const ja = i18n.language === 'ja';
  return (vi, ja_text) => (ja ? ja_text : vi);
}

export const useIsJa = () => useTranslation().i18n.language === 'ja';
