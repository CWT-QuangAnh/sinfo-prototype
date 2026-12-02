import { Navigate, Route } from 'react-router-dom';
import HomePage from './pages/HomePage';
import SheetListPage from './pages/sheets/SheetListPage';
import MeasurePage from './pages/measure/MeasurePage';
import SpcPage from './pages/SpcPage';
import AqlPage from './pages/AqlPage';
import DevicesPage from './pages/DevicesPage';
import ProductListPage from './pages/products/ProductListPage';
import ProductDetailPage from './pages/products/ProductDetailPage';

/** Route Phase 2 (nằm trong ProtectedRoute của App). */
export const phase2Routes = (
  <>
    <Route path="/p2" element={<HomePage />} />
    <Route path="/p2/sheets" element={<SheetListPage />} />
    <Route path="/p2/sheets/:id" element={<MeasurePage />} />
    <Route path="/p2/spc" element={<SpcPage />} />
    <Route path="/p2/aql" element={<AqlPage />} />
    <Route path="/p2/devices" element={<DevicesPage />} />
    <Route path="/p2/products" element={<ProductListPage />} />
    <Route path="/p2/products/:id" element={<ProductDetailPage />} />
    {/* Tab "Checksheet Excel" cũ → nay nằm trong Mã hàng (như c-QMS). */}
    <Route path="/p2/forms" element={<Navigate to="/p2/products" replace />} />
  </>
);
