import React, { useEffect, useState } from 'react';
import { Plus, Ban, Gift } from 'lucide-react';
import api from '../../utils/api';

const SuperAdminHome = () => {
  const [tenants, setTenants] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({ name: '', address: '', admin_name: '', admin_email: '' });

  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminFormData, setAdminFormData] = useState({ name: '', email: '', password: '' });
  
  const [savingTenant, setSavingTenant] = useState(false);
  const [savingAdmin, setSavingAdmin] = useState(false);

  const fetchTenants = () => {
    api.get('/super-admin/tenants').then(res => setTenants(res.data)).catch(console.error);
  };

  useEffect(() => {
    fetchTenants();
  }, []);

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
      } catch (err) {
        alert('Failed to suspend');
      }
    }
  };

  const handleActivate = async (tenantId) => {
    if(window.confirm('Activate this tenant?')) {
      try {
        await api.put(`/super-admin/tenants/${tenantId}/activate`);
        fetchTenants();
      } catch (err) {
        alert('Failed to activate');
      }
    }
  };

  const handleFreeTrial = async (tenantId) => {
    try {
      await api.post(`/super-admin/tenants/${tenantId}/trial`);
      fetchTenants();
      alert('14-day free trial applied!');
    } catch (err) {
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
