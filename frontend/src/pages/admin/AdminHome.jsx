import React, { useEffect, useState } from 'react';
import { getDashboardStats, getVendors, getProducts } from '../../utils/api';
import { Package, Users, Bell, Activity, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const AdminHome = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [newVendors, setNewVendors] = useState([]);
  const [dismissed, setDismissed] = useState([]);
  const [unmatchedCount, setUnmatchedCount] = useState(0);
  const [unmatchedBannerDismissed, setUnmatchedBannerDismissed] = useState(false);

  useEffect(() => {
    getDashboardStats()
      .then(setStats)
      .catch(err => setError(err.message));
      
    getVendors().then(vendors => {
      const recent = vendors.filter(v => v.link_status === 'active' && v.joined_date && new Date() - new Date(v.joined_date) < 24 * 60 * 60 * 1000);
      setNewVendors(recent);
    }).catch(console.error);

    getProducts().then(prods => {
      const unmatched = prods.filter(p => !p.vendors || p.vendors.length === 0);
      setUnmatchedCount(unmatched.length);
    }).catch(console.error);
  }, []);

  if (error) return <p style={{ color: 'red' }}>{error}</p>;
  if (!stats) return <p>Loading stats...</p>;

  return (
    <div>
      {newVendors.filter(v => !dismissed.includes(v.vendor_id)).map(v => (
        <div key={v.vendor_id} style={{ background: '#dcfce7', color: '#166534', padding: '1rem', borderRadius: '8px', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid #bbf7d0' }}>
          <span><strong>{v.company_name}</strong> has joined and is now active</span>
          <button style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#166534', fontSize: '1.2rem' }} onClick={() => setDismissed([...dismissed, v.vendor_id])}>&times;</button>
        </div>
      ))}
      
      <h1>Dashboard Home</h1>

      {/* Unmatched products banner */}
      {!unmatchedBannerDismissed && unmatchedCount > 0 && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #fffbeb, #fef3c7)',
          border: '1px solid #fcd34d',
          borderRadius: '12px',
          padding: '14px 18px',
          marginBottom: '1.5rem',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#92400e' }}>
            <AlertTriangle size={20} style={{ flexShrink: 0 }} />
            <span style={{ fontWeight: 500 }}>
              <strong>{unmatchedCount} product{unmatchedCount > 1 ? 's' : ''}</strong> still need{unmatchedCount === 1 ? 's' : ''} a vendor assigned.
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              onClick={() => navigate('/dashboard/product-matching')}
              style={{
                background: '#f59e0b',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                padding: '7px 16px',
                fontWeight: 600,
                fontSize: '0.875rem',
                cursor: 'pointer',
              }}
            >
              Finish matching
            </button>
            <button
              onClick={() => setUnmatchedBannerDismissed(true)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#92400e', fontSize: '1.2rem', lineHeight: 1 }}
            >
              &times;
            </button>
          </div>
        </div>
      )}
      
      <div className="grid-cards">
        <div className="modern-stat-card">
          <div className="modern-stat-card-top">
            <div className="modern-stat-icon-wrapper" style={{ background: '#EDE9FE', color: '#7C3AED' }}>
              <Package size={20} />
            </div>
            <span className="modern-stat-label">Total Products</span>
          </div>
          <p className="modern-stat-value">{stats.totalProducts}</p>
        </div>
        
        <div className="modern-stat-card">
          <div className="modern-stat-card-top">
            <div className="modern-stat-icon-wrapper" style={{ background: '#FEE2E2', color: '#DC2626' }}>
              <Bell size={20} />
            </div>
            <span className="modern-stat-label">Active Alerts</span>
          </div>
          <p className="modern-stat-value">{stats.activeAlerts}</p>
        </div>
        
        <div className="modern-stat-card">
          <div className="modern-stat-card-top">
            <div className="modern-stat-icon-wrapper" style={{ background: '#DBEAFE', color: '#2563EB' }}>
              <Users size={20} />
            </div>
            <span className="modern-stat-label">Connected Vendors</span>
          </div>
          <p className="modern-stat-value">{stats.totalVendors}</p>
        </div>
      </div>

      <h2 className="section-heading" style={{ margin: 0, marginBottom: '16px' }}>Overall Stock Health</h2>
      <div className="grid-cards">
        <div className="health-card">
          <div className="health-card-header">
            <span className="health-card-dot" style={{ background: '#16A34A' }}></span>
            <span className="health-card-label" style={{ color: '#16A34A' }}>OK</span>
          </div>
          <p className="health-card-value">{stats.stockHealth.OK || 0}</p>
        </div>

        <div className="health-card">
          <div className="health-card-header">
            <span className="health-card-dot" style={{ background: '#D97706' }}></span>
            <span className="health-card-label" style={{ color: '#D97706' }}>Low Stock</span>
          </div>
          <p className="health-card-value">{stats.stockHealth.Low || 0}</p>
        </div>

        <div className="health-card">
          <div className="health-card-header">
            <span className="health-card-dot" style={{ background: '#EA580C' }}></span>
            <span className="health-card-label" style={{ color: '#EA580C' }}>Critical</span>
          </div>
          <p className="health-card-value">{stats.stockHealth.Critical || 0}</p>
        </div>

        <div className="health-card">
          <div className="health-card-header">
            <span className="health-card-dot" style={{ background: '#DC2626' }}></span>
            <span className="health-card-label" style={{ color: '#DC2626' }}>Out of Stock</span>
          </div>
          <p className="health-card-value">{stats.stockHealth['Out of Stock'] || 0}</p>
        </div>
      </div>
    </div>
  );
};

export default AdminHome;
