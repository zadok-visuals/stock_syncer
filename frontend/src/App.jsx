import React, { useContext } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, AuthContext } from './context/AuthContext';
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
import CookieBanner from './components/CookieBanner';

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user } = useContext(AuthContext);
  if (!user) return <Navigate to="/login" />;
  if (allowedRoles && !allowedRoles.includes(user.role)) return <Navigate to="/dashboard" />;
  return children;
};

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
      </Routes>
    );
  }

  if (user.role === 'SUPERMARKET_STAFF') {
    return (
      <Routes>
        <Route path="/" element={<StockUpdate />} />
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
  const { user } = useContext(AuthContext);

  if (!user) {
    return (
      <>
        <CookieBanner />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/superadmin-setup" element={<SuperAdminSetup />} />
          <Route path="/accept-invite" element={<AcceptInvite />} />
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
        
        {/* We add public routes here just in case a logged-in user hits them directly */}
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/terms-of-service" element={<TermsOfService />} />
        <Route path="/contact" element={<Contact />} />
        
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </>
  );
}

export default App;
