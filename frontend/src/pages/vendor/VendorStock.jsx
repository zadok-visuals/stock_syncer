import React, { useEffect, useState, useCallback } from 'react';
import api from '../../utils/api';
import { Search, RefreshCw } from 'lucide-react';

const VendorStock = () => {
  const [stock, setStock] = useState([]);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const fetchStock = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const res = await api.get('/vendor-portal/stock');
      setStock(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      if (isManualRefresh) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchStock();
  }, [fetchStock]);

  const getStatusClass = (status) => {
    if (status === 'OK') return 'status-ok';
    if (status === 'Low') return 'status-low';
    if (status === 'Critical') return 'status-critical';
    return 'status-outofstock';
  };

  const filtered = stock.filter(s => 
    s.product_name.toLowerCase().includes(search.toLowerCase()) || 
    s.supermarket_name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <h1 style={{ margin: 0 }}>Global Stock Overview</h1>
        <button
          className="btn btn-outline"
          onClick={() => fetchStock(true)}
          disabled={refreshing}
          title="Refresh stock"
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <RefreshCw size={16} style={{ animation: refreshing ? 'spin 0.8s linear infinite' : 'none' }} />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>
      
      <div style={{ position: 'relative', marginBottom: '1.5rem', maxWidth: '400px' }}>
        <Search size={18} style={{ position: 'absolute', left: '10px', top: '12px', color: 'var(--text-muted)' }} />
        <input 
          className="form-control" 
          style={{ paddingLeft: '2.5rem' }} 
          type="text" 
          placeholder="Search by product or supermarket..." 
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Status</th>
              <th>Supermarket</th>
              <th>Product</th>
              <th>Current Stock</th>
              <th>Threshold</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(s => (
              <tr key={s.stock_id}>
                <td data-label="Status">
                  <span className={`status-badge ${getStatusClass(s.status)}`}>
                    <span className="status-dot"></span>
                    {s.status}
                  </span>
                </td>
                <td data-label="Supermarket">{s.supermarket_name}</td>
                <td data-label="Product" style={{ fontWeight: '500' }}>{s.product_name}</td>
                <td data-label="Current Stock">{s.quantity}</td>
                <td data-label="Threshold">{s.threshold}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default VendorStock;
