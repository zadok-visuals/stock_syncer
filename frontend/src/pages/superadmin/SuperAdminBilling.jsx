import React, { useEffect, useState } from 'react';
import { CreditCard, Users, Store, AlertTriangle, Play, Pause, DollarSign, Calendar, Gift } from 'lucide-react';
import api from '../../utils/api';

const SuperAdminBilling = () => {
  const [summary, setSummary] = useState(null);
  const [tenants, setTenants] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [activeTab, setActiveTab] = useState('supermarkets');
  const [loading, setLoading] = useState(true);
  
  // Modals state
  const [editingFee, setEditingFee] = useState({ type: null, id: null, fee: 0, tier: '', note: '' });

  const fetchBilling = async () => {
    setLoading(true);
    try {
      const res = await api.get('/super-admin/billing');
      setSummary(res.data.summary);
      setTenants(res.data.tenants);
      setVendors(res.data.vendors);
    } catch (err) {
      console.error(err);
      alert('Failed to load billing data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBilling();
  }, []);

  const isOverdue = (nextBilling) => {
    if (!nextBilling) return false;
    const dueDate = new Date(nextBilling);
    const cutoffDate = new Date(dueDate);
    cutoffDate.setDate(cutoffDate.getDate() + 7);
    return new Date() > cutoffDate;
  };

  const handleMarkPaid = async (type, id) => {
    if(!window.confirm(`Mark this ${type} as paid for the current month?`)) return;
    try {
      await api.post(`/super-admin/billing/${type}s/${id}/pay`);
      fetchBilling();
    } catch (err) {
      alert('Failed to mark as paid');
    }
  };

  const handleStatusChange = async (type, id, newStatus) => {
    if(!window.confirm(`Change status to ${newStatus}?`)) return;
    try {
      await api.post(`/super-admin/billing/${type}s/${id}/status`, { status: newStatus });
      fetchBilling();
    } catch (err) {
      alert('Failed to update status');
    }
  };

  const applyTrial = async (tenantId) => {
    const days = prompt("Enter number of trial days:", "14");
    if (!days) return;
    
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + parseInt(days));

    try {
      await api.post(`/super-admin/billing/tenants/${tenantId}/trial`, { trialEndDate: endDate.toISOString() });
      fetchBilling();
      alert(`Trial applied until ${endDate.toLocaleDateString()}`);
    } catch (err) {
      alert('Failed to apply trial');
    }
  };

  const saveFee = async () => {
    try {
      if (editingFee.type === 'tenant') {
        await api.post(`/super-admin/billing/tenants/${editingFee.id}/fee`, { fee: editingFee.fee });
      } else {
        if (editingFee.tier && !editingFee.note) {
          alert('Note is required when overriding a tier.');
          return;
        }
        await api.post(`/super-admin/billing/vendors/${editingFee.id}/tier`, { 
            tier: editingFee.tier, 
            fee: editingFee.fee, 
            note: editingFee.note 
        });
      }
      setEditingFee({ type: null, id: null, fee: 0, tier: '', note: '' });
      fetchBilling();
    } catch (err) {
      alert('Failed to save fee');
    }
  };

  const clearOverride = async (vendorId) => {
    if(!window.confirm('Clear manual override and restore auto-tiering?')) return;
    try {
      await api.post(`/super-admin/billing/vendors/${vendorId}/tier`, { 
          tier: '', fee: 0, note: '' 
      });
      fetchBilling();
    } catch (err) {
      alert('Failed to clear override');
    }
  };

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}><span className="spinner"></span> Loading Billing Data...</div>;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ marginBottom: '0.25rem' }}>Billing & Subscriptions</h1>
          <p style={{ color: 'var(--text-muted)' }}>Manage platform revenue and customer accounts</p>
        </div>
      </div>

      {/* Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        <div className="card" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <div style={{ background: 'rgba(92, 59, 138, 0.1)', padding: '1rem', borderRadius: '12px', color: 'var(--primary)' }}>
            <DollarSign size={28} />
          </div>
          <div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: '500', marginBottom: '0.25rem' }}>Total Platform MRR</p>
            <h2 className="summary-number" style={{ fontSize: '1.8rem', margin: 0, color: 'var(--text-main)' }}>₦{summary.totalMRR.toLocaleString()}</h2>
          </div>
        </div>

        <div className="card" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <div style={{ background: 'rgba(34, 197, 94, 0.1)', padding: '1rem', borderRadius: '12px', color: '#22c55e' }}>
            <Store size={28} />
          </div>
          <div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: '500', marginBottom: '0.25rem' }}>Active Supermarkets</p>
            <h2 className="summary-number" style={{ fontSize: '1.8rem', margin: 0, color: 'var(--text-main)' }}>{summary.activeTenants}</h2>
            <small style={{ color: 'var(--primary)', fontWeight: '600' }}>{summary.trialTenants} on trial</small>
          </div>
        </div>

        <div className="card" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <div style={{ background: 'rgba(59, 130, 246, 0.1)', padding: '1rem', borderRadius: '12px', color: '#3b82f6' }}>
            <Users size={28} />
          </div>
          <div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: '500', marginBottom: '0.25rem' }}>Active Vendors</p>
            <h2 className="summary-number" style={{ fontSize: '1.8rem', margin: 0, color: 'var(--text-main)' }}>{summary.activeVendors}</h2>
          </div>
        </div>

        <div className="card" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1.5rem', borderLeft: summary.totalOverdue > 0 ? '4px solid #ef4444' : 'none' }}>
          <div style={{ background: 'rgba(239, 68, 68, 0.1)', padding: '1rem', borderRadius: '12px', color: '#ef4444' }}>
            <AlertTriangle size={28} />
          </div>
          <div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: '500', marginBottom: '0.25rem' }}>Overdue Accounts</p>
            <h2 className="summary-number" style={{ fontSize: '1.8rem', margin: 0, color: 'var(--text-main)' }}>{summary.totalOverdue}</h2>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--border)', marginBottom: '1.5rem' }}>
        <button 
          onClick={() => setActiveTab('supermarkets')}
          style={{ 
            background: 'none', border: 'none', padding: '1rem 0.5rem', fontSize: '1rem', fontWeight: '600', cursor: 'pointer',
            color: activeTab === 'supermarkets' ? 'var(--primary)' : 'var(--text-muted)',
            borderBottom: activeTab === 'supermarkets' ? '3px solid var(--primary)' : '3px solid transparent'
          }}
        >
          Supermarket Billing
        </button>
        <button 
          onClick={() => setActiveTab('vendors')}
          style={{ 
            background: 'none', border: 'none', padding: '1rem 0.5rem', fontSize: '1rem', fontWeight: '600', cursor: 'pointer',
            color: activeTab === 'vendors' ? 'var(--primary)' : 'var(--text-muted)',
            borderBottom: activeTab === 'vendors' ? '3px solid var(--primary)' : '3px solid transparent'
          }}
        >
          Vendor Billing
        </button>
      </div>

      {/* Supermarket Table */}
      {activeTab === 'supermarkets' && (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Supermarket</th>
                <th>Contact Email</th>
                <th>Status</th>
                <th>Monthly Fee</th>
                <th>Billing Cycle</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tenants.map(t => {
                const overdue = isOverdue(t.next_billing_date);
                const onTrial = t.trial_ends_at && new Date(t.trial_ends_at) > new Date();
                
                return (
                <tr key={t.tenant_id} style={{ background: overdue ? 'rgba(239, 68, 68, 0.05)' : 'none' }}>
                  <td data-label="Supermarket">
                    <strong>{t.name}</strong><br/>
                    <small>Joined: {new Date(t.created_at).toLocaleDateString()}</small>
                  </td>
                  <td data-label="Contact Email">{t.admin_email || 'N/A'}</td>
                  <td data-label="Status">
                    <span className={`status-badge ${t.subscription_status === 'active' && !onTrial ? 'status-ok' : (onTrial ? 'status-pending' : 'status-critical')}`}>
                      {onTrial ? 'Trial' : t.subscription_status}
                    </span>
                    {onTrial && <div style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>Ends: {new Date(t.trial_ends_at).toLocaleDateString()}</div>}
                  </td>
                  <td data-label="Monthly Fee">
                    ₦{parseFloat(t.monthly_fee || 0).toLocaleString()}
                    <button 
                      onClick={() => setEditingFee({ type: 'tenant', id: t.tenant_id, fee: parseFloat(t.monthly_fee || 0), note: '' })}
                      style={{ background: 'none', border: 'none', color: 'var(--primary)', textDecoration: 'underline', cursor: 'pointer', fontSize: '0.8rem', display: 'block', marginTop: '0.25rem' }}
                    >
                      Edit Fee
                    </button>
                  </td>
                  <td data-label="Billing Cycle">
                    {t.last_payment_date ? <small style={{display:'block'}}>Last: {new Date(t.last_payment_date).toLocaleDateString()}</small> : <small style={{display:'block', color: 'var(--text-muted)'}}>Last: Never</small>}
                    {t.next_billing_date ? (
                        <small style={{display:'block', color: overdue ? '#ef4444' : 'inherit', fontWeight: overdue ? 'bold' : 'normal'}}>
                            Next: {new Date(t.next_billing_date).toLocaleDateString()}
                            {overdue && ' (Overdue)'}
                        </small>
                    ) : <small style={{display:'block'}}>Next: Not Set</small>}
                  </td>
                  <td data-label="Actions" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button className="btn" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }} onClick={() => handleMarkPaid('tenant', t.tenant_id)}>
                      <DollarSign size={14} style={{ marginRight: '4px' }} /> Mark Paid
                    </button>
                    <button className="btn" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', background: '#3b82f6', color: 'white' }} onClick={() => applyTrial(t.tenant_id)}>
                      <Gift size={14} style={{ marginRight: '4px' }} /> Set Trial
                    </button>
                    {t.subscription_status === 'active' ? (
                      <button className="btn" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', background: '#ef4444', color: 'white' }} onClick={() => handleStatusChange('tenant', t.tenant_id, 'suspended')}>
                        <Pause size={14} />
                      </button>
                    ) : (
                      <button className="btn" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', background: '#22c55e', color: 'white' }} onClick={() => handleStatusChange('tenant', t.tenant_id, 'active')}>
                        <Play size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              )})}
              {tenants.length === 0 && <tr><td colSpan="6" style={{textAlign: 'center', padding: '2rem'}}>No supermarkets found.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* Vendor Table */}
      {activeTab === 'vendors' && (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Vendor Company</th>
                <th>Contact Email</th>
                <th>Connections & Tier</th>
                <th>Monthly Fee</th>
                <th>Billing Cycle</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {vendors.map(v => {
                const overdue = isOverdue(v.next_billing_date);
                
                return (
                <tr key={v.vendor_id} style={{ background: overdue ? 'rgba(239, 68, 68, 0.05)' : 'none' }}>
                  <td>
                    <strong>{v.company_name}</strong>
                  </td>
                  <td>{v.email}</td>
                  <td data-label="Connections & Tier">
                    <div title={(v.connected_supermarket_names || []).join(', ')} style={{ cursor: 'help' }}>
                      {v.connected_supermarkets} Supermarkets
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
                        <span className="status-badge status-ok" style={{ background: '#e0e7ff', color: '#4f46e5' }}>
                        {v.subscription_tier.toUpperCase()}
                        </span>
                        {v.tier_override && (
                            <span className="status-badge" style={{ background: '#fef3c7', color: '#d97706', fontSize: '0.65rem', padding: '0.1rem 0.4rem' }}>
                                OVERRIDE
                            </span>
                        )}
                    </div>
                  </td>
                  <td data-label="Monthly Fee">
                    ₦{parseFloat(v.monthly_fee || 0).toLocaleString()}
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
                      <button 
                        onClick={() => setEditingFee({ type: 'vendor', id: v.vendor_id, tier: v.subscription_tier, fee: parseFloat(v.monthly_fee || 0), note: v.tier_override_note || '' })}
                        style={{ background: 'none', border: 'none', color: 'var(--primary)', textDecoration: 'underline', cursor: 'pointer', fontSize: '0.8rem' }}
                      >
                        Override Tier
                      </button>
                      {v.tier_override && (
                        <button 
                          onClick={() => clearOverride(v.vendor_id)}
                          style={{ background: 'none', border: 'none', color: '#ef4444', textDecoration: 'underline', cursor: 'pointer', fontSize: '0.8rem' }}
                        >
                          Clear Override
                        </button>
                      )}
                    </div>
                    {v.tier_override_note && <div style={{ fontSize: '0.75rem', marginTop: '0.25rem', color: '#f59e0b', maxWidth: '150px' }}>Note: {v.tier_override_note}</div>}
                  </td>
                  <td>
                    {v.last_payment_date ? <small style={{display:'block'}}>Last: {new Date(v.last_payment_date).toLocaleDateString()}</small> : <small style={{display:'block', color: 'var(--text-muted)'}}>Last: Never</small>}
                    {v.next_billing_date ? (
                        <small style={{display:'block', color: overdue ? '#ef4444' : 'inherit', fontWeight: overdue ? 'bold' : 'normal'}}>
                            Next: {new Date(v.next_billing_date).toLocaleDateString()}
                            {overdue && ' (Overdue)'}
                        </small>
                    ) : <small style={{display:'block'}}>Next: Not Set</small>}
                  </td>
                  <td style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button className="btn" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }} onClick={() => handleMarkPaid('vendor', v.vendor_id)}>
                      <DollarSign size={14} style={{ marginRight: '4px' }} /> Mark Paid
                    </button>
                    {v.status === 'active' ? (
                      <button className="btn" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', background: '#ef4444', color: 'white' }} onClick={() => handleStatusChange('vendor', v.vendor_id, 'suspended')}>
                        <Pause size={14} />
                      </button>
                    ) : (
                      <button className="btn" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', background: '#22c55e', color: 'white' }} onClick={() => handleStatusChange('vendor', v.vendor_id, 'active')}>
                        <Play size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              )})}
              {vendors.length === 0 && <tr><td colSpan="6" style={{textAlign: 'center', padding: '2rem'}}>No vendors found.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit Fee Modal */}
      {editingFee.id && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '400px' }}>
            <div className="modal-header">
              <h2>{editingFee.type === 'tenant' ? 'Edit Supermarket Fee' : 'Override Vendor Tier'}</h2>
              <button className="modal-close" onClick={() => setEditingFee({ type: null, id: null, fee: 0, tier: '', note: '' })}>&times;</button>
            </div>

            {editingFee.type === 'vendor' && (
              <div className="form-group" style={{ marginTop: '1rem' }}>
                <label>Subscription Tier</label>
                <select 
                  className="form-control" 
                  value={editingFee.tier} 
                  onChange={e => setEditingFee({...editingFee, tier: e.target.value})}
                >
                  <option value="starter">Starter (1-3)</option>
                  <option value="growth">Growth (4-10)</option>
                  <option value="business">Business (11-25)</option>
                  <option value="enterprise">Enterprise (26+)</option>
                </select>
              </div>
            )}

            <div className="form-group" style={{ marginTop: '1rem' }}>
              <label>Monthly Fee (₦)</label>
              <input 
                type="number" 
                className="form-control" 
                value={editingFee.fee} 
                onChange={e => setEditingFee({...editingFee, fee: e.target.value})}
              />
            </div>
            
            {editingFee.type === 'vendor' && (
              <div className="form-group" style={{ marginTop: '1rem' }}>
                <label>Override Reason / Note *</label>
                <textarea 
                  className="form-control" 
                  rows="3"
                  value={editingFee.note} 
                  onChange={e => setEditingFee({...editingFee, note: e.target.value})}
                  placeholder="Reason for overriding auto-tiering..."
                  required
                />
              </div>
            )}
            
            <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem' }}>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setEditingFee({ type: null, id: null, fee: 0, tier: '', note: '' })}>Cancel</button>
              <button className="btn" style={{ flex: 1 }} onClick={saveFee}>Save Changes</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default SuperAdminBilling;
