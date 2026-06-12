import React, { useEffect, useState, useCallback } from 'react';
import { getStaff, inviteStaff, deactivateStaff, reactivateStaff, resendStaffInvite } from '../../utils/api';
import { Plus, UserMinus, UserCheck, Mail, RefreshCw, Clock } from 'lucide-react';

const StaffManagement = () => {
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '' });

  const fetchStaff = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await getStaff();
      setStaff(data);
    } catch (err) {
      console.error('Failed to fetch staff:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await inviteStaff(formData);
      setShowModal(false);
      setFormData({ name: '', email: '' });
      fetchStaff(true);
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleResend = async (inviteId) => {
    if (window.confirm('Resend invitation email to this staff member?')) {
      try {
        await resendStaffInvite(inviteId);
        alert('Invitation resent successfully!');
        fetchStaff(true);
      } catch (err) {
        alert(err.message);
      }
    }
  };

  const handleDeactivate = async (userId) => {
    if (window.confirm('Suspend this staff member? They will no longer be able to log in.')) {
      try {
        await deactivateStaff(userId);
        fetchStaff(true);
      } catch (err) {
        alert(err.message);
      }
    }
  };

  const handleReactivate = async (userId) => {
    if (window.confirm('Reactivate this staff member?')) {
      try {
        await reactivateStaff(userId);
        fetchStaff(true);
      } catch (err) {
        alert(err.message);
      }
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const activeStaff = staff.filter(s => !s.is_pending);
  const pendingStaff = staff.filter(s => s.is_pending);

  if (loading) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <span className="spinner" style={{ borderTopColor: 'var(--primary)', borderColor: 'rgba(92,59,138,0.2)' }}></span> Loading staff...
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <h1 style={{ margin: 0 }}>Staff Accounts</h1>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button
            className="btn btn-outline"
            onClick={() => fetchStaff(true)}
            disabled={refreshing}
            title="Refresh staff list"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <RefreshCw size={16} style={{ animation: refreshing ? 'spin 0.8s linear infinite' : 'none' }} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
          <button className="btn" onClick={() => setShowModal(true)}>
            <Plus size={18} /> Invite Staff
          </button>
        </div>
      </div>

      {/* Active Staff Table */}
      <p className="section-heading" style={{ marginBottom: '1rem' }}>
        Active Staff ({activeStaff.length})
      </p>

      {activeStaff.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2rem', marginBottom: '2rem', color: 'var(--text-muted)' }}>
          No staff members yet. Invite your first staff member above.
        </div>
      ) : (
        <div className="table-container" style={{ marginBottom: '2rem' }}>
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Status</th>
                <th>Date Joined</th>
                <th>Last Login</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {activeStaff.map(s => (
                <tr key={s.user_id}>
                  <td data-label="Name"><strong>{s.name}</strong></td>
                  <td data-label="Email">{s.email}</td>
                  <td data-label="Status">
                    {s.status === 'active' ? (
                      <span className="status-badge status-ok">
                        <span className="status-dot"></span> Active
                      </span>
                    ) : (
                      <span className="status-badge" style={{ background: '#F1F5F9', color: '#64748B' }}>
                        <span className="status-dot" style={{ background: '#94A3B8' }}></span> Suspended
                      </span>
                    )}
                  </td>
                  <td data-label="Date Joined">{formatDate(s.created_at)}</td>
                  <td data-label="Last Login">{formatDate(s.last_login)}</td>
                  <td data-label="Actions">
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {s.status === 'active' ? (
                        <button
                          className="btn btn-danger"
                          onClick={() => handleDeactivate(s.user_id)}
                          title="Suspend staff member"
                          style={{ fontSize: '0.8rem', padding: '0.4rem 0.75rem' }}
                        >
                          <UserMinus size={14} /> Suspend
                        </button>
                      ) : (
                        <button
                          className="btn"
                          onClick={() => handleReactivate(s.user_id)}
                          title="Reactivate staff member"
                          style={{ fontSize: '0.8rem', padding: '0.4rem 0.75rem', background: '#16A34A' }}
                        >
                          <UserCheck size={14} /> Reactivate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pending Invitations */}
      {pendingStaff.length > 0 && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
            <Clock size={16} style={{ color: '#D97706' }} />
            <p className="section-heading" style={{ margin: 0, color: '#D97706' }}>
              Pending Invitations ({pendingStaff.length})
            </p>
          </div>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Name (as invited)</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th>Invite Sent</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pendingStaff.map(s => (
                  <tr key={`pending-${s.user_id}`} style={{ background: '#FFFBEB' }}>
                    <td data-label="Name">{s.name}</td>
                    <td data-label="Email">{s.email}</td>
                    <td data-label="Status">
                      <span className="status-badge" style={{ background: '#FEF3C7', color: '#D97706' }}>
                        <span className="status-dot" style={{ background: '#D97706' }}></span> Pending
                      </span>
                    </td>
                    <td data-label="Invite Sent">{formatDate(s.created_at)}</td>
                    <td data-label="Actions">
                      <button
                        className="btn btn-outline"
                        onClick={() => handleResend(s.user_id)}
                        title="Resend invitation email"
                        style={{ fontSize: '0.8rem', padding: '0.4rem 0.75rem' }}
                      >
                        <Mail size={14} /> Resend Invite
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Invite Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2>Invite Staff Member</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>&times;</button>
            </div>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
              An email with a secure setup link will be sent to the staff member. The link expires in 72 hours.
            </p>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Full Name</label>
                <input
                  required
                  className="form-control"
                  type="text"
                  placeholder="e.g. Jane Smith"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Email Address</label>
                <input
                  required
                  className="form-control"
                  type="email"
                  placeholder="e.g. jane@example.com"
                  value={formData.email}
                  onChange={e => setFormData({ ...formData, email: e.target.value })}
                />
              </div>
              <button
                type="submit"
                className="btn"
                style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', marginTop: '0.5rem' }}
                disabled={saving}
              >
                {saving ? <><span className="spinner"></span> Sending...</> : 'Send Invite'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StaffManagement;
