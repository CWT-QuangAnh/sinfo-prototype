import { ReactNode } from 'react';
import './auth.css';

/**
 * Full-screen auth backdrop shared by LoginPage and ChangePasswordPage — a 1:1 port of the
 * mockup/login.html chrome: blurred Sinfonia-Vietnam factory photo, dark vignette overlay, and
 * the centred SINFONIA / DASHBOARD QC brand mark. Auth routes render outside AppLayout, so this
 * owns the whole viewport; it unmounts on navigation to the dashboard, removing the backdrop.
 */
export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-screen">
      <div className="bg-photo" />
      <div className="bg-overlay" />
      <div className="brand">
        <div className="brand-eyebrow">SINFONIA</div>
        <div className="brand-title">DASHBOARD QC</div>
      </div>
      {children}
    </div>
  );
}
