import React, { useEffect, useState } from 'react';
import api from '../../utils/api';
import { Search } from 'lucide-react';

const VendorStock = () => {
  const [stock, setStock] = useState([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/vendor-portal/stock').then(res => setStock(res.data)).catch(console.error);
  }, []);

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
      <h1 style={{ marginBottom: '1.5rem' }}>Global Stock Overview</h1>
      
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
