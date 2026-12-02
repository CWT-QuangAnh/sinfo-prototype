// ─── Dữ liệu mẫu — người dùng demo đang đăng nhập ─────────────────────────────
//
// Dùng cho trường updatedBy / uploadedBy (backend ghi username từ JWT). Đọc cùng khoá sessionStorage
// mà handlers/auth.ts ghi khi đăng nhập; không có phiên → mặc định "qc".

import { DEMO_USERS } from '../handlers/auth';

const SESSION_KEY = 'p1demo.session';

export function demoUsername(): string {
  try {
    const name = sessionStorage.getItem(SESSION_KEY);
    return name && DEMO_USERS[name] ? name : 'qc';
  } catch {
    return 'qc';
  }
}
