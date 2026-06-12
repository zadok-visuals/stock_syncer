import React, { useEffect, useState } from 'react';
import { getAlerts, getVendors } from '../../utils/api';
import { AlertTriangle } from 'lucide-react';

const AlertCentre = () => {
  const [alerts, setAlerts] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [filterVendor, setFilterVendor] = useState('');

  useEffect(() => {
    getVendors().then(setVendors).catch(console.error);
    fetchAlerts('');
  }, []);

  const fetchAlerts = (vendorId) => {
    // We would normally pass the filter to the API: getAlerts(vendorId)
    // But since our utils/api.js getAlerts doesn't take args yet, we can filter client-side for now
    getAlerts().then(data => {
      if (vendorId) {
        setAlerts(data.filter(a => a.vendor_id === vendorId));
      } else {
        setAlerts(data);
      }
    }).catch(console.error);
  };

  const handleFilterChange = (e) => {
    setFilterVendor(e.target.value);
    fetchAlerts(e.target.value);
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h1>Alert Centre</h1>
        <div>
          <select className="form-control" value={filterVendor} onChange={handleFilterChange}>
            <option value="">All Vendors</option>
            {vendors.map(v => <option key={v.vendor_id} value={v.vendor_id}>{v.company_name}</option>)}
          </select>
        </div>
      </div>

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Triggered At</th>
              <th>Product</th>
              <th>Current Stock</th>
              <th>Threshold</th>
              <th>Vendor</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {alerts.length === 0 ? (
              <tr><td colSpan="6" style={{textAlign: 'center'}}>No active alerts.</td></tr>
            ) : alerts.map(a => (
              <tr key={a.alert_id}>
                <td data-label="Triggered At">{new Date(a.triggered_at).toLocaleString()}</td>
                <td data-label="Product">{a.product_name}</td>
                <td data-label="Current Stock" style={{ color: 'var(--error)', fontWeight: 'bold' }}>{a.current_stock}</td>
                <td data-label="Threshold">{a.threshold}</td>
                <td data-label="Vendor">{a.vendor_name}</td>
                <td data-label="Status">
                  <span className={`status-badge ${a.status === 'pending' ? 'status-critical' : 'status-ok'}`}>
                    {a.status === 'pending' && <AlertTriangle size={14} style={{ marginRight: '4px' }}/>}
                    {a.status.replace('_', ' ')}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AlertCentre;
