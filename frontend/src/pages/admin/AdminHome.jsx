import React, { useEffect, useState } from 'react';
import { getDashboardStats, getVendors } from '../../utils/api';
import { Package, Users, Bell, Activity } from 'lucide-react';

const AdminHome = () => {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [newVendors, setNewVendors] = useState([]);
  const [dismissed, setDismissed] = useState([]);

  useEffect(() => {
    getDashboardStats()
      .then(setStats)
      .catch(err => setError(err.message));
      
    getVendors().then(vendors => {
      const recent = vendors.filter(v => v.link_status === 'active' && v.joined_date && new Date() - new Date(v.joined_date) < 24 * 60 * 60 * 1000);
      setNewVendors(recent);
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
