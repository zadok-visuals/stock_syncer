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
      icon: <Store size={20} />,
      iconBg: '#DBEAFE',
      iconColor: '#2563EB',
      borderColor: '#2563EB',
    },
    {
      label: 'Products Tracked',
      value: stats.totalProducts,
      icon: <Package size={20} />,
      iconBg: '#EDE9FE',
      iconColor: '#7C3AED',
      borderColor: '#7C3AED',
    },
    {
      label: 'Active Alerts',
      value: stats.activeAlerts,
      icon: <AlertTriangle size={20} />,
      iconBg: '#FEE2E2',
      iconColor: '#DC2626',
      borderColor: '#DC2626',
    },
  ];

  return (
    <div>
      <h1 style={{ marginBottom: '1.5rem' }}>Vendor Overview</h1>
      <div className="grid-cards">
        {cards.map((card, i) => (
          <div className="modern-stat-card" style={{ borderBottom: `4px solid ${card.borderColor}` }} key={i}>
            <div className="modern-stat-card-top">
              <div className="modern-stat-icon-wrapper" style={{ background: card.iconBg, color: card.iconColor }}>
                {card.icon}
              </div>
              <span className="modern-stat-label">{card.label}</span>
            </div>
            <p className="modern-stat-value">{card.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default VendorHome;
