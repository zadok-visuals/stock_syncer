import React, { useEffect, useState } from 'react';
import api from '../../utils/api';
import { AuthContext } from '../../context/AuthContext';
import PayButton from '../../components/PayButton';
import { CreditCard, CheckCircle, Package } from 'lucide-react';

const VendorBilling = () => {
  const { user } = React.useContext(AuthContext);
  const [billing, setBilling] = useState(null);

  const fetchBilling = () => {
    api.get('/vendor-portal/billing').then(res => setBilling(res.data)).catch(console.error);
  };

  useEffect(() => {
    fetchBilling();
  }, []);

  if (!billing) return <div style={{ padding: '2rem', textAlign: 'center' }}><span className="spinner"></span> Loading Billing Data...</div>;

  const { connectedSupermarkets, totalProducts, subscription } = billing;

  const getTierColor = (tier) => {
    const t = tier ? tier.toLowerCase() : 'basic';
    if (t === 'basic') return 'var(--primary)';
    if (t === 'standard') return '#2563eb';
    if (t === 'premium') return '#7c3aed';
    return '#0f172a'; // enterprise
  };

  return (
    <div>
      <h1 style={{ marginBottom: '1.5rem' }}>Account & Billing</h1>

      <div className="card" style={{ maxWidth: '600px', padding: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
          <div>
            <h2 style={{ margin: 0, color: 'var(--text-dark)', textTransform: 'capitalize' }}>
              {subscription.tier} Plan
              {subscription.is_override && <span style={{ fontSize: '0.65rem', background: '#fef3c7', color: '#d97706', padding: '0.2rem 0.4rem', borderRadius: '4px', marginLeft: '0.5rem', verticalAlign: 'middle' }}>OVERRIDE</span>}
            </h2>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Auto-calculated based on products per supermarket</p>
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
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Total Active Products</p>
            <h3 style={{ margin: '0.5rem 0 0 0' }}>{totalProducts || 0}</h3>
          </div>
          <div style={{ background: 'var(--bg-light)', padding: '1rem', borderRadius: '8px' }}>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Monthly Amount</p>
            <h3 style={{ margin: '0.5rem 0 0 0' }}>₦{parseFloat(subscription.amount || 0).toLocaleString()}</h3>
          </div>
          <div style={{ background: 'var(--bg-light)', padding: '1rem', borderRadius: '8px' }}>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Next Billing Date</p>
            <h3 style={{ margin: '0.5rem 0 0 0' }}>{subscription.billing_date ? new Date(subscription.billing_date).toLocaleDateString() : 'Not Set'}</h3>
          </div>
        </div>

        {parseFloat(subscription.amount || 0) > 0 && (
          <div style={{ marginBottom: '2rem', padding: '1.5rem', background: 'rgba(37, 99, 235, 0.05)', border: '1px solid var(--primary)', borderRadius: '8px', display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ flex: '1 1 200px' }}>
              <h4 style={{ margin: '0 0 0.5rem 0' }}>Settle Subscription</h4>
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>Pay your monthly fee to keep your account active.</p>
            </div>
            <PayButton 
              entityId={user?.vendorId} 
              entityType="vendor" 
              amount={subscription.amount} 
              email={user?.email} 
              name={user?.name}
              onPaymentSuccess={fetchBilling}
            />
          </div>
        )}

        <div>
          <h4>Included in your plan:</h4>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            <li style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}><CheckCircle size={18} color="green"/> Connect to unlimited supermarkets</li>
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
