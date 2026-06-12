import React, { useEffect, useState } from 'react';
import { getDashboardStats } from '../../utils/api';
import { Package, Users, Bell, Activity } from 'lucide-react';

const AdminHome = () => {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getDashboardStats()
      .then(setStats)
      .catch(err => setError(err.message));
  }, []);

  if (error) return <p style={{ color: 'red' }}>{error}</p>;
  if (!stats) return <p>Loading stats...</p>;

  return (
    <div>
      <h1>Dashboard Home</h1>
      
      <div className="grid-cards">
        <div className="modern-stat-card" style={{ borderBottom: '4px solid #7C3AED' }}>
          <div className="modern-stat-card-top">
            <div className="modern-stat-icon-wrapper" style={{ background: '#EDE9FE', color: '#7C3AED' }}>
              <Package size={20} />
            </div>
            <span className="modern-stat-label">Total Products</span>
          </div>
          <p className="modern-stat-value">{stats.totalProducts}</p>
        </div>
        
        <div className="modern-stat-card" style={{ borderBottom: '4px solid #DC2626' }}>
          <div className="modern-stat-card-top">
            <div className="modern-stat-icon-wrapper" style={{ background: '#FEE2E2', color: '#DC2626' }}>
              <Bell size={20} />
            </div>
            <span className="modern-stat-label">Active Alerts</span>
          </div>
          <p className="modern-stat-value">{stats.activeAlerts}</p>
        </div>
        
        <div className="modern-stat-card" style={{ borderBottom: '4px solid #2563EB' }}>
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
        <div className="health-card" style={{ borderTop: '4px solid #16A34A' }}>
          <div className="health-card-header">
            <span className="health-card-dot" style={{ background: '#16A34A' }}></span>
            <span className="health-card-label" style={{ color: '#16A34A' }}>OK</span>
          </div>
          <p className="health-card-value">{stats.stockHealth.OK || 0}</p>
        </div>

        <div className="health-card" style={{ borderTop: '4px solid #D97706' }}>
          <div className="health-card-header">
            <span className="health-card-dot" style={{ background: '#D97706' }}></span>
            <span className="health-card-label" style={{ color: '#D97706' }}>Low Stock</span>
          </div>
          <p className="health-card-value">{stats.stockHealth.Low || 0}</p>
        </div>

        <div className="health-card" style={{ borderTop: '4px solid #EA580C' }}>
          <div className="health-card-header">
            <span className="health-card-dot" style={{ background: '#EA580C' }}></span>
            <span className="health-card-label" style={{ color: '#EA580C' }}>Critical</span>
          </div>
          <p className="health-card-value">{stats.stockHealth.Critical || 0}</p>
        </div>

        <div className="health-card" style={{ borderTop: '4px solid #DC2626' }}>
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
