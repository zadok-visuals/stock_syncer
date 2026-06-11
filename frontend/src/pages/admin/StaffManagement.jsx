import React, { useEffect, useState } from 'react';
import { getStaff, inviteStaff, deactivateStaff } from '../../utils/api';
import { Plus, Ban } from 'lucide-react';

const StaffManagement = () => {
  const [staff, setStaff] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '' });

  const fetchStaff = () => getStaff().then(setStaff).catch(console.error);

  useEffect(() => {
    fetchStaff();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await inviteStaff(formData);
      setShowModal(false);
      setFormData({ name: '', email: '' });
      fetchStaff();
    } catch (err) {
      alert(err.message);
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
              <th>Role</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {staff.map(s => (
              <tr key={s.user_id}>
                <td>{s.name}</td>
                <td>{s.email}</td>
                <td>{s.role}</td>
                <td>
                  <span className={`status-badge ${s.status === 'active' ? 'status-ok' : 'status-critical'}`}>
                    <span className="status-dot"></span>
                    {s.status}
                  </span>
                </td>
                <td>
                  {s.status === 'active' && (
                    <button className="btn btn-danger" onClick={() => handleDeactivate(s.user_id)}>
                      <Ban size={16} /> Deactivate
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
              <button type="submit" className="btn" style={{ width: '100%' }}>Send Invite</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StaffManagement;
