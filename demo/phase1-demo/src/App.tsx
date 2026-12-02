import { Routes, Route, Navigate } from 'react-router-dom';
import { useBootstrapAuth } from './hooks/useBootstrapAuth';
import LoginPage from './pages/LoginPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';
import CustomersPage from './pages/master/CustomersPage';
import SuppliersPage from './pages/master/SuppliersPage';
import ComponentsPage from './pages/master/ComponentsPage';
import LinesPage from './pages/master/LinesPage';
import CategoriesPage from './pages/master/CategoriesPage';
import DefectTypesPage from './pages/master/DefectTypesPage';
import EmployeesPage from './pages/master/EmployeesPage';
import WallPage from './features/wall/WallPage';
import ShowcasePage from './pages/ShowcasePage';
import IqcOverviewPage from './pages/iqc/IqcOverviewPage';
import IqcDetailPage from './pages/iqc/IqcDetailPage';
import IqcInitialEvalPage from './pages/iqc/IqcInitialEvalPage';
import OqcOverviewPage from './pages/oqc/OqcOverviewPage';
import OqcDetailPage from './pages/oqc/OqcDetailPage';
import ClaimPage from './pages/claim/ClaimPage';
import BtclPage from './pages/btcl/BtclPage';
import MoldPage from './pages/mold/MoldPage';
import MoldUsageHistoryPage from './pages/mold/MoldUsageHistoryPage';
import IpqcOverviewPage from './pages/ipqc/IpqcOverviewPage';
import IpqcDetailPage from './pages/ipqc/IpqcDetailPage';
import PlanOverviewPage from './pages/plan/PlanOverviewPage';
import SettingsPage from './pages/settings/SettingsPage';
import { phase2Routes } from './phase2/routes';
import { Toaster } from './phase2/components/bits';

export default function App() {
  // Restore the in-memory session from the refresh cookie before rendering routes,
  // so a reload / direct URL doesn't bounce a still-valid session to /login.
  const ready = useBootstrapAuth();
  if (!ready) {
    return <div className="min-h-screen flex items-center justify-center text-slate-400">…</div>;
  }
  return (
    <>
    <Toaster />
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/change-password" element={<ChangePasswordPage />} />
      <Route element={<ProtectedRoute />}>
        {/* Index renders the full-screen wall directly (the dashboard sidebar shell is SP3).
            /wall stays as an explicit alias. */}
        <Route path="/" element={<WallPage />} />
        <Route path="/wall" element={<WallPage />} />
        {import.meta.env.DEV && <Route path="/showcase" element={<ShowcasePage />} />}
        {/* IQC pages are standalone full-dark screens (own top-nav) per mockup/detail-iqc.html,
            so they render OUTSIDE the light AppLayout — like the wall. */}
        <Route path="/iqc" element={<IqcOverviewPage />} />
        {/* /iqc/lots folds into the overview's `list` tab — redirect to keep old links alive. */}
        <Route path="/iqc/lots" element={<Navigate to="/iqc" replace />} />
        <Route path="/iqc/phieu/:id" element={<IqcDetailPage />} />
        <Route path="/iqc/danh-gia-ban-dau/:id" element={<IqcInitialEvalPage />} />
        {/* OQC pages are standalone full-dark like IQC (own top-nav), so they render OUTSIDE AppLayout.
            /oqc is the "Chi tiết OQC" overview (list + SPC + feed tabs); the phiếu is its leaf. */}
        <Route path="/oqc" element={<OqcOverviewPage />} />
        <Route path="/oqc/phieu/:id" element={<OqcDetailPage />} />
        {/* /claim is the "Chi tiết Khiếu nại khách hàng" detail page — standalone full-dark
            like IQC/OQC (own top-nav), so it renders OUTSIDE the light AppLayout. */}
        <Route path="/claim" element={<ClaimPage />} />
        {/* /btcl is the "Chi tiết BTCL & TTCL" detail page — standalone full-dark like
            IQC/OQC/claim (own top-nav), so it renders OUTSIDE the light AppLayout. */}
        <Route path="/btcl" element={<BtclPage />} />
        {/* /mold is the "Chi tiết Tuổi thọ khuôn" detail page — standalone full-dark like
            IQC/OQC/claim (own top-nav), so it renders OUTSIDE the light AppLayout. */}
        <Route path="/mold" element={<MoldPage />} />
        <Route path="/mold/retired/:id/history" element={<MoldUsageHistoryPage />} />
        {/* /ipqc is the In-Process QC vertical — standalone full-dark like IQC/OQC/claim. */}
        <Route path="/ipqc" element={<IpqcOverviewPage />} />
        <Route path="/ipqc/phieu/:id" element={<IpqcDetailPage />} />
        {/* /plan is the "Chi tiết Số lô đo theo kế hoạch" (Block 06) detail page — standalone
            full-dark like IQC/OQC (own top-nav), so it renders OUTSIDE the light AppLayout. */}
        <Route path="/plan" element={<PlanOverviewPage />} />
        {/* /settings is the standalone full-dark Settings screen (own top-nav) per
            mockup/settings.html, so it renders OUTSIDE the light AppLayout like the detail pages. */}
        <Route path="/settings" element={<SettingsPage />} />
        {/* BẢN DEMO — Phase 2 (đo kiểm, SPC, phê duyệt…) cùng giao diện + dữ liệu mock với Phase 1. */}
        {phase2Routes}
        <Route element={<AppLayout />}>
          <Route path="/master/customers" element={<CustomersPage />} />
          <Route path="/master/suppliers" element={<SuppliersPage />} />
          <Route path="/master/components" element={<ComponentsPage />} />
          <Route path="/master/lines" element={<LinesPage />} />
          <Route path="/master/categories" element={<CategoriesPage />} />
          <Route path="/master/defect-types" element={<DefectTypesPage />} />
          <Route path="/master/employees" element={<EmployeesPage />} />
          {/* Placeholder routes for SP2-6 — add later */}
        </Route>
      </Route>
    </Routes>
    </>
  );
}
