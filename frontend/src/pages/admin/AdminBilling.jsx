import React, { useEffect, useState, useContext } from 'react';
import api from '../../utils/api';
import { AuthContext } from '../../context/AuthContext';
import PayButton from '../../components/PayButton';
import { CreditCard, CheckCircle } from 'lucide-react';

const AdminBilling = () => {
  const { user } = useContext(AuthContext);
  const [billing, setBilling] = useState(null);

  const fetchBilling = () => {
    api.get('/dashboard/billing').then(res => setBilling(res.data)).catch(console.error);
  };

  useEffect(() => {
    fetchBilling();
  }, []);

  if (!billing) return <div style={{ padding: '2rem', textAlign: 'center' }}><span className="spinner"></span> Loading Billing Data...</div>;

  return (
    <div>
      <h1 style={{ marginBottom: '1.5rem' }}>Platform Billing</h1>

      <div className="card" style={{ maxWidth: '600px', padding: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
          <div>
            <h2 style={{ margin: 0, color: 'var(--text-dark)', textTransform: 'capitalize' }}>
              {billing.subscription_tier || 'Basic'} Plan
            </h2>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Supermarket subscription fee</p>
          </div>
          <div style={{ padding: '1rem', background: 'var(--primary)', borderRadius: '12px', color: 'white' }}>
            <CreditCard size={32} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '2rem' }}>
          <div style={{ background: 'var(--bg-light)', padding: '1rem', borderRadius: '8px' }}>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Status</p>
            <h3 style={{ margin: '0.5rem 0 0 0', color: billing.subscription_status === 'overdue' ? '#dc2626' : 'inherit' }}>
              {billing.subscription_status?.toUpperCase() || 'ACTIVE'}
            </h3>
          </div>
          <div style={{ background: 'var(--bg-light)', padding: '1rem', borderRadius: '8px' }}>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Monthly Amount</p>
            <h3 style={{ margin: '0.5rem 0 0 0' }}>₦{parseFloat(billing.monthly_fee || 0).toLocaleString()}</h3>
          </div>
          <div style={{ background: 'var(--bg-light)', padding: '1rem', borderRadius: '8px', gridColumn: 'span 2' }}>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Next Billing Date</p>
            <h3 style={{ margin: '0.5rem 0 0 0' }}>{billing.next_billing_date ? new Date(billing.next_billing_date).toLocaleDateString() : 'Not Set'}</h3>
          </div>
        </div>

        {parseFloat(billing.monthly_fee || 0) > 0 && (
          <div style={{ marginBottom: '2rem', padding: '1.5rem', background: 'rgba(37, 99, 235, 0.05)', border: '1px solid var(--primary)', borderRadius: '8px', display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ flex: '1 1 200px' }}>
              <h4 style={{ margin: '0 0 0.5rem 0' }}>Settle Subscription</h4>
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>Pay your monthly platform fee to maintain access.</p>
            </div>
            <PayButton 
              entityId={billing.tenant_id} 
              entityType="tenant" 
              amount={billing.monthly_fee} 
              email={user?.email} 
              name={user?.name}
              onPaymentSuccess={fetchBilling}
            />
          </div>
        )}

        <div>
          <h4>Included in your plan:</h4>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            <li style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}><CheckCircle size={18} color="green"/> Full Vendor Management</li>
            <li style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}><CheckCircle size={18} color="green"/> Product Sync & Alerts</li>
            <li style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}><CheckCircle size={18} color="green"/> Staff Management</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default AdminBilling;
