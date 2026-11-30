import { useContext } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthContext } from './context/AuthContext';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';

// Admin Pages
import AdminHome from './pages/admin/AdminHome';
import ProductManagement from './pages/admin/ProductManagement';
import VendorManagement from './pages/admin/VendorManagement';
import StaffManagement from './pages/admin/StaffManagement';
import AlertCentre from './pages/admin/AlertCentre';
import AdminBilling from './pages/admin/AdminBilling';
import ProductMatching from './pages/admin/ProductMatching';

// Staff Pages
import StockUpdate from './pages/staff/StockUpdate';
import ScanToPrint from './pages/staff/ScanToPrint';
import POS from './pages/staff/POS';
import POSSalesHistory from './pages/staff/POSSalesHistory';

// Vendor Pages
import VendorHome from './pages/vendor/VendorHome';
import VendorStock from './pages/vendor/VendorStock';
import VendorAlerts from './pages/vendor/VendorAlerts';
import VendorBilling from './pages/vendor/VendorBilling';

// Super Admin Pages
import SuperAdminHome from './pages/superadmin/SuperAdminHome';
import SuperAdminSetup from './pages/SuperAdminSetup';
import SuperAdminBilling from './pages/superadmin/SuperAdminBilling';

import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsOfService from './pages/TermsOfService';
import Contact from './pages/Contact';
import AcceptInvite from './pages/AcceptInvite';
import Unauthorized from './pages/Unauthorized';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Unsubscribe from './pages/Unsubscribe';
import CookieBanner from './components/CookieBanner';
import ProtectedRoute from './components/ProtectedRoute';

const DashboardRouter = () => {
  const { user } = useContext(AuthContext);
  if (!user) return null;

  if (user.role === 'SUPERMARKET_ADMIN') {
    return (
      <Routes>
        <Route path="/" element={<AdminHome />} />
        <Route path="products" element={<ProductManagement />} />
        <Route path="vendors" element={<VendorManagement />} />
        <Route path="staff" element={<StaffManagement />} />
        <Route path="alerts" element={<AlertCentre />} />
        <Route path="billing" element={<AdminBilling />} />
        <Route path="product-matching" element={<ProductMatching />} />
        <Route path="print-labels" element={<ScanToPrint />} />
      </Routes>
    );
  }

  if (user.role === 'SUPERMARKET_STAFF') {
    return (
      <Routes>
        <Route path="/" element={<StockUpdate />} />
        <Route path="print-labels" element={<ScanToPrint />} />
      </Routes>
    );
  }

  if (user.role === 'VENDOR') {
    return (
      <Routes>
        <Route path="/" element={<VendorHome />} />
        <Route path="stock" element={<VendorStock />} />
        <Route path="alerts" element={<VendorAlerts />} />
        <Route path="billing" element={<VendorBilling />} />
      </Routes>
    );
  }

  if (user.role === 'SUPER_ADMIN') {
    return (
      <Routes>
        <Route path="/" element={<SuperAdminHome />} />
        <Route path="billing" element={<SuperAdminBilling />} />
      </Routes>
    );
  }

  return <p>Dashboard for your role is not yet implemented.</p>;
};

function App() {
  const { user, loading } = useContext(AuthContext);

  // While the session is being restored from the stored token, `user` is still
  // null. Rendering the unauthenticated tree here used to redirect to /login
  // and then, once the profile resolved, bounce to /dashboard — so every
  // refresh flashed the login page and lost the page you were on.
  if (loading) {
    return (
      <div className="app-loading">
        <div className="app-loading-spinner" />
        <span>Loading…</span>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <CookieBanner />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/superadmin-setup" element={<SuperAdminSetup />} />
          <Route path="/accept-invite" element={<AcceptInvite />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/unsubscribe" element={<Unsubscribe />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/terms-of-service" element={<TermsOfService />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </>
    );
  }

  return (
    <>
      <CookieBanner />
      <Routes>
        <Route 
          path="/dashboard/*" 
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        >
            <Route path="*" element={<DashboardRouter />} />
        </Route>

        {/* The till sits outside /dashboard so its URLs read as the spec
            describes them, but it renders inside the same Dashboard shell —
            sidebar, header and the subscription lock all still apply. */}
        <Route
          path="/staff/pos"
          element={
            <ProtectedRoute allowedRoles={['SUPERMARKET_STAFF', 'SUPERMARKET_ADMIN']}>
              <Dashboard />
            </ProtectedRoute>
          }
        >
            <Route index element={<POS />} />
            <Route path="history" element={<POSSalesHistory />} />
        </Route>
        
        {/* We add public routes here just in case a logged-in user hits them directly */}
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/terms-of-service" element={<TermsOfService />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/unauthorized" element={<Unauthorized />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/unsubscribe" element={<Unsubscribe />} />

        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </>
  );
}

export default App;
