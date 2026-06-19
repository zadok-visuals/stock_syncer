import React, { useEffect, useState, useRef, useCallback } from 'react';
import { getVendors, addVendor, suspendVendor, resendVendorInvite, updateVendorEmail, bulkUploadVendorsCSV } from '../../utils/api';
import { Plus, Ban, Mail, RefreshCw, Eye, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import CsvMappingModal from '../../components/CsvMappingModal';

const VendorManagement = () => {
  const [vendors, setVendors] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(null); // vendor id
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(null);
  const [showMapping, setShowMapping] = useState(false);
  const [importSummary, setImportSummary] = useState(null);
  const fileInputRef = useRef(null);
  const [formData, setFormData] = useState({ company_name: '', contact_name: '', email: '', phone: '' });
  const [emailData, setEmailData] = useState({ email: '', contact_name: '', phone: '' });
  
  const navigate = useNavigate();

  const fetchVendors = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const data = await getVendors();
      setVendors(data);
    } catch (err) {
      console.error(err);
    } finally {
      if (isManualRefresh) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchVendors();
    // Setup window focus listener for non-cached feel
    const onFocus = () => fetchVendors();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [fetchVendors]);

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

  const handleEmailSubmit = async (e, sendInvite) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateVendorEmail(showEmailModal, { ...emailData, sendInvite });
      setShowEmailModal(null);
      setEmailData({ email: '', contact_name: '', phone: '' });
      fetchVendors();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openEmailModal = (vendor) => {
    setEmailData({ email: vendor.email || '', contact_name: vendor.contact_name || '', phone: vendor.phone || '' });
    setShowEmailModal(vendor.vendor_id);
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

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadingFile(file);
    setShowMapping(true);
    e.target.value = null;
  };

  const handleMappingConfirm = async (mappedFile) => {
    setShowMapping(false);
    setUploadingFile(null);
    setUploading(true);
    try {
      const response = await bulkUploadVendorsCSV(mappedFile);
      setImportSummary(response.summary);
      fetchVendors();
    } catch (err) {
      alert(err.message);
    } finally {
      setUploading(false);
    }
  };

  const getStatusBadge = (status) => {
    switch(status) {
      case 'pending_invite': return <span className="status-badge" style={{ backgroundColor: '#f3f4f6', color: '#374151' }}>Invite Pending</span>;
      case 'invited': return <span className="status-badge" style={{ backgroundColor: '#fef3c7', color: '#92400e' }}>Invite Sent</span>;
      case 'active': return <span className="status-badge status-ok">Active</span>;
      case 'suspended': return <span className="status-badge status-critical">Suspended</span>;
      case 'read_only': return <span className="status-badge" style={{ backgroundColor: '#ffedd5', color: '#c2410c' }}>Payment Overdue</span>;
      default: return <span className="status-badge">{status}</span>;
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <h1 style={{ margin: 0 }}>Vendor Management</h1>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            className="btn btn-outline"
            onClick={() => fetchVendors(true)}
            disabled={refreshing}
            title="Refresh vendors"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <RefreshCw size={16} style={{ animation: refreshing ? 'spin 0.8s linear infinite' : 'none' }} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
          
          <button className="btn btn-outline" onClick={() => fileInputRef.current.click()} disabled={uploading}>
            {uploading ? <span className="spinner"></span> : <Upload size={18} />} Import Vendors from CSV
          </button>
          <input type="file" ref={fileInputRef} style={{ display: 'none' }} accept=".csv" onChange={handleFileUpload} />
          
          <button className="btn" onClick={() => setShowModal(true)}>
            <Plus size={18} /> Add Vendor
          </button>
        </div>
      </div>

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Company</th>
              <th>Contact Name</th>
              <th>Email</th>
              <th>Status</th>
              <th>Joined</th>
              <th>Last Login</th>
              <th>Products</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {vendors.map(v => (
              <tr key={v.vendor_id}>
                <td data-label="Company">{v.company_name}</td>
                <td data-label="Contact Name">{v.contact_name || '-'}</td>
                <td data-label="Email">{v.email || '-'}</td>
                <td data-label="Status">{getStatusBadge(v.link_status)}</td>
                <td data-label="Joined">{v.joined_date ? new Date(v.joined_date).toLocaleDateString() : '-'}</td>
                <td data-label="Last Login">{v.last_login ? new Date(v.last_login).toLocaleDateString() : '-'}</td>
                <td data-label="Products">{v.products_count}</td>
                <td data-label="Actions">
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button className="btn btn-outline" onClick={() => navigate('/dashboard/products', { state: { vendorId: v.vendor_id } })} title="View Products">
                      <Eye size={16} />
                    </button>
                    {v.link_status === 'pending_invite' && (
                      <button className="btn" onClick={() => openEmailModal(v)}>Add Email & Invite</button>
                    )}
                    {v.link_status === 'invited' && (
                      <button className="btn btn-outline" onClick={() => handleResend(v.vendor_id)} title="Resend Invite">
                        <Mail size={16} />
                      </button>
                    )}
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

      {showEmailModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2>Add Email & Send Invite</h2>
              <button className="modal-close" onClick={() => setShowEmailModal(null)}>&times;</button>
            </div>
            <form>
              <div className="form-group">
                <label>Contact Name</label>
                <input className="form-control" type="text" value={emailData.contact_name} onChange={e => setEmailData({...emailData, contact_name: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Email Address *</label>
                <input required className="form-control" type="email" value={emailData.email} onChange={e => setEmailData({...emailData, email: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Phone</label>
                <input className="form-control" type="text" value={emailData.phone} onChange={e => setEmailData({...emailData, phone: e.target.value})} />
              </div>
              <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem' }}>
                <button type="button" className="btn btn-outline" style={{ flex: 1 }} disabled={saving} onClick={(e) => handleEmailSubmit(e, false)}>
                  Save Without Sending
                </button>
                <button type="submit" className="btn" style={{ flex: 1 }} disabled={saving || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailData.email)} onClick={(e) => handleEmailSubmit(e, true)}>
                  {saving ? 'Saving...' : 'Save & Send Invite'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showMapping && uploadingFile && (
        <CsvMappingModal
          file={uploadingFile}
          mode="vendor"
          onCancel={() => {
            setShowMapping(false);
            setUploadingFile(null);
          }}
          onConfirm={handleMappingConfirm}
        />
      )}

      {importSummary && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '600px', width: '90%' }}>
            <div className="modal-header">
              <h2>Import Summary</h2>
              <button className="modal-close" onClick={() => setImportSummary(null)}>&times;</button>
            </div>
            
            <div style={{ marginBottom: '1.5rem', backgroundColor: '#f9fafb', padding: '1rem', borderRadius: '8px' }}>
               <p><strong>Total rows processed:</strong> {importSummary.processedRows}</p>
               <p><strong>Vendors imported:</strong> {importSummary.importedCount}</p>
               <p><strong>Already existed (skipped):</strong> {importSummary.skippedCount}</p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1.5rem' }}>
              <button className="btn" onClick={() => setImportSummary(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default VendorManagement;
