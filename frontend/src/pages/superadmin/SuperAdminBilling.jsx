import React, { useEffect, useState, useCallback } from 'react';
import { CreditCard, Users, Store, AlertTriangle, Play, Pause, DollarSign, Calendar, Gift, RefreshCw, Check, X, Clock } from 'lucide-react';
import api from '../../utils/api';

const SuperAdminBilling = () => {
  const [summary, setSummary] = useState({ totalMRR: 0, activeTenants: 0, trialTenants: 0, activeVendors: 0, totalOverdue: 0 });
  const [tenants, setTenants] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [activeTab, setActiveTab] = useState('supermarkets');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const [editingField, setEditingField] = useState({ type: null, id: null, field: null });
  const [editValue, setEditValue] = useState('');
  const [editNote, setEditNote] = useState('');


  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast({ show: false, message: '', type: 'success' }), 3000);
  };

  const fetchBilling = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get('/super-admin/billing');
      setSummary(res.data.summary);
      setTenants(res.data.tenants);
      setVendors(res.data.vendors);
    } catch (err) {
      console.error(err);
      showToast('Failed to load billing data', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchBilling();
  }, [fetchBilling]);

  const isOverdue = (nextBilling) => {
    if (!nextBilling) return false;
    const cutoff = new Date(nextBilling);
    cutoff.setDate(cutoff.getDate() + 7);
    return new Date() > cutoff;
  };

  const getLicenseBadge = (licenseExpiresAt, onTrial) => {
    if (!licenseExpiresAt) return null;
    const expiry = new Date(licenseExpiresAt);
    if (isNaN(expiry.getTime()) || expiry.getTime() === 0 || expiry.getFullYear() === 1970) return null;
    const now = new Date();
    const daysLeft = Math.floor((expiry - now) / (1000 * 60 * 60 * 24));

    if (onTrial) {
      if (daysLeft < 0) return { label: `Trial expired ${Math.abs(daysLeft)}d ago`, color: '#1d4ed8', bg: '#dbeafe' };
      return { label: `Trial ends in ${daysLeft}d`, color: '#1d4ed8', bg: '#dbeafe' };
    }

    if (daysLeft < 0) return { label: `Expired ${Math.abs(daysLeft)}d ago`, color: '#dc2626', bg: '#fee2e2' };
    if (daysLeft <= 3) return { label: `${daysLeft}d left`, color: '#dc2626', bg: '#fee2e2' };
    if (daysLeft <= 7) return { label: `${daysLeft}d left`, color: '#d97706', bg: '#fef3c7' };
    return { label: expiry.toLocaleDateString(), color: '#166534', bg: '#dcfce7' };
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Not set';
    const date = new Date(dateStr);
    if (isNaN(date.getTime()) || date.getTime() === 0 || date.getFullYear() === 1970) return 'Not set';
    return date.toLocaleDateString();
  };

  const handleMarkPaid = async (type, id) => {
    if (!window.confirm(`Mark this ${type} as paid?`)) return;
    try {
      const res = await api.post(`/super-admin/billing/${type}s/${id}/pay`);
      fetchBilling();
      showToast('Marked as paid' + (res.data.license_expires_at ? ` · License extended to ${new Date(res.data.license_expires_at).toLocaleDateString()}` : ''));
    } catch (err) {
      showToast('Failed to mark as paid', 'error');
    }
  };

  const applyTrial = async (type, id) => {
    const days = prompt('Enter number of trial days:', '14');
    if (!days) return;
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + parseInt(days));
    try {
      await api.post(`/super-admin/billing/${type}s/${id}/trial`, { trialEndDate: endDate.toISOString() });
      fetchBilling();
      showToast(`Trial applied until ${endDate.toLocaleDateString()}`);
    } catch (err) {
      showToast('Failed to apply trial', 'error');
    }
  };

  const clearOverride = async (vendorId) => {
    try {
      await api.post(`/super-admin/billing/vendors/${vendorId}/tier`, { tier: '', fee: 0, note: '' });
      fetchBilling();
      showToast('Reset to auto-billing');
    } catch (err) {
      showToast('Failed to clear override', 'error');
    }
  };

  const handleEditClick = (type, id, field, initialValue, initialNote = '') => {
    setEditingField({ type, id, field });
    setEditValue(initialValue);
    setEditNote(initialNote);
  };

  const cancelEdit = () => {
    setEditingField({ type: null, id: null, field: null });
    setEditValue('');
    setEditNote('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && editingField.field !== 'override_tier') saveInlineEdit();
    else if (e.key === 'Escape') cancelEdit();
  };

  const saveInlineEdit = async () => {
    const { type, id, field } = editingField;
    try {
      if (type === 'tenant') {
        if (field === 'monthly_fee') {
          await api.post(`/super-admin/billing/tenants/${id}/fee`, { fee: editValue });
        } else if (field === 'status') {
          await api.post(`/super-admin/billing/tenants/${id}/status`, { status: editValue });
        } else if (field === 'trial_ends_at') {
          await api.post(`/super-admin/billing/tenants/${id}/trial`, { trialEndDate: editValue });
        } else if (field === 'next_billing_date') {
          await api.post(`/super-admin/billing/tenants/${id}/billing-date`, { date: editValue });
        } else if (field === 'billing_cycle') {
          await api.post(`/super-admin/billing/tenants/${id}/billing-cycle`, { billing_cycle: editValue });
        }
      } else if (type === 'vendor') {
        if (field === 'override_fee') {
          const v = vendors.find(v => v.vendor_id === id);
          await api.post(`/super-admin/billing/vendors/${id}/tier`, {
            tier: v.subscription_tier || 'basic', fee: editValue, note: 'Manual fee override'
          });
        } else if (field === 'override_tier') {
          if (!editNote) { alert('Note is required when overriding a tier.'); return; }
          await api.post(`/super-admin/billing/vendors/${id}/tier`, {
            tier: editValue, fee: vendors.find(v => v.vendor_id === id).monthly_fee, note: editNote
          });
        } else if (field === 'status') {
          await api.post(`/super-admin/billing/vendors/${id}/status`, { status: editValue });
        } else if (field === 'next_billing_date') {
          await api.post(`/super-admin/billing/vendors/${id}/billing-date`, { date: editValue });
        } else if (field === 'billing_cycle') {
          await api.post(`/super-admin/billing/vendors/${id}/billing-cycle`, { billing_cycle: editValue });
        }
      }
      showToast('Saved');
      cancelEdit();
      fetchBilling();
    } catch (err) {
      showToast('Failed to save', 'error');
    }
  };

  const renderInlineEdit = (type, id, field, inputElement) => {
    if (editingField.type === type && editingField.id === id && editingField.field === field) {
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', border: '2px solid #3b82f6', borderRadius: '4px', padding: '2px', background: 'white' }}>
          {inputElement}
          <button onClick={saveInlineEdit} style={{ background: 'none', border: 'none', color: '#16a34a', cursor: 'pointer', padding: '2px' }}><Check size={16} /></button>
          <button onClick={cancelEdit} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', padding: '2px' }}><X size={16} /></button>
        </div>
      );
    }
    return null;
  };

  const getVendorTier = (v) => {
    if (v.tier_override && v.subscription_tier) {
      return { tier: v.subscription_tier.toUpperCase(), color: '#d97706', bg: '#fef3c7' };
    }
    let maxProducts = 0;
    if (v.products_per_supermarket) v.products_per_supermarket.forEach(sm => { if (sm.count > maxProducts) maxProducts = sm.count; });
    if (maxProducts >= 21) return { tier: 'ENTERPRISE', color: '#f8fafc', bg: '#0f172a' };
    if (maxProducts >= 11) return { tier: 'PREMIUM', color: '#ffffff', bg: '#7c3aed' };
    if (maxProducts >= 6)  return { tier: 'STANDARD', color: '#ffffff', bg: '#2563eb' };
    return { tier: 'BASIC', color: '#ffffff', bg: '#64748b' };
  };

  const CycleBadge = ({ cycle }) => (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: '3px',
      background: cycle === 'yearly' ? '#ede9fe' : '#f1f5f9',
      color: cycle === 'yearly' ? '#7c3aed' : '#475569',
      padding: '2px 8px', borderRadius: '20px', fontSize: '0.75rem', fontWeight: 600
    }}>
      <Clock size={10} />{cycle === 'yearly' ? 'Yearly' : 'Monthly'}
    </span>
  );

  const getStatusBadgeClass = (status) => {
    if (status === 'active') return 'status-ok';
    if (status === 'trial') return 'status-pending';
    if (status === 'read_only') return 'status-low'; // orange/amber
    if (status === 'suspended') return 'status-critical'; // red
    return '';
  };

  const AutoRenewBadge = ({ status }) => {
    if (!status) return null;
    const isSuccess = status === 'success';
    return (
        <span style={{
            display: 'inline-block', marginTop: '4px', padding: '2px 6px',
            fontSize: '0.65rem', fontWeight: 'bold', borderRadius: '4px', textTransform: 'uppercase',
            background: isSuccess ? '#dcfce7' : '#fee2e2',
            color: isSuccess ? '#166534' : '#991b1b',
            border: `1px solid ${isSuccess ? '#bbf7d0' : '#fecaca'}`
        }}>
            Auto-Renew {isSuccess ? '✓' : 'Failed'}
        </span>
    );
  };

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}><span className="spinner"></span> Loading Billing Data...</div>;

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ marginBottom: '0.25rem' }}>Billing &amp; Subscriptions</h1>
          <p style={{ color: 'var(--text-muted)' }}>Manage platform revenue and customer accounts</p>
        </div>
        <button
          className="btn btn-outline"
          onClick={() => fetchBilling(true)}
          disabled={refreshing}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <RefreshCw size={16} style={{ animation: refreshing ? 'spin 0.8s linear infinite' : 'none' }} />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid-cards">
        <div className="modern-stat-card" style={{ borderBottom: '4px solid #16A34A' }}>
          <div className="modern-stat-card-top">
            <div className="modern-stat-icon-wrapper" style={{ background: '#DCFCE7', color: '#16A34A' }}><DollarSign size={20} /></div>
            <span className="modern-stat-label">Total Platform MRR</span>
          </div>
          <p className="modern-stat-value">₦{summary.totalMRR ? summary.totalMRR.toLocaleString() : '0'}</p>
        </div>

        <div className="modern-stat-card" style={{ borderBottom: '4px solid #2563EB' }}>
          <div className="modern-stat-card-top">
            <div className="modern-stat-icon-wrapper" style={{ background: '#DBEAFE', color: '#2563EB' }}><Store size={20} /></div>
            <span className="modern-stat-label">Active Supermarkets</span>
          </div>
          <div>
            <p className="modern-stat-value">{summary.activeTenants}</p>
            <div style={{ color: 'var(--primary)', fontWeight: '600', fontSize: '0.85rem', marginTop: '0.25rem' }}>{summary.trialTenants} on trial</div>
          </div>
        </div>

        <div className="modern-stat-card" style={{ borderBottom: '4px solid #7C3AED' }}>
          <div className="modern-stat-card-top">
            <div className="modern-stat-icon-wrapper" style={{ background: '#EDE9FE', color: '#7C3AED' }}><Users size={20} /></div>
            <span className="modern-stat-label">Active Vendors</span>
          </div>
          <p className="modern-stat-value">{summary.activeVendors}</p>
        </div>

        <div className="modern-stat-card" style={{ borderBottom: summary.totalOverdue > 0 ? '4px solid #DC2626' : '4px solid #94A3B8' }}>
          <div className="modern-stat-card-top">
            <div className="modern-stat-icon-wrapper" style={{ background: summary.totalOverdue > 0 ? '#FEE2E2' : '#F1F5F9', color: summary.totalOverdue > 0 ? '#DC2626' : '#94A3B8' }}>
              <AlertTriangle size={20} />
            </div>
            <span className="modern-stat-label">Overdue Accounts</span>
          </div>
          <p className="modern-stat-value" style={{ color: summary.totalOverdue > 0 ? '#DC2626' : '#1E293B' }}>{summary.totalOverdue}</p>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--border)', marginBottom: '1.5rem' }}>
        {['supermarkets', 'vendors'].map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)} style={{
            background: 'none', border: 'none', padding: '1rem 0.5rem', fontSize: '1rem', fontWeight: '600', cursor: 'pointer',
            color: activeTab === tab ? 'var(--primary)' : 'var(--text-muted)',
            borderBottom: activeTab === tab ? '3px solid var(--primary)' : '3px solid transparent',
            textTransform: 'capitalize'
          }}>
            {tab === 'supermarkets' ? 'Supermarket Billing' : 'Vendor Billing'}
          </button>
        ))}
      </div>

      {/* ── Supermarket Table ───────────────────────────────────────────────── */}
      {activeTab === 'supermarkets' && (
        <div className="table-container billing-table-wrapper">
          <table className="billing-table">
            <thead>
              <tr>
                <th>Supermarket</th>
                <th>Contact Email</th>
                <th>Status</th>
                <th>Fee</th>
                <th>Billing Cycle</th>
                <th>License Expires</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tenants.map(t => {
                const overdue = isOverdue(t.next_billing_date);
                const isTrial = t.subscription_status === 'trial';
                const expiryDate = isTrial ? t.trial_ends_at : t.license_expires_at;
                const licenseBadge = getLicenseBadge(expiryDate, isTrial);
                return (
                  <tr key={t.tenant_id} style={{ background: overdue ? 'rgba(239,68,68,0.05)' : 'none' }}>
                    <td data-label="Supermarket">
                      <strong>{t.name}</strong><br />
                      <small>Joined: {formatDate(t.created_at)}</small>
                    </td>
                    <td data-label="Contact Email">{t.admin_email || 'N/A'}</td>

                    <td data-label="Status">
                      {editingField.type === 'tenant' && editingField.id === t.tenant_id && editingField.field === 'status' ? (
                        renderInlineEdit('tenant', t.tenant_id, 'status', (
                          <select autoFocus value={editValue} onChange={e => setEditValue(e.target.value)} onKeyDown={handleKeyDown} style={{ border: 'none', outline: 'none' }}>
                            <option value="active">Active</option>
                            <option value="trial">Trial</option>
                            <option value="read_only">Read Only</option>
                            <option value="suspended">Suspended</option>
                          </select>
                        ))
                      ) : (
                        <div onClick={() => handleEditClick('tenant', t.tenant_id, 'status', t.subscription_status)} style={{ cursor: 'pointer' }}>
                          <span className={`status-badge ${getStatusBadgeClass(t.subscription_status)}`}>
                            {t.subscription_status.replace('_', ' ')}
                          </span>
                        </div>
                      )}
                      {isTrial && (
                        <div style={{ marginTop: '0.25rem' }}>
                          {editingField.type === 'tenant' && editingField.id === t.tenant_id && editingField.field === 'trial_ends_at' ? (
                            renderInlineEdit('tenant', t.tenant_id, 'trial_ends_at', (
                              <input type="date" autoFocus value={editValue} onChange={e => setEditValue(e.target.value)} onKeyDown={handleKeyDown} style={{ border: 'none', outline: 'none', width: '100px' }} />
                            ))
                          ) : (
                            <div onClick={() => handleEditClick('tenant', t.tenant_id, 'trial_ends_at', t.trial_ends_at && t.trial_ends_at !== '1970-01-01' ? t.trial_ends_at.split('T')[0] : '')} style={{ fontSize: '0.75rem', cursor: 'pointer' }}>
                              Ends: {formatDate(t.trial_ends_at)}
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    <td data-label="Fee">
                      {editingField.type === 'tenant' && editingField.id === t.tenant_id && editingField.field === 'monthly_fee' ? (
                        renderInlineEdit('tenant', t.tenant_id, 'monthly_fee', (
                          <input type="number" autoFocus value={editValue} onChange={e => setEditValue(e.target.value)} onKeyDown={handleKeyDown} style={{ border: 'none', outline: 'none', width: '80px' }} />
                        ))
                      ) : (
                        <div onClick={() => handleEditClick('tenant', t.tenant_id, 'monthly_fee', parseFloat(t.monthly_fee || 0))} style={{ cursor: 'pointer', padding: '0.25rem 0' }}>
                          ₦{parseFloat(t.monthly_fee || 0).toLocaleString()}
                        </div>
                      )}
                    </td>

                    {/* Billing Cycle — inline editable */}
                    <td data-label="Billing Cycle">
                      {editingField.type === 'tenant' && editingField.id === t.tenant_id && editingField.field === 'billing_cycle' ? (
                        renderInlineEdit('tenant', t.tenant_id, 'billing_cycle', (
                          <select autoFocus value={editValue} onChange={e => setEditValue(e.target.value)} onKeyDown={handleKeyDown} style={{ border: 'none', outline: 'none' }}>
                            <option value="monthly">Monthly</option>
                            <option value="yearly">Yearly</option>
                          </select>
                        ))
                      ) : (
                        <div onClick={() => handleEditClick('tenant', t.tenant_id, 'billing_cycle', t.billing_cycle || 'monthly')} style={{ cursor: 'pointer' }}>
                          <CycleBadge cycle={t.billing_cycle || 'monthly'} />
                          {t.last_payment_date && <small style={{ display: 'block', marginTop: '2px' }}>Last: {formatDate(t.last_payment_date)}</small>}
                          {t.next_billing_date && (
                            <small style={{ display: 'block', color: overdue ? '#ef4444' : 'var(--text-muted)', fontWeight: overdue ? 'bold' : 'normal' }}>
                              Next: {formatDate(t.next_billing_date)}{overdue && ' (Overdue)'}
                            </small>
                          )}
                          <AutoRenewBadge status={t.last_auto_renew_status} />
                        </div>
                      )}
                    </td>

                    {/* License Expires */}
                    <td data-label="License Expires">
                      {licenseBadge ? (
                        <span style={{ background: licenseBadge.bg, color: licenseBadge.color, padding: '2px 8px', borderRadius: '20px', fontSize: '0.75rem', fontWeight: 600 }}>
                          {licenseBadge.label}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Not set</span>
                      )}
                    </td>

                    <td data-label="Actions" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {t.subscription_status === 'suspended' ? (
                        <button className="btn" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', background: '#10b981', color: 'white' }} onClick={() => handleEditClick('tenant', t.tenant_id, 'status', 'active', 'Reactivate') || setEditValue('active') || saveInlineEdit()}>
                           Reactivate
                        </button>
                      ) : (
                        <>
                          <button className="btn" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }} onClick={() => handleMarkPaid('tenant', t.tenant_id)}>
                            <DollarSign size={14} style={{ marginRight: '4px' }} /> Mark Paid
                          </button>
                          <button className="btn btn-outline" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }} onClick={() => applyTrial('tenant', t.tenant_id)}>
                            <Gift size={14} />
                          </button>
                          <button className="btn btn-outline" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', color: '#dc2626', borderColor: '#fca5a5' }} onClick={() => handleEditClick('tenant', t.tenant_id, 'status', 'suspended') || setEditValue('suspended') || saveInlineEdit()}>
                            Suspend
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
              {tenants.length === 0 && <tr><td colSpan="7" style={{ textAlign: 'center', padding: '2rem' }}>No supermarkets found.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Vendor Table ────────────────────────────────────────────────────── */}
      {activeTab === 'vendors' && (
        <div className="table-container billing-table-wrapper">
          <table className="billing-table">
            <thead>
              <tr>
                <th>Vendor Company</th>
                <th>Products per Supermarket</th>
                <th>Connections &amp; Tier</th>
                <th>Fee</th>
                <th>Billing Cycle</th>
                <th>License Expires</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {vendors.map(v => {
                const overdue = isOverdue(v.next_billing_date);
                const isTrial = v.status === 'trial';
                const expiryDate = isTrial ? v.trial_ends_at : v.license_expires_at;
                const tierInfo = getVendorTier(v);
                const licenseBadge = getLicenseBadge(expiryDate, isTrial);
                return (
                  <tr key={v.vendor_id} style={{ background: overdue ? 'rgba(239,68,68,0.05)' : 'none' }}>
                    <td data-label="Vendor Company">
                      <strong>{v.company_name}</strong><br />
                      <small>{v.email}</small>
                    </td>

                    <td data-label="Products per Supermarket">
                      <div style={{ fontSize: '0.85rem' }}>
                        {v.products_per_supermarket ? v.products_per_supermarket.map(sm => (
                          <div key={sm.name}>{sm.name}: {sm.count} products</div>
                        )) : 'No products'}
                        <div style={{ fontWeight: 'bold', marginTop: '4px' }}>Total: {v.total_products || 0} products</div>
                      </div>
                    </td>

                    <td data-label="Connections & Tier">
                      <div title={(v.connected_supermarket_names || []).join(', ')} style={{ cursor: 'help' }}>
                        {v.connected_supermarkets} Supermarkets
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
                        {editingField.type === 'vendor' && editingField.id === v.vendor_id && editingField.field === 'override_tier' ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', border: '2px solid #3b82f6', borderRadius: '4px', padding: '4px', background: 'white' }}>
                            <select autoFocus value={editValue} onChange={e => setEditValue(e.target.value)} style={{ border: '1px solid #ccc', outline: 'none' }}>
                              <option value="basic">Basic</option>
                              <option value="standard">Standard</option>
                              <option value="premium">Premium</option>
                              <option value="enterprise">Enterprise</option>
                            </select>
                            <input type="text" placeholder="Note required" value={editNote} onChange={e => setEditNote(e.target.value)} style={{ border: '1px solid #ccc', padding: '2px', fontSize: '0.75rem' }} />
                            <div style={{ display: 'flex', gap: '4px' }}>
                              <button onClick={saveInlineEdit} style={{ background: '#16a34a', border: 'none', color: 'white', cursor: 'pointer', padding: '2px 8px', borderRadius: '2px', fontSize: '0.75rem' }}>Save</button>
                              <button onClick={cancelEdit} style={{ background: '#dc2626', border: 'none', color: 'white', cursor: 'pointer', padding: '2px 8px', borderRadius: '2px', fontSize: '0.75rem' }}>Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <div onClick={() => handleEditClick('vendor', v.vendor_id, 'override_tier', v.subscription_tier || 'basic', v.tier_override_note || '')} style={{ cursor: 'pointer' }}>
                            <span className="status-badge" style={{ background: tierInfo.bg, color: tierInfo.color }}>{tierInfo.tier}</span>
                          </div>
                        )}
                        {v.tier_override && editingField.field !== 'override_tier' && (
                          <span className="status-badge" style={{ background: '#fef3c7', color: '#d97706', fontSize: '0.65rem', padding: '0.1rem 0.4rem' }}>OVERRIDE</span>
                        )}
                      </div>
                    </td>

                    <td data-label="Fee">
                      {editingField.type === 'vendor' && editingField.id === v.vendor_id && editingField.field === 'override_fee' ? (
                        renderInlineEdit('vendor', v.vendor_id, 'override_fee', (
                          <input type="number" autoFocus value={editValue} onChange={e => setEditValue(e.target.value)} onKeyDown={handleKeyDown} style={{ border: 'none', outline: 'none', width: '80px' }} />
                        ))
                      ) : (
                        <div onClick={() => handleEditClick('vendor', v.vendor_id, 'override_fee', parseFloat(v.monthly_fee || 0))} style={{ cursor: 'pointer', padding: '0.25rem 0' }}>
                          ₦{parseFloat(v.monthly_fee || 0).toLocaleString()}
                          {v.tier_override && <span style={{ marginLeft: '4px', background: '#fef3c7', color: '#d97706', fontSize: '0.65rem', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>Override</span>}
                        </div>
                      )}
                      {v.tier_override && (
                        <button onClick={() => clearOverride(v.vendor_id)} style={{ marginTop: '4px', background: 'none', border: '1px solid #16a34a', color: '#16a34a', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '0.75rem' }}>
                          Reset to Auto
                        </button>
                      )}
                      {v.tier_override_note && <div style={{ fontSize: '0.75rem', marginTop: '4px', color: '#f59e0b' }}>Note: {v.tier_override_note}</div>}
                    </td>

                    {/* Billing Cycle — inline editable */}
                    <td data-label="Billing Cycle">
                      {editingField.type === 'vendor' && editingField.id === v.vendor_id && editingField.field === 'billing_cycle' ? (
                        renderInlineEdit('vendor', v.vendor_id, 'billing_cycle', (
                          <select autoFocus value={editValue} onChange={e => setEditValue(e.target.value)} onKeyDown={handleKeyDown} style={{ border: 'none', outline: 'none' }}>
                            <option value="monthly">Monthly</option>
                            <option value="yearly">Yearly</option>
                          </select>
                        ))
                      ) : (
                        <div onClick={() => handleEditClick('vendor', v.vendor_id, 'billing_cycle', v.billing_cycle || 'monthly')} style={{ cursor: 'pointer' }}>
                          <CycleBadge cycle={v.billing_cycle || 'monthly'} />
                          {v.last_payment_date && <small style={{ display: 'block', marginTop: '2px' }}>Last: {formatDate(v.last_payment_date)}</small>}
                          {v.next_billing_date && (
                            <small style={{ display: 'block', color: overdue ? '#ef4444' : 'var(--text-muted)', fontWeight: overdue ? 'bold' : 'normal' }}>
                              Next: {formatDate(v.next_billing_date)}{overdue && ' (Overdue)'}
                            </small>
                          )}
                          <AutoRenewBadge status={v.last_auto_renew_status} />
                        </div>
                      )}
                    </td>

                    {/* License Expires */}
                    <td data-label="License Expires">
                      {licenseBadge ? (
                        <span style={{ background: licenseBadge.bg, color: licenseBadge.color, padding: '2px 8px', borderRadius: '20px', fontSize: '0.75rem', fontWeight: 600 }}>
                          {licenseBadge.label}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Not set</span>
                      )}
                    </td>

                    <td data-label="Actions" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {v.status === 'suspended' ? (
                        <button className="btn" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', background: '#10b981', color: 'white' }} onClick={() => handleEditClick('vendor', v.vendor_id, 'status', 'active', 'Reactivate') || setEditValue('active') || saveInlineEdit()}>
                           Reactivate
                        </button>
                      ) : (
                        <>
                          <button className="btn" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }} onClick={() => handleMarkPaid('vendor', v.vendor_id)}>
                            <DollarSign size={14} style={{ marginRight: '4px' }} /> Mark Paid
                          </button>
                          <button className="btn btn-outline" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }} onClick={() => applyTrial('vendor', v.vendor_id)}>
                            <Gift size={14} />
                          </button>
                          <button className="btn btn-outline" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', color: '#dc2626', borderColor: '#fca5a5' }} onClick={() => handleEditClick('vendor', v.vendor_id, 'status', 'suspended') || setEditValue('suspended') || saveInlineEdit()}>
                            Suspend
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
              {vendors.length === 0 && <tr><td colSpan="7" style={{ textAlign: 'center', padding: '2rem' }}>No vendors found.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* Toast */}
      {toast.show && (
        <div style={{
          position: 'fixed', bottom: '20px', right: '20px',
          background: toast.type === 'error' ? '#ef4444' : '#22c55e',
          color: 'white', padding: '10px 20px', borderRadius: '4px',
          boxShadow: '0 4px 6px rgba(0,0,0,0.1)', zIndex: 1000,
          display: 'flex', alignItems: 'center', gap: '8px',
          animation: 'fade-in-up 0.3s ease-out'
        }}>
          {toast.type === 'error' ? <X size={16} /> : <Check size={16} />}
          {toast.message}
        </div>
      )}
      <style>{`
        @keyframes fade-in-up {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};

export default SuperAdminBilling;
