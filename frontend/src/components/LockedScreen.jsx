import React, { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { Link } from 'react-router-dom';

const LockedScreen = () => {
  const { user } = useContext(AuthContext);

  if (!user) return null;

  const isVendor = user.role === 'VENDOR';
  const isSupermarketAdmin = user.role === 'SUPERMARKET_ADMIN';
  const isSupermarketStaff = user.role === 'SUPERMARKET_STAFF';

  let title = '';
  let message = '';
  let expiryDateStr = '';
  let showRenewButton = false;

  if (isVendor) {
    title = 'Your StockSync access has expired';
    expiryDateStr = user.vendor_license_expires_at 
      ? new Date(user.vendor_license_expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) 
      : 'recently';
    message = `Your license expired on ${expiryDateStr}. Renew now to restore access to your supermarkets, products, and stock alerts.`;
    showRenewButton = true;
  } else if (isSupermarketAdmin) {
    title = 'Your StockSync subscription has expired';
    expiryDateStr = user.tenant_license_expires_at 
      ? new Date(user.tenant_license_expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) 
      : 'recently';
    message = `Your license expired on ${expiryDateStr}. Renew now to restore full access to your dashboard, products, vendors, and stock alerts.`;
    showRenewButton = true;
  } else if (isSupermarketStaff) {
    title = "This supermarket's StockSync access has expired";
    message = "Please contact your supermarket admin to renew the subscription. You will regain access once this is resolved.";
    showRenewButton = false;
  } else {
    // Should not hit this, but fallback
    title = "Access Restricted";
    message = "Your access to this system is restricted.";
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', padding: '2rem', textAlign: 'center' }}>
      <div style={{ background: 'white', padding: '3rem', borderRadius: '12px', boxShadow: '0 4px 6px rgba(0,0,0,0.05)', maxWidth: '500px', width: '100%' }}>
        <div style={{ color: '#dc2626', marginBottom: '1rem' }}>
          <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
          </svg>
        </div>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--text)', marginBottom: '1rem' }}>{title}</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', lineHeight: '1.6' }}>{message}</p>
        
        {showRenewButton && (
          <Link to="/dashboard/billing" style={{ display: 'inline-block', padding: '0.75rem 1.5rem', background: '#5c3b8a', color: 'white', textDecoration: 'none', borderRadius: '6px', fontWeight: '500', marginBottom: '1rem' }}>
            Renew Now
          </Link>
        )}
        
        <div style={{ marginTop: '2rem', fontSize: '0.85rem', color: 'var(--text-light)' }}>
          Need help? Contact <a href="mailto:admin@visibbu.com" style={{ color: 'var(--primary)' }}>admin@visibbu.com</a>
        </div>
      </div>
    </div>
  );
};

export default LockedScreen;
