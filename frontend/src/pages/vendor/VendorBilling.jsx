import React, { useEffect, useState } from 'react';
import api from '../../utils/api';
import { CreditCard, CheckCircle } from 'lucide-react';

const VendorBilling = () => {
  const [billing, setBilling] = useState(null);

  useEffect(() => {
    api.get('/vendor-portal/billing').then(res => setBilling(res.data)).catch(console.error);
  }, []);

  if (!billing) return <div>Loading...</div>;

  const { connectedSupermarkets, subscription } = billing;

  const getTierColor = (tier) => {
    if (tier === 'starter') return 'var(--primary)';
    if (tier === 'growth') return '#8b5cf6';
    if (tier === 'business') return '#ec4899';
    return '#f59e0b'; // enterprise
  };

  return (
    <div>
      <h1 style={{ marginBottom: '1.5rem' }}>Account & Billing</h1>

      <div className="card" style={{ maxWidth: '600px', padding: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
          <div>
            <h2 style={{ margin: 0, color: 'var(--text-dark)', textTransform: 'capitalize' }}>{subscription.tier} Plan</h2>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Auto-calculated based on connected supermarkets</p>
          </div>
          <div style={{ padding: '1rem', background: getTierColor(subscription.tier), borderRadius: '12px', color: 'white' }}>
            <CreditCard size={32} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '2rem' }}>
          <div style={{ background: 'var(--bg-light)', padding: '1rem', borderRadius: '8px' }}>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Connected Supermarkets</p>
            <h3 style={{ margin: '0.5rem 0 0 0' }}>{connectedSupermarkets}</h3>
          </div>
          <div style={{ background: 'var(--bg-light)', padding: '1rem', borderRadius: '8px' }}>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Monthly Amount</p>
            <h3 style={{ margin: '0.5rem 0 0 0' }}>₦{parseInt(subscription.amount).toLocaleString()}</h3>
          </div>
          <div style={{ background: 'var(--bg-light)', padding: '1rem', borderRadius: '8px', gridColumn: 'span 2' }}>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Next Billing Date</p>
            <h3 style={{ margin: '0.5rem 0 0 0' }}>{new Date(subscription.billing_date).toLocaleDateString()}</h3>
          </div>
        </div>

        <div>
          <h4>Included in your plan:</h4>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            <li style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}><CheckCircle size={18} color="green"/> Real-time stock alerts</li>
            <li style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}><CheckCircle size={18} color="green"/> Email notifications</li>
            <li style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}><CheckCircle size={18} color="green"/> Supplier portal access</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default VendorBilling;
