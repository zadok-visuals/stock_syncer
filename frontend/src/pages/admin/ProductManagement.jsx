import React, { useEffect, useState, useRef } from 'react';
import { getProducts, addProduct, bulkUploadCSV, getVendors } from '../../utils/api';
import { Upload, Plus } from 'lucide-react';

const ProductManagement = () => {
  const [products, setProducts] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formData, setFormData] = useState({ name: '', sku: '', category: '', unit: '', vendor_id: '', threshold: 10 });
  const fileInputRef = useRef(null);

  const fetchInitialData = () => {
    getProducts().then(setProducts).catch(console.error);
    getVendors().then(setVendors).catch(console.error);
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await addProduct(formData);
      setShowModal(false);
      setFormData({ name: '', sku: '', category: '', unit: '', vendor_id: '', threshold: 10 });
      fetchInitialData();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      await bulkUploadCSV(file);
      alert('Upload successful');
      fetchInitialData();
    } catch (err) {
      alert(err.message);
    } finally {
      setUploading(false);
      e.target.value = null;
    }
  };

  const getStatusClass = (status) => {
    if (status === 'OK') return 'status-ok';
    if (status === 'Low') return 'status-low';
    if (status === 'Critical') return 'status-critical';
    return 'status-outofstock';
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h1>Product Management</h1>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <button className="btn" onClick={() => fileInputRef.current.click()}>
            <Upload size={18} /> Bulk CSV Upload
          </button>
          <input type="file" ref={fileInputRef} style={{ display: 'none' }} accept=".csv" onChange={handleFileUpload} />
          
          <button className="btn" onClick={() => setShowModal(true)}>
            <Plus size={18} /> Add Product
          </button>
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
            </tr>
          </thead>
          <tbody>
            {products.map(p => (
              <tr key={p.product_id}>
                <td data-label="Name">{p.product_name}</td>
                <td data-label="SKU">{p.sku}</td>
                <td data-label="Category">{p.category}</td>
                <td data-label="Vendor">{p.vendor_name}</td>
                <td data-label="Stock">{p.quantity} {p.unit}</td>
                <td data-label="Threshold">{p.threshold}</td>
                <td data-label="Status">
                  <span className={`status-badge ${getStatusClass(p.status)}`}>
                    <span className="status-dot"></span>
                    {p.status}
                  </span>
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
    </div>
  );
};

export default ProductManagement;
