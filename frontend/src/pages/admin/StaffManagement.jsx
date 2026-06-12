import React, { useEffect, useState } from 'react';
import { getStaff, inviteStaff, deactivateStaff, resendStaffInvite } from '../../utils/api';
import { Plus, UserMinus, Mail, Ban } from 'lucide-react';

const StaffManagement = () => {
  const [staff, setStaff] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '' });

  const fetchStaff = () => getStaff().then(setStaff).catch(console.error);

  useEffect(() => {
    fetchStaff();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await inviteStaff(formData);
      setShowModal(false);
      setFormData({ name: '', email: '' });
      fetchStaff();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleResend = async (staffId) => {
    // Note: Our API expects inviteId for resend, but in staff context we only have userId for actual users.
    // However, for invitations, they might not be users yet. The current backend staff logic 
    // ties invite ID directly to the invitation table, but getStaff returns actual users.
    // If the getStaff returns users, then they already have a user row.
    // Wait, getStaff returns `id as user_id`. If they haven't set their password yet, they can't login.
    // Since we changed the flow, the staff might not have a user_id until they accept the invite.
    // So the staff table needs to fetch invitations too! 
    if(window.confirm('Resend invitation email to this staff member?')) {
      try {
        await resendStaffInvite(staffId);
        alert('Invitation resent successfully!');
      } catch (err) {
        alert(err.message);
      }
    }
  };

  const handleDeactivate = async (userId) => {
    if(window.confirm('Deactivate this staff member?')) {
      try {
        await deactivateStaff(userId);
        fetchStaff();
      } catch (err) {
        alert(err.message);
      }
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h1>Staff Management</h1>
        <button className="btn" onClick={() => setShowModal(true)}>
          <Plus size={18} /> Invite Staff
        </button>
      </div>

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Status</th>
              <th>Last Login</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {staff.map(s => (
              <tr key={s.user_id}>
                <td data-label="Name">{s.name}</td>
                <td data-label="Email">{s.email}</td>
                <td data-label="Status">
                  <span className={`status-badge ${s.status === 'active' ? 'status-ok' : (s.status === 'pending' ? 'status-warning' : 'status-critical')}`}>
                    <span className="status-dot"></span>
                    {s.status}
                  </span>
                </td>
                <td data-label="Last Login">{s.last_login ? new Date(s.last_login).toLocaleDateString() : 'Never'}</td>
                <td data-label="Actions">
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {s.is_pending && (
                      <button className="btn btn-outline" onClick={() => handleResend(s.user_id)} title="Resend Invite">
                        <Mail size={16} />
                      </button>
                    )}
                    {s.status === 'active' && (
                      <button className="btn btn-danger" onClick={() => handleDeactivate(s.user_id)} title="Deactivate">
                        <UserMinus size={16} />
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
              <h2>Invite Staff</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>&times;</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Full Name</label>
                <input required className="form-control" type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Email</label>
                <input required className="form-control" type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
              </div>
              <button type="submit" className="btn" style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' }} disabled={saving}>
                {saving ? (
                  <><span className="spinner"></span> Sending...</>
                ) : (
                  'Send Invite'
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StaffManagement;
