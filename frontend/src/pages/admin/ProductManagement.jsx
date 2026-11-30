import { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { getProducts, addProduct, editProduct, bulkUploadCSV, getVendors, bulkInviteVendors, bulkResolveStock } from '../../utils/api';
import { Upload, Plus, Download, RefreshCw, Filter, Edit2, FileSpreadsheet } from 'lucide-react';
import CsvMappingModal from '../../components/CsvMappingModal';
import ImportModal from '../../components/ImportModal';

const ProductManagement = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [products, setProducts] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [vendorFilter, setVendorFilter] = useState(location.state?.vendorId || '');
  const [showModal, setShowModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(null);
  const [showMapping, setShowMapping] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [formData, setFormData] = useState({ name: '', sku: '', barcode: '', category: '', unit: '', vendor_id: '', threshold: 10 });
  const [editFormData, setEditFormData] = useState({ product_id: '', name: '', sku: '', barcode: '', category: '', unit: '', threshold: 10 });
  const fileInputRef = useRef(null);

  const [showSmartImport, setShowSmartImport] = useState(false);
  const [importSummary, setImportSummary] = useState(null);
  const [newVendors, setNewVendors] = useState([]);
  const [sendingInvites, setSendingInvites] = useState(false);

  const fetchInitialData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const [prods, vends] = await Promise.all([getProducts(), getVendors()]);
      setProducts(prods);
      setVendors(vends);
    } catch (err) {
      console.error(err);
    } finally {
      if (isManualRefresh) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await addProduct(formData);
      setShowModal(false);
      setFormData({ name: '', sku: '', barcode: '', category: '', unit: '', vendor_id: '', threshold: 10 });
      fetchInitialData();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (p) => {
    setEditFormData({
      product_id: p.product_id,
      name: p.product_name || '',
      sku: p.sku || '',
      barcode: p.barcode || '',
      category: p.category || '',
      unit: p.unit || '',
      threshold: p.threshold || 10
    });
    setShowEditModal(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await editProduct(editFormData.product_id, editFormData);
      setShowEditModal(false);
      fetchInitialData();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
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
      const res = await bulkUploadCSV(mappedFile);
      setImportSummary(res.summary);
      if (res.summary.newVendors?.length > 0) {
        setNewVendors(res.summary.newVendors.map(v => ({ ...v, email: '', contact_name: '', phone: '', selected: true })));
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setUploading(false);
      fetchInitialData();
    }
  };

  const downloadTemplate = () => {
    const headers = "name,sku,category,unit,threshold,vendor_name,quantity\n";
    const comments = "# vendor_name: Enter the vendor company name.\n# quantity: (Optional) Initial or updated stock quantity.\n# New vendors will be created automatically if they do not exist.\n# You can add their email and send their invite after the upload.\n";
    const rows = "Apple,APP-01,Fruit,kg,20,Farm Fresh,100\nMilk,MLK-01,Dairy,L,15,Dairy Co,50\nBread,BRD-01,Bakery,loaf,10,Bakers Delight,30\n";
    
    const blob = new Blob([comments + headers + rows], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'product_import_template.csv';
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const handleVendorFieldChange = (vendorId, field, value) => {
    setNewVendors(prev => prev.map(v => v.vendor_id === vendorId ? { ...v, [field]: value } : v));
  };

  const validateEmails = () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    for (const v of newVendors) {
      if (v.selected && (!v.email || !emailRegex.test(v.email))) {
        return false;
      }
    }
    return true;
  };

  const handleSendInvites = async () => {
    const selectedVendors = newVendors.filter(v => v.selected);
    if (selectedVendors.length === 0) return;
    
    setSendingInvites(true);
    try {
      await bulkInviteVendors(selectedVendors);
      alert('Invitations sent successfully!');
      setImportSummary(null);
      setNewVendors([]);
    } catch (err) {
      alert(err.message);
    } finally {
      setSendingInvites(false);
    }
  };

  const getStatusClass = (status) => {
    if (status === 'OK') return 'status-ok';
    if (status === 'Low') return 'status-low';
    if (status === 'Critical') return 'status-critical';
    return 'status-outofstock';
  };

  const [resolvingStock, setResolvingStock] = useState(false);

  const handleResolveStock = async () => {
    if (!importSummary?.discrepancies?.length) return;
    setResolvingStock(true);
    try {
      const updates = importSummary.discrepancies.map(d => ({
        product_id: d.product_id,
        quantity: d.uploaded_stock
      }));
      await bulkResolveStock(updates);
      alert('Stock levels updated successfully!');
      setImportSummary({ ...importSummary, discrepancies: [] });
      fetchInitialData();
    } catch (err) {
      alert(err.message);
    } finally {
      setResolvingStock(false);
    }
  };

  const handleCloseSummary = () => {
    if (importSummary?.discrepancies?.length > 0) {
      // Ignore discrepancies
      setImportSummary({ ...importSummary, discrepancies: [] });
    } else {
      setImportSummary(null);
      setNewVendors([]);
      if (importSummary?.newCount > 0) {
        navigate('/dashboard/product-matching');
      }
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <h1 style={{ margin: 0 }}>Product Management</h1>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            className="btn btn-outline"
            onClick={() => fetchInitialData(true)}
            disabled={refreshing}
            title="Refresh products"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <RefreshCw size={16} style={{ animation: refreshing ? 'spin 0.8s linear infinite' : 'none' }} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
          <button className="btn btn-outline" onClick={downloadTemplate}>
            <Download size={18} /> CSV Template
          </button>

          <button className="btn btn-outline" onClick={() => setShowSmartImport(true)}>
            <FileSpreadsheet size={18} /> Smart Import
          </button>

          <button className="btn" onClick={() => fileInputRef.current.click()} disabled={uploading}>
            {uploading ? <span className="spinner"></span> : <Upload size={18} />} Bulk CSV Upload
          </button>
          <input type="file" ref={fileInputRef} style={{ display: 'none' }} accept=".csv" onChange={handleFileUpload} />
          
          <button className="btn" onClick={() => setShowModal(true)}>
            <Plus size={18} /> Add Product
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', minWidth: '250px' }}>
          <Filter size={18} style={{ position: 'absolute', left: '10px', top: '12px', color: 'var(--text-muted)' }} />
          <select 
            className="form-control" 
            style={{ paddingLeft: '2.5rem' }}
            value={vendorFilter}
            onChange={e => setVendorFilter(e.target.value)}
          >
            <option value="">All Vendors</option>
            {vendors.map(v => <option key={v.vendor_id} value={v.vendor_id}>{v.company_name}</option>)}
          </select>
        </div>
      </div>

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>SKU</th>
              <th>Category</th>
              <th>Vendor</th>
              <th>Stock</th>
              <th>Threshold</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {(vendorFilter ? products.filter(p => p.vendors?.some(v => v.vendor_id === vendorFilter)) : products).map(p => (
              <tr key={p.product_id}>
                <td data-label="Name">{p.product_name}</td>
                <td data-label="SKU">{p.sku}</td>
                <td data-label="Category">{p.category}</td>
                <td data-label="Vendor">
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                    {p.vendors && p.vendors.length > 0 ? p.vendors.map(v => (
                      <span key={v.vendor_id} className="status-badge" style={{ backgroundColor: '#e5e7eb', color: '#374151', fontSize: '0.75rem' }}>{v.company_name}</span>
                    )) : (
                      <span className="status-badge" style={{ backgroundColor: '#fef3c7', color: '#92400e', fontSize: '0.75rem' }}>No Vendor Assigned</span>
                    )}
                  </div>
                </td>
                <td data-label="Stock">{p.quantity} {p.unit}</td>
                <td data-label="Threshold">{p.threshold}</td>
                <td data-label="Status">
                  <span className={`status-badge ${getStatusClass(p.status)}`}>
                    <span className="status-dot"></span>
                    {p.status}
                  </span>
                </td>
                <td data-label="Actions">
                  <button className="btn btn-outline" onClick={() => openEditModal(p)} title="Edit Product">
                    <Edit2 size={16} />
                  </button>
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
              <h2>Add Product</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>&times;</button>
            </div>
            <form onSubmit={handleAddSubmit}>
              <div className="form-group">
                <label>Name</label>
                <input required className="form-control" type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
              <div className="form-group">
                <label>SKU</label>
                <input className="form-control" type="text" value={formData.sku} onChange={e => setFormData({...formData, sku: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Barcode / EAN</label>
                <input className="form-control" type="text" placeholder="Manufacturer barcode from the packaging (optional)" value={formData.barcode || ''} onChange={e => setFormData({...formData, barcode: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Category</label>
                <input required className="form-control" type="text" value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Unit</label>
                <input required className="form-control" type="text" placeholder="e.g. kg, box" value={formData.unit} onChange={e => setFormData({...formData, unit: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Vendor</label>
                <select required className="form-control" value={formData.vendor_id} onChange={e => setFormData({...formData, vendor_id: e.target.value})}>
                  <option value="">Select a vendor...</option>
                  {vendors.map(v => <option key={v.vendor_id} value={v.vendor_id}>{v.company_name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Threshold</label>
                <input required className="form-control" type="number" value={formData.threshold} onChange={e => setFormData({...formData, threshold: parseInt(e.target.value)})} />
              </div>
              <button type="submit" className="btn" style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' }} disabled={saving}>
                {saving ? (
                  <><span className="spinner"></span> Saving...</>
                ) : (
                  'Save Product'
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {showEditModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2>Edit Product</h2>
              <button className="modal-close" onClick={() => setShowEditModal(false)}>&times;</button>
            </div>
            <form onSubmit={handleEditSubmit}>
              <div className="form-group">
                <label>Name</label>
                <input required className="form-control" type="text" value={editFormData.name} onChange={e => setEditFormData({...editFormData, name: e.target.value})} />
              </div>
              <div className="form-group">
                <label>SKU</label>
                <input className="form-control" type="text" value={editFormData.sku} onChange={e => setEditFormData({...editFormData, sku: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Barcode / EAN</label>
                <input className="form-control" type="text" placeholder="Manufacturer barcode from the packaging (optional)" value={editFormData.barcode || ''} onChange={e => setEditFormData({...editFormData, barcode: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Category</label>
                <input required className="form-control" type="text" value={editFormData.category} onChange={e => setEditFormData({...editFormData, category: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Unit</label>
                <input required className="form-control" type="text" placeholder="e.g. kg, box" value={editFormData.unit} onChange={e => setEditFormData({...editFormData, unit: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Threshold</label>
                <input required className="form-control" type="number" value={editFormData.threshold} onChange={e => setEditFormData({...editFormData, threshold: parseInt(e.target.value)})} />
              </div>
              <button type="submit" className="btn" style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' }} disabled={saving}>
                {saving ? (
                  <><span className="spinner"></span> Saving...</>
                ) : (
                  'Save Changes'
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {importSummary && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '800px', width: '90%' }}>
            <div className="modal-header">
              <h2>Import Summary</h2>
            </div>
            
            <div style={{ marginBottom: '1.5rem', backgroundColor: '#f9fafb', padding: '1rem', borderRadius: '8px' }}>
               <p style={{ marginBottom: '0.5rem' }}><strong>Total rows processed:</strong> {importSummary.processedRows}</p>
               <p style={{ marginBottom: '0.25rem', color: '#10b981' }}><strong>{importSummary.newCount}</strong> new products created</p>
               <p style={{ marginBottom: '0.25rem', color: '#3b82f6' }}><strong>{importSummary.updatedCount}</strong> existing products updated</p>
               <p style={{ marginBottom: '0.25rem', color: '#6b7280' }}><strong>{importSummary.unchangedCount}</strong> products unchanged</p>
               {importSummary.discrepancies?.length > 0 && (
                 <p style={{ marginBottom: '0.25rem', color: '#f59e0b' }}><strong>{importSummary.discrepancies.length}</strong> stock discrepancies found</p>
               )}
               
               {importSummary.skippedRows?.length > 0 && (
                 <div style={{ marginTop: '1rem' }}>
                   <strong>{importSummary.skippedRows.length} rows skipped due to errors:</strong>
                   <ul style={{ color: '#ef4444', marginTop: '0.5rem', maxHeight: '150px', overflowY: 'auto', fontSize: '0.9rem' }}>
                     {importSummary.skippedRows.map((err, i) => <li key={i}>{err}</li>)}
                   </ul>
                 </div>
               )}

               {importSummary.existingVendors?.length > 0 && (
                 <div style={{ marginTop: '1rem' }}>
                   <strong>Existing Vendors Matched:</strong> {importSummary.existingVendors.join(', ')}
                 </div>
               )}
            </div>

            {importSummary.discrepancies?.length > 0 && (
              <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '1.5rem', marginBottom: '1.5rem' }}>
                <h3 style={{ marginBottom: '1rem', color: '#b45309' }}>Stock Discrepancies Found</h3>
                <p style={{ marginBottom: '1rem', color: '#6b7280', fontSize: '0.9rem' }}>
                  The uploaded file contains different stock quantities than what is currently in the system.
                </p>
                <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid #e5e7eb', borderRadius: '8px', marginBottom: '1rem' }}>
                  <table style={{ width: '100%', fontSize: '0.85rem' }}>
                    <thead style={{ background: '#f9fafb' }}>
                      <tr>
                        <th style={{ padding: '8px 12px', textAlign: 'left' }}>Product</th>
                        <th style={{ padding: '8px 12px', textAlign: 'right' }}>Current Stock</th>
                        <th style={{ padding: '8px 12px', textAlign: 'right' }}>Uploaded Stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importSummary.discrepancies.map((d, i) => (
                        <tr key={i} style={{ borderTop: '1px solid #e5e7eb' }}>
                          <td style={{ padding: '8px 12px' }}>{d.product_name}</td>
                          <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 'bold' }}>{d.db_stock}</td>
                          <td style={{ padding: '8px 12px', textAlign: 'right', color: '#3b82f6', fontWeight: 'bold' }}>{d.uploaded_stock}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
                  <button className="btn btn-outline" onClick={handleCloseSummary} disabled={resolvingStock}>
                    Keep all existing stock levels
                  </button>
                  <button className="btn" onClick={handleResolveStock} disabled={resolvingStock}>
                    {resolvingStock ? 'Updating...' : 'Update all to match uploaded file'}
                  </button>
                </div>
              </div>
            )}

            {(!importSummary.discrepancies || importSummary.discrepancies.length === 0) && newVendors.length > 0 && (
              <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '1.5rem' }}>
                <h3 style={{ marginBottom: '1rem' }}>New Vendors Detected — Send Invitations</h3>
                <p style={{ marginBottom: '1rem', color: '#6b7280', fontSize: '0.9rem' }}>
                  The following vendors were created automatically. Please provide an email address to send them an invitation.
                </p>
                
                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  {newVendors.map((v) => {
                    const isEmailValid = v.email === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email);
                    return (
                      <div key={v.vendor_id} style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem', marginBottom: '1rem', padding: '1rem', border: '1px solid #e5e7eb', borderRadius: '8px' }}>
                        <div style={{ paddingTop: '0.5rem' }}>
                          <input type="checkbox" checked={v.selected} onChange={e => handleVendorFieldChange(v.vendor_id, 'selected', e.target.checked)} />
                        </div>
                        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.8rem', color: '#6b7280', marginBottom: '0.2rem' }}>Company Name</label>
                            <input type="text" className="form-control" value={v.company_name} onChange={e => handleVendorFieldChange(v.vendor_id, 'company_name', e.target.value)} />
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.8rem', color: '#6b7280', marginBottom: '0.2rem' }}>Email Address {v.selected && '*'}</label>
                            <input type="email" className="form-control" style={{ borderColor: (!isEmailValid && v.selected) ? '#ef4444' : '' }} value={v.email} onChange={e => handleVendorFieldChange(v.vendor_id, 'email', e.target.value)} placeholder="vendor@example.com" />
                            {!isEmailValid && v.selected && <span style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '0.25rem', display: 'block' }}>Please enter a valid email address</span>}
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.8rem', color: '#6b7280', marginBottom: '0.2rem' }}>Contact Name (Optional)</label>
                            <input type="text" className="form-control" value={v.contact_name} onChange={e => handleVendorFieldChange(v.vendor_id, 'contact_name', e.target.value)} />
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.8rem', color: '#6b7280', marginBottom: '0.2rem' }}>Phone (Optional)</label>
                            <input type="text" className="form-control" value={v.phone} onChange={e => handleVendorFieldChange(v.vendor_id, 'phone', e.target.value)} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(!importSummary.discrepancies || importSummary.discrepancies.length === 0) && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1.5rem', borderTop: '1px solid #e5e7eb', paddingTop: '1rem' }}>
                <button className="btn btn-outline" onClick={handleCloseSummary}>
                  {newVendors.length > 0 ? 'Skip for Now' : 'Close'}
                </button>
                
                {newVendors.length > 0 && (
                  <button 
                    className="btn" 
                    disabled={!validateEmails() || sendingInvites}
                    onClick={handleSendInvites}
                  >
                    {sendingInvites ? 'Sending...' : 'Send Invites to Selected Vendors'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {showSmartImport && (
        <ImportModal
          onClose={() => setShowSmartImport(false)}
          onImported={() => fetchInitialData()}
        />
      )}

      {showMapping && uploadingFile && (
        <CsvMappingModal
          file={uploadingFile}
          mode="product"
          onCancel={() => {
            setShowMapping(false);
            setUploadingFile(null);
          }}
          onConfirm={handleMappingConfirm}
        />
      )}

    </div>
  );
};

export default ProductManagement;
