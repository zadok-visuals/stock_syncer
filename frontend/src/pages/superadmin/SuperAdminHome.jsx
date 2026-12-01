import { useEffect, useState } from 'react';
import { Plus, Ban, Gift, Check, Clock } from 'lucide-react';
import api from '../../utils/api';

const SuperAdminHome = () => {
  const [tenants, setTenants] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({ name: '', address: '', admin_name: '', admin_email: '' });

  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminFormData, setAdminFormData] = useState({ name: '', email: '', password: '' });
  
  const [savingTenant, setSavingTenant] = useState(false);
  const [savingAdmin, setSavingAdmin] = useState(false);

  const [pending, setPending] = useState([]);
  const [approving, setApproving] = useState(null);
  // tenant_id -> confirmation text, shown in place of the card's button for a
  // moment before the card is dropped from the list.
  const [approved, setApproved] = useState({});

  const fetchTenants = () => {
    api.get('/super-admin/tenants').then(res => setTenants(res.data)).catch(console.error);
  };

  const fetchPending = () => {
    api.get('/super-admin/pending-tenants').then(res => setPending(res.data)).catch(console.error);
  };

  useEffect(() => {
    fetchTenants();
    fetchPending();
  }, []);

  const handleApprove = async (tenantId) => {
    setApproving(tenantId);
    try {
      const res = await api.post(`/super-admin/tenants/${tenantId}/approve`);
      setApproved(prev => ({
        ...prev,
        // The endpoint reports whether the welcome email actually went out, so
        // the confirmation does not claim a send that failed.
        [tenantId]: res.data?.emailSent === false ? 'Approved — email could not be sent' : 'Approved and email sent',
      }));
      // Leave the confirmation up briefly, then drop the card and refresh the
      // main tenant list so the newly approved store appears there.
      setTimeout(() => {
        setPending(prev => prev.filter(t => t.tenant_id !== tenantId));
        setApproved(prev => {
          const next = { ...prev };
          delete next[tenantId];
          return next;
        });
        fetchTenants();
      }, 2500);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to approve this store');
    } finally {
      setApproving(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSavingTenant(true);
    try {
      await api.post('/super-admin/tenants', formData);
      setShowModal(false);
      setFormData({ name: '', address: '', admin_name: '', admin_email: '' });
      fetchTenants();
      alert('Tenant created and admin invited!');
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to create tenant');
    } finally {
      setSavingTenant(false);
    }
  };

  const handleAdminSubmit = async (e) => {
    e.preventDefault();
    setSavingAdmin(true);
    try {
      await api.post('/super-admin/admins', adminFormData);
      setShowAdminModal(false);
      setAdminFormData({ name: '', email: '', password: '' });
      alert('Additional Super Admin created successfully!');
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to create Super Admin');
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleDeactivate = async (tenantId) => {
    if(window.confirm('Suspend this tenant?')) {
      try {
        await api.put(`/super-admin/tenants/${tenantId}/deactivate`);
        fetchTenants();
      } catch {
        alert('Failed to suspend');
      }
    }
  };

  const handleActivate = async (tenantId) => {
    if(window.confirm('Activate this tenant?')) {
      try {
        await api.put(`/super-admin/tenants/${tenantId}/activate`);
        fetchTenants();
      } catch {
        alert('Failed to activate');
      }
    }
  };

  const handleFreeTrial = async (tenantId) => {
    try {
      await api.post(`/super-admin/tenants/${tenantId}/trial`);
      fetchTenants();
      alert('14-day free trial applied!');
    } catch {
      alert('Failed to apply free trial');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <h1>Super Admin Dashboard</h1>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <button className="btn" style={{ background: 'var(--text-muted)' }} onClick={() => setShowAdminModal(true)}>
            <Plus size={18} /> New Super Admin
          </button>
          <button className="btn" onClick={() => setShowModal(true)}>
            <Plus size={18} /> New Tenant
          </button>
        </div>
      </div>

      {/*
        Pending approvals. Self-registered stores land here and cannot reach
        any protected route until approved, so this sits above the tenant
        table. With nothing pending the whole section is hidden rather than
        showing an empty state.
      */}
      {pending.length > 0 && (
        <div style={{ marginBottom: '2rem' }}>
          <h2 style={{ fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
            <Clock size={18} /> Pending approvals
            <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.9rem' }}>
              · {pending.length} store{pending.length !== 1 ? 's' : ''} waiting
            </span>
          </h2>

          <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
            {pending.map(t => (
              <div key={t.tenant_id} className="card" style={{ padding: '1.25rem' }}>
                <h3 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem' }}>{t.name}</h3>

                <dl style={{ margin: 0, fontSize: '0.875rem', display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '0.35rem 0.75rem' }}>
                  <dt style={{ color: 'var(--text-muted)' }}>Admin</dt>
                  <dd style={{ margin: 0 }}>{t.admin_name || '—'}</dd>

                  <dt style={{ color: 'var(--text-muted)' }}>Email</dt>
                  <dd style={{ margin: 0, wordBreak: 'break-all' }}>{t.admin_email || '—'}</dd>

                  <dt style={{ color: 'var(--text-muted)' }}>Phone</dt>
                  <dd style={{ margin: 0 }}>{t.phone || '—'}</dd>

                  {t.rc_number && (
                    <>
                      <dt style={{ color: 'var(--text-muted)' }}>RC number</dt>
                      <dd style={{ margin: 0 }}>{t.rc_number}</dd>
                    </>
                  )}

                  <dt style={{ color: 'var(--text-muted)' }}>Signed up</dt>
                  <dd style={{ margin: 0 }}>{new Date(t.created_at).toLocaleDateString()}</dd>
                </dl>

                <div style={{ marginTop: '1.1rem' }}>
                  {approved[t.tenant_id] ? (
                    <span style={{ color: 'var(--success, #16a34a)', fontWeight: 600, fontSize: '0.875rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Check size={16} /> {approved[t.tenant_id]}
                    </span>
                  ) : (
                    <button
                      className="btn btn-success"
                      style={{ background: 'var(--success, #16a34a)', color: 'white' }}
                      onClick={() => handleApprove(t.tenant_id)}
                      disabled={approving === t.tenant_id}
                    >
                      {approving === t.tenant_id ? (
                        <><span className="spinner"></span> Approving...</>
                      ) : (
                        <><Check size={16} /> Approve</>
                      )}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Supermarket Name</th>
              <th>Status</th>
              <th>Vendors</th>
              <th>Products</th>
              <th>Joined Date</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {tenants.map(t => (
              <tr key={t.tenant_id}>
                <td data-label="Supermarket Name">{t.name}</td>
                <td data-label="Status">
                  <span className={`status-badge ${t.subscription_status === 'active' ? 'status-ok' : 'status-critical'}`}>
                    {t.subscription_status}
                  </span>
                </td>
                <td data-label="Vendors">{t.vendor_count}</td>
                <td data-label="Products">{t.product_count}</td>
                <td data-label="Joined Date">{new Date(t.created_at).toLocaleDateString()}</td>
                <td data-label="Actions" style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="btn" style={{ background: 'var(--primary-light)', color: 'white' }} onClick={() => handleFreeTrial(t.tenant_id)}>
                    <Gift size={16} /> Trial
                  </button>
                  {t.subscription_status === 'active' ? (
                    <button className="btn btn-danger" onClick={() => handleDeactivate(t.tenant_id)}>
                      <Ban size={16} /> Suspend
                    </button>
                  ) : (
                    <button className="btn btn-success" style={{ background: 'var(--success)', color: 'white' }} onClick={() => handleActivate(t.tenant_id)}>
                      Activate
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2>Add Supermarket Tenant</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>&times;</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Supermarket Name</label>
                <input required className="form-control" type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Address</label>
                <input required className="form-control" type="text" value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Admin Name</label>
                <input required className="form-control" type="text" value={formData.admin_name} onChange={e => setFormData({...formData, admin_name: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Admin Email</label>
                <input required className="form-control" type="email" value={formData.admin_email} onChange={e => setFormData({...formData, admin_email: e.target.value})} />
              </div>
              <button type="submit" className="btn" style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' }} disabled={savingTenant}>
                {savingTenant ? (
                  <><span className="spinner"></span> Creating...</>
                ) : (
                  'Create & Send Invite'
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {showAdminModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2>Add Super Admin</h2>
              <button className="modal-close" onClick={() => setShowAdminModal(false)}>&times;</button>
            </div>
            <form onSubmit={handleAdminSubmit}>
              <div className="form-group">
                <label>Admin Name</label>
                <input required className="form-control" type="text" value={adminFormData.name} onChange={e => setAdminFormData({...adminFormData, name: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Email Address</label>
                <input required className="form-control" type="email" value={adminFormData.email} onChange={e => setAdminFormData({...adminFormData, email: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Password</label>
                <input required className="form-control" type="password" value={adminFormData.password} onChange={e => setAdminFormData({...adminFormData, password: e.target.value})} />
              </div>
              <button type="submit" className="btn" style={{ width: '100%', background: 'var(--danger-color, #dc3545)', display: 'flex', justifyContent: 'center', alignItems: 'center' }} disabled={savingAdmin}>
                {savingAdmin ? (
                  <><span className="spinner"></span> Creating...</>
                ) : (
                  'Create Super Admin'
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuperAdminHome;
