import React, { useEffect, useState } from 'react';
import api from '../../utils/api';
import { Store, Package, AlertTriangle } from 'lucide-react';

const VendorHome = () => {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.get('/vendor-portal/stats').then(res => setStats(res.data)).catch(console.error);
  }, []);

  if (!stats) return <div>Loading...</div>;

  return (
    <div>
      <h1 style={{ marginBottom: '1.5rem' }}>Vendor Overview</h1>
      <div className="grid-summary">
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ padding: '1rem', background: 'var(--primary-light)', borderRadius: '50%', color: 'white' }}>
              <Store size={24} />
            </div>
            <div>
              <p style={{ color: 'var(--text-muted)', margin: 0 }}>Connected Supermarkets</p>
              <h2 style={{ margin: '0.25rem 0 0 0', color: 'var(--primary-dark)' }}>{stats.totalSupermarkets}</h2>
            </div>
          </div>
        </div>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ padding: '1rem', background: 'var(--primary-light)', borderRadius: '50%', color: 'white' }}>
              <Package size={24} />
            </div>
            <div>
              <p style={{ color: 'var(--text-muted)', margin: 0 }}>Products Tracked</p>
              <h2 style={{ margin: '0.25rem 0 0 0', color: 'var(--primary-dark)' }}>{stats.totalProducts}</h2>
            </div>
          </div>
        </div>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ padding: '1rem', background: 'var(--error)', borderRadius: '50%', color: 'white' }}>
              <AlertTriangle size={24} />
            </div>
            <div>
              <p style={{ color: 'var(--text-muted)', margin: 0 }}>Active Alerts</p>
              <h2 style={{ margin: '0.25rem 0 0 0', color: 'var(--error)' }}>{stats.activeAlerts}</h2>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VendorHome;
