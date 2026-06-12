import React, { useEffect, useState } from 'react';
import { getVendors, addVendor, suspendVendor, resendVendorInvite } from '../../utils/api';
import { Plus, Ban, Mail } from 'lucide-react';

const VendorManagement = () => {
  const [vendors, setVendors] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({ company_name: '', contact_name: '', email: '', phone: '' });

  const fetchVendors = () => getVendors().then(setVendors).catch(console.error);

  useEffect(() => {
    fetchVendors();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await addVendor(formData);
      setShowModal(false);
      setFormData({ company_name: '', contact_name: '', email: '', phone: '' });
      fetchVendors();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSuspend = async (vendorId) => {
    if(window.confirm('Suspend this vendor?')) {
      try {
        await suspendVendor(vendorId);
        fetchVendors();
      } catch (err) {
        alert(err.message);
      }
    }
  };

  const handleResend = async (vendorId) => {
    if(window.confirm('Resend invitation email to this vendor?')) {
      try {
        await resendVendorInvite(vendorId);
        alert('Invitation resent successfully!');
      } catch (err) {
        alert(err.message);
      }
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h1>Vendor Management</h1>
        <button className="btn" onClick={() => setShowModal(true)}>
          <Plus size={18} /> Add Vendor
        </button>
      </div>

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Company</th>
              <th>Contact Name</th>
              <th>Email</th>
              <th>Status</th>
              <th>Products</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {vendors.map(v => (
              <tr key={v.vendor_id}>
                <td data-label="Company">{v.company_name}</td>
                <td data-label="Contact Name">{v.contact_name}</td>
                <td data-label="Email">{v.email}</td>
                <td data-label="Status">
                  <span className={`status-badge ${v.link_status === 'active' ? 'status-ok' : 'status-critical'}`}>
                    <span className="status-dot"></span>
                    {v.link_status}
                  </span>
                </td>
                <td data-label="Products">{v.products_count}</td>
                <td data-label="Actions">
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button className="btn btn-outline" onClick={() => handleResend(v.vendor_id)} title="Resend Invite">
                      <Mail size={16} />
                    </button>
                    {v.link_status === 'active' && (
                      <button className="btn btn-danger" onClick={() => handleSuspend(v.vendor_id)} title="Suspend">
                        <Ban size={16} />
                      </button>
                    )}
                  </div>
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
              <h2>Add Vendor</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>&times;</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Company Name</label>
                <input required className="form-control" type="text" value={formData.company_name} onChange={e => setFormData({...formData, company_name: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Contact Name</label>
                <input className="form-control" type="text" value={formData.contact_name} onChange={e => setFormData({...formData, contact_name: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Email</label>
                <input required className="form-control" type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Phone</label>
                <input className="form-control" type="text" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
              </div>
              <button type="submit" className="btn" style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' }} disabled={saving}>
                {saving ? (
                  <><span className="spinner"></span> Saving...</>
                ) : (
                  'Send Invite & Save'
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default VendorManagement;
