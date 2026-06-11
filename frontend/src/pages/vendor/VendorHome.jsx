import React, { useEffect, useState } from 'react';
import api from '../../utils/api';
import { Store, Package, AlertTriangle } from 'lucide-react';

const VendorHome = () => {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.get('/vendor-portal/stats').then(res => setStats(res.data)).catch(console.error);
  }, []);

  if (!stats) return <div>Loading...</div>;

  const cards = [
    {
      label: 'Connected Supermarkets',
      value: stats.totalSupermarkets,
      icon: <Store size={22} />,
      gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    },
    {
      label: 'Products Tracked',
      value: stats.totalProducts,
      icon: <Package size={22} />,
      gradient: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
    },
    {
      label: 'Active Alerts',
      value: stats.activeAlerts,
      icon: <AlertTriangle size={22} />,
      gradient: stats.activeAlerts > 0
        ? 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)'
        : 'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)',
    },
  ];

  return (
    <div>
      <h1 style={{ marginBottom: '1.5rem' }}>Vendor Overview</h1>
      <div className="grid-cards">
        {cards.map((card, i) => (
          <div className="card stat-card" key={i}>
            <div className="stat-card-icon" style={{ background: card.gradient }}>
              {card.icon}
            </div>
            <div className="stat-card-body">
              <span className="stat-card-label">{card.label}</span>
              <span className="stat-card-value">{card.value}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default VendorHome;
