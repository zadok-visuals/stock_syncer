import React, { useEffect, useState } from 'react';
import api from '../../utils/api';
import { AuthContext } from '../../context/AuthContext';
import PayButton from '../../components/PayButton';
import { CreditCard, CheckCircle, Calendar, Zap, AlertTriangle } from 'lucide-react';

const TIER_PRICING = {
  BASIC:    { monthly: 1500, yearly: 15000, yearlySavings: 3000, label: '1–5 products per supermarket' },
  STANDARD: { monthly: 2500, yearly: 25000, yearlySavings: 5000, label: '6–10 products per supermarket' },
  PREMIUM:  { monthly: 4500, yearly: 45000, yearlySavings: 9000, label: '11+ products per supermarket' },
};

const VendorBilling = () => {
  const { user } = React.useContext(AuthContext);
  const [billing, setBilling] = useState(null);
  const [changingCycle, setChangingCycle] = useState(false);
  const [cycleToast, setCycleToast] = useState('');

  const fetchBilling = () => {
    api.get('/vendor-portal/billing').then(res => setBilling(res.data)).catch(console.error);
  };

  useEffect(() => {
    fetchBilling();
  }, []);

  if (!billing) return <div style={{ padding: '2rem', textAlign: 'center' }}><span className="spinner"></span> Loading Billing Data...</div>;

  const { connectedSupermarkets, totalProducts, subscription, tierBreakdown = [] } = billing;
  const tierKey = subscription?.tier?.toUpperCase() || 'BASIC';
  const pricing = TIER_PRICING[tierKey] || TIER_PRICING.BASIC;
  const cycle = subscription?.billing_cycle || 'monthly';

  const expiresAt = subscription?.license_expires_at ? new Date(subscription.license_expires_at) : null;
  const daysRemaining = expiresAt ? Math.floor((expiresAt - new Date()) / (1000 * 60 * 60 * 24)) : null;
  const isExpiringSoon = daysRemaining !== null && daysRemaining <= 7;
  const isExpired = daysRemaining !== null && daysRemaining < 0;

  const getTierColor = () => {
    const t = tierKey;
    if (t === 'STANDARD') return '#2563eb';
    if (t === 'PREMIUM') return '#7c3aed';
    return 'var(--primary)';
  };

  const handleCycleChange = async (newCycle) => {
    if (newCycle === cycle && !subscription?.pending_billing_cycle) return;
    
    const newFee = newCycle === 'yearly' ? pricing.yearly : pricing.monthly;
    
    let msg = `Switch to ${newCycle} billing?\n\nYour fee will change to ₦${newFee.toLocaleString()} and your license will be extended accordingly.`;
    if (newCycle === cycle && subscription?.pending_billing_cycle) {
        msg = `Cancel your pending switch and remain on ${newCycle} billing?`;
    }

    if (!window.confirm(msg)) return;
    setChangingCycle(true);
    try {
      const res = await api.put('/vendor-portal/billing-cycle', { billing_cycle: newCycle });
      fetchBilling();
      setCycleToast(res.data.message || `Switched to ${newCycle} billing ✓`);
      setTimeout(() => setCycleToast(''), 3500);
    } catch (err) {
      console.error(err);
    } finally {
      setChangingCycle(false);
    }
  };

  const handleToggleAutoRenew = async () => {
    try {
        const newVal = !subscription.auto_renew_enabled;
        await api.post('/payment/auto-renew', { entityId: user.vendorId, entityType: 'vendor', enabled: newVal });
        fetchBilling();
    } catch (err) {
        console.error('Toggle failed', err);
        alert('Failed to update auto-renewal');
    }
  };

  const handleRemoveCard = async () => {
    if (!window.confirm('Remove saved card? Auto-renewal will be disabled.')) return;
    try {
        await api.post('/payment/remove-card', { entityId: user.vendorId, entityType: 'vendor' });
        fetchBilling();
    } catch (err) {
        console.error('Remove card failed', err);
        alert('Failed to remove card');
    }
  };

  return (
    <div>
      <h1 style={{ marginBottom: '1.5rem' }}>Account &amp; Billing</h1>

      {/* Expiry warning inline banner */}
      {isExpiringSoon && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: '10px',
          background: isExpired ? 'rgba(220,38,38,0.08)' : 'rgba(217,119,6,0.08)',
          border: `1px solid ${isExpired ? '#dc2626' : '#d97706'}`,
          borderRadius: '10px', padding: '12px 16px', marginBottom: '1.5rem',
          color: isExpired ? '#991b1b' : '#92400e'
        }}>
          <AlertTriangle size={18} style={{ flexShrink: 0 }} />
          <span style={{ fontWeight: 500 }}>
            {isExpired
              ? `Your license expired ${Math.abs(daysRemaining)} day(s) ago. Renew below to restore access.`
              : `Your license expires in ${daysRemaining} day(s) — ${expiresAt.toLocaleDateString()}`}
          </span>
        </div>
      )}

      <div className="card" style={{ maxWidth: '640px', padding: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
          <div>
            <h2 style={{ margin: 0, color: 'var(--text-dark)', textTransform: 'capitalize' }}>
              {tierKey.charAt(0) + tierKey.slice(1).toLowerCase()} Plan
              {subscription?.is_override && (
                <span style={{ fontSize: '0.65rem', background: '#fef3c7', color: '#d97706', padding: '0.2rem 0.4rem', borderRadius: '4px', marginLeft: '0.5rem', verticalAlign: 'middle' }}>OVERRIDE</span>
              )}
            </h2>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>{pricing.label}</p>
          </div>
          <div style={{ padding: '1rem', background: getTierColor(), borderRadius: '12px', color: 'white' }}>
            <CreditCard size={32} />
          </div>
        </div>

        {/* The charged fee is the sum of a band per connected supermarket, so a
            single tier label cannot explain it on its own. */}
        {!subscription?.is_override && tierBreakdown.length > 1 && (
          <div style={{ marginBottom: '2rem', padding: '1rem', background: 'var(--bg, #f9fafb)', borderRadius: '8px' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.5rem' }}>
              How your fee is calculated
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
              You are billed one band per connected supermarket, based on how many
              active products you supply to each.
            </div>
            {tierBreakdown.map((b) => (
              <div key={b.name} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', padding: '0.25rem 0' }}>
                <span>{b.name} — {b.productCount} product{b.productCount === 1 ? '' : 's'} ({b.tier.toLowerCase()})</span>
                <span style={{ fontWeight: 600 }}>
                  ₦{(cycle === 'yearly' ? b.monthly * 10 : b.monthly).toLocaleString()}
                </span>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 700, borderTop: '1px solid #e5e7eb', marginTop: '0.5rem', paddingTop: '0.5rem' }}>
              <span>Total</span>
              <span>₦{parseFloat(subscription.amount || 0).toLocaleString()}</span>
            </div>
          </div>
        )}

        {/* Billing Cycle Toggle */}
        {!subscription?.is_override && (
          <div style={{ marginBottom: '2rem' }}>
            <p style={{ margin: '0 0 0.75rem 0', fontWeight: 600, color: 'var(--text-dark)' }}>Billing Cycle</p>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button
                id="vendor-cycle-monthly-btn"
                onClick={() => handleCycleChange('monthly')}
                disabled={changingCycle}
                style={{
                  flex: '1 1 180px', padding: '1rem', borderRadius: '10px', cursor: 'pointer',
                  border: `2px solid ${cycle === 'monthly' ? 'var(--primary)' : 'var(--border)'}`,
                  background: cycle === 'monthly' ? 'rgba(99,102,241,0.06)' : 'var(--bg-light)',
                  textAlign: 'left', transition: 'all 0.2s'
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-dark)' }}>
                  ₦{pricing.monthly.toLocaleString()}<span style={{ fontSize: '0.8rem', fontWeight: 400, color: 'var(--text-muted)' }}> / month</span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>Monthly billing</div>
                {cycle === 'monthly' && <div style={{ marginTop: '6px', fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 600 }}>✓ Active</div>}
                {subscription.pending_billing_cycle === 'monthly' && <div style={{ marginTop: '6px', fontSize: '0.75rem', color: '#d97706', fontWeight: 600 }}>◷ Pending Switch</div>}
              </button>

              <button
                id="vendor-cycle-yearly-btn"
                onClick={() => handleCycleChange('yearly')}
                disabled={changingCycle}
                style={{
                  flex: '1 1 180px', padding: '1rem', borderRadius: '10px', cursor: 'pointer',
                  border: `2px solid ${cycle === 'yearly' ? '#7c3aed' : 'var(--border)'}`,
                  background: cycle === 'yearly' ? 'rgba(124,58,237,0.06)' : 'var(--bg-light)',
                  textAlign: 'left', transition: 'all 0.2s', position: 'relative'
                }}
              >
                <span style={{
                  position: 'absolute', top: '-10px', right: '10px',
                  background: '#7c3aed', color: 'white', fontSize: '0.7rem',
                  fontWeight: 700, padding: '2px 8px', borderRadius: '20px'
                }}>
                  Save ₦{pricing.yearlySavings.toLocaleString()}
                </span>
                <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-dark)' }}>
                  ₦{pricing.yearly.toLocaleString()}<span style={{ fontSize: '0.8rem', fontWeight: 400, color: 'var(--text-muted)' }}> / year</span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>Yearly billing · 1 payment</div>
                {cycle === 'yearly' && <div style={{ marginTop: '6px', fontSize: '0.75rem', color: '#7c3aed', fontWeight: 600 }}>✓ Active</div>}
                {subscription.pending_billing_cycle === 'yearly' && <div style={{ marginTop: '6px', fontSize: '0.75rem', color: '#d97706', fontWeight: 600 }}>◷ Pending Switch</div>}
              </button>
            </div>
            {cycleToast && <p style={{ marginTop: '0.5rem', color: '#16a34a', fontSize: '0.875rem', fontWeight: 500 }}>{cycleToast}</p>}
            {subscription.pending_billing_cycle && (
                <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: '#fef3c7', borderRadius: '8px', border: '1px solid #fde68a', fontSize: '0.85rem', color: '#92400e' }}>
                    <strong>Pending Change:</strong> Your billing cycle will switch to <strong>{subscription.pending_billing_cycle}</strong> at the end of your current cycle ({expiresAt?.toLocaleDateString()}).
                    <button onClick={() => handleCycleChange(cycle)} style={{ background: 'none', border: 'none', color: '#b45309', textDecoration: 'underline', cursor: 'pointer', marginLeft: '5px' }}>Cancel Switch</button>
                </div>
            )}
          </div>
        )}

        {/* Stats grid */}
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
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Amount Due</p>
            <h3 style={{ margin: '0.5rem 0 0 0' }}>₦{parseFloat(subscription.amount || 0).toLocaleString()}</h3>
          </div>
          <div style={{ background: 'var(--bg-light)', padding: '1rem', borderRadius: '8px' }}>
            <p style={{ margin: 0, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Calendar size={14} /> License Valid Until
            </p>
            <h3 style={{ margin: '0.5rem 0 0 0', color: isExpired ? '#dc2626' : isExpiringSoon ? '#d97706' : 'inherit' }}>
              {expiresAt ? expiresAt.toLocaleDateString() : 'Not Set'}
            </h3>
          </div>
        </div>

        {parseFloat(subscription.amount || 0) > 0 && (
          <div style={{ marginBottom: '2rem', padding: '1.5rem', background: 'rgba(37, 99, 235, 0.05)', border: '1px solid var(--primary)', borderRadius: '8px', display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ flex: '1 1 200px' }}>
              <h4 style={{ margin: '0 0 0.5rem 0' }}>Settle Subscription</h4>
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>Pay your {cycle} fee to keep your account active.</p>
            </div>
            {subscription.status === 'active' && daysRemaining > 7 ? (
                <div style={{ padding: '0.5rem 1rem', background: '#dcfce7', color: '#166534', borderRadius: '6px', fontWeight: 500 }}>
                    Plan Active — Renew closer to expiry
                </div>
            ) : (
                <PayButton
                entityId={user?.vendorId}
                entityType="vendor"
                amount={subscription.amount}
                email={user?.email}
                name={user?.name}
                onPaymentSuccess={fetchBilling}
                />
            )}
          </div>
        )}

        {/* Auto-Renew Section */}
        <div style={{ marginBottom: '2rem', padding: '1.5rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--bg-light)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                    <h4 style={{ margin: '0 0 0.5rem 0' }}>Auto-Renewal</h4>
                    <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem', maxWidth: '400px' }}>
                        Automatically renew your subscription at the end of your billing cycle.
                    </p>
                </div>
                {subscription.flw_card_token ? (
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                        <input type="checkbox" checked={subscription.auto_renew_enabled} onChange={handleToggleAutoRenew} style={{ width: '18px', height: '18px' }} />
                        <span style={{ fontWeight: 500 }}>Enable Auto-Renew</span>
                    </label>
                ) : (
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>Pay once to securely save a card</span>
                )}
            </div>

            {subscription.card_last_four && (
                <div style={{ marginTop: '1rem', padding: '1rem', background: 'white', borderRadius: '6px', border: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <CreditCard size={20} color="#6b7280" />
                        <div>
                            <div style={{ fontWeight: 500 }}>Card ending in •••• {subscription.card_last_four}</div>
                            <div style={{ fontSize: '0.8rem', color: '#6b7280' }}>Expires {subscription.card_expiry}</div>
                        </div>
                    </div>
                    <button onClick={handleRemoveCard} style={{ background: 'none', border: 'none', color: '#ef4444', fontWeight: 500, cursor: 'pointer', fontSize: '0.9rem' }}>
                        Remove
                    </button>
                </div>
            )}
        </div>

        <div>
          <h4>Included in your plan:</h4>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            <li style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}><CheckCircle size={18} color="green"/> Connect to unlimited supermarkets</li>
            <li style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}><CheckCircle size={18} color="green"/> Real-time stock alerts</li>
            <li style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}><CheckCircle size={18} color="green"/> Email notifications</li>
            <li style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}><CheckCircle size={18} color="green"/> Supplier portal access</li>
            {cycle === 'yearly' && (
              <li style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}><Zap size={18} color="#7c3aed"/> 12-month license — one payment</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default VendorBilling;
