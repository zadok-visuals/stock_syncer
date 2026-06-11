import React, { useEffect, useState } from 'react';
import api from '../../utils/api';

const VendorAlerts = () => {
  const [alerts, setAlerts] = useState([]);

  const fetchAlerts = () => {
    api.get('/vendor-portal/alerts').then(res => setAlerts(res.data)).catch(console.error);
  };

  useEffect(() => {
    fetchAlerts();
  }, []);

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
      <h1 style={{ marginBottom: '1.5rem' }}>Active Alerts</h1>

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
                <td>{new Date(a.triggered_at).toLocaleString()}</td>
                <td>{a.supermarket_name}</td>
                <td>{a.product_name}</td>
                <td style={{ color: 'var(--error)', fontWeight: 'bold' }}>{a.current_stock} / {a.threshold}</td>
                <td>
                  <span className={`status-badge ${a.status === 'pending' ? 'status-critical' : 'status-ok'}`}>
                    {a.status.replace('_', ' ')}
                  </span>
                </td>
                <td>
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
