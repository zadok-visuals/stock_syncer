import React, { useEffect, useState, useCallback } from 'react';
import { getAlerts, getVendors } from '../../utils/api';
import { AlertTriangle, RefreshCw } from 'lucide-react';

const AlertCentre = () => {
  const [alerts, setAlerts] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [filterVendor, setFilterVendor] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const fetchAlerts = useCallback(async (vendorId, isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const data = await getAlerts();
      if (vendorId) {
        setAlerts(data.filter(a => a.vendor_id === vendorId));
      } else {
        setAlerts(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (isManualRefresh) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    getVendors().then(setVendors).catch(console.error);
    fetchAlerts('');
  }, [fetchAlerts]);

  const handleFilterChange = (e) => {
    setFilterVendor(e.target.value);
    fetchAlerts(e.target.value);
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <h1 style={{ margin: 0 }}>Alert Centre</h1>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            className="btn btn-outline"
            onClick={() => fetchAlerts(filterVendor, true)}
            disabled={refreshing}
            title="Refresh alerts"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <RefreshCw size={16} style={{ animation: refreshing ? 'spin 0.8s linear infinite' : 'none' }} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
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
