import React, { useEffect, useState, useCallback } from 'react';
import api from '../../utils/api';
import { RefreshCw } from 'lucide-react';

const VendorAlerts = () => {
  const [alerts, setAlerts] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const fetchAlerts = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const res = await api.get('/vendor-portal/alerts');
      setAlerts(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      if (isManualRefresh) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAlerts();
  }, [fetchAlerts]);

  const handleStatusUpdate = async (alertId, status) => {
    try {
      await api.put(`/vendor-portal/alerts/${alertId}`, { status });
      fetchAlerts();
    } catch (err) {
      alert('Failed to update alert');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <h1 style={{ margin: 0 }}>Active Alerts</h1>
        <button
          className="btn btn-outline"
          onClick={() => fetchAlerts(true)}
          disabled={refreshing}
          title="Refresh alerts"
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <RefreshCw size={16} style={{ animation: refreshing ? 'spin 0.8s linear infinite' : 'none' }} />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Supermarket</th>
              <th>Product</th>
              <th>Stock</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {alerts.map(a => (
              <tr key={a.alert_id}>
                <td data-label="Time">{new Date(a.triggered_at).toLocaleString()}</td>
                <td data-label="Supermarket">{a.supermarket_name}</td>
                <td data-label="Product">{a.product_name}</td>
                <td data-label="Stock" style={{ color: 'var(--error)', fontWeight: 'bold' }}>{a.current_stock} / {a.threshold}</td>
                <td data-label="Status">
                  <span className={`status-badge ${a.status === 'pending' ? 'status-critical' : 'status-ok'}`}>
                    {a.status.replace('_', ' ')}
                  </span>
                </td>
                <td data-label="Action">
                  <select 
                    className="form-control" 
                    value={a.status} 
                    onChange={e => handleStatusUpdate(a.alert_id, e.target.value)}
                    style={{ width: '150px' }}
                  >
                    <option value="pending">Pending</option>
                    <option value="acknowledged">Acknowledge</option>
                    <option value="delivery_scheduled">Schedule Delivery</option>
                    <option value="delivered">Delivered</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default VendorAlerts;
