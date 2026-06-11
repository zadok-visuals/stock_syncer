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
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <h3>Total Products</h3>
            <Package size={24} color="var(--primary)" />
          </div>
          <p className="stat-value">{stats.totalProducts}</p>
        </div>
        
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <h3>Active Alerts</h3>
            <Bell size={24} color="var(--error)" />
          </div>
          <p className="stat-value">{stats.activeAlerts}</p>
        </div>
        
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <h3>Connected Vendors</h3>
            <Users size={24} color="var(--primary)" />
          </div>
          <p className="stat-value">{stats.totalVendors}</p>
        </div>
      </div>

      <h2>Overall Stock Health</h2>
      <div className="grid-cards">
        <div className="card" style={{ borderLeft: '4px solid var(--success)' }}>
          <h3>OK</h3>
          <p className="stat-value">{stats.stockHealth.OK || 0}</p>
        </div>
        <div className="card" style={{ borderLeft: '4px solid var(--warning)' }}>
          <h3>Low Stock</h3>
          <p className="stat-value">{stats.stockHealth.Low || 0}</p>
        </div>
        <div className="card" style={{ borderLeft: '4px solid var(--error)' }}>
          <h3>Critical</h3>
          <p className="stat-value">{stats.stockHealth.Critical || 0}</p>
        </div>
        <div className="card" style={{ borderLeft: '4px solid #b71c1c' }}>
          <h3>Out of Stock</h3>
          <p className="stat-value">{stats.stockHealth['Out of Stock'] || 0}</p>
        </div>
      </div>
    </div>
  );
};

export default AdminHome;
