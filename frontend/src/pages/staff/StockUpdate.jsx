import React, { useEffect, useState, useCallback } from 'react';
import { getProducts, updateStock } from '../../utils/api';
import { Search, Filter, RefreshCw } from 'lucide-react';

const StockUpdate = () => {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [categories, setCategories] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const fetchProducts = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const data = await getProducts();
      setProducts(data);
      const uniqueCats = [...new Set(data.map(p => p.category))];
      setCategories(uniqueCats);
    } catch (err) {
      console.error(err);
    } finally {
      if (isManualRefresh) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleStockChange = async (productId, newQuantity) => {
    const qty = parseInt(newQuantity);
    if (isNaN(qty) || qty < 0) return;

    // Optimistic update
    setProducts(prev => prev.map(p => {
      if (p.product_id === productId) {
        let newStatus = 'OK';
        if (qty === 0) newStatus = 'Out of Stock';
        else if (qty <= p.threshold) newStatus = 'Critical';
        else if (qty <= p.threshold * 2) newStatus = 'Low';
        return { ...p, quantity: qty, status: newStatus };
      }
      return p;
    }));

    // API update
    try {
      await updateStock(productId, qty);
    } catch (err) {
      alert('Failed to update stock: ' + err.message);
      fetchProducts(); // Revert on failure
    }
  };

  const getStatusClass = (status) => {
    if (status === 'OK') return 'status-ok';
    if (status === 'Low') return 'status-low';
    if (status === 'Critical') return 'status-critical';
    return 'status-outofstock';
  };

  const filteredProducts = products.filter(p => {
    const matchesSearch = p.product_name.toLowerCase().includes(search.toLowerCase());
    const matchesCat = categoryFilter ? p.category === categoryFilter : true;
    return matchesSearch && matchesCat;
  });

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <h1 style={{ margin: 0 }}>Stock Update</h1>
        <button
          className="btn btn-outline"
          onClick={() => fetchProducts(true)}
          disabled={refreshing}
          title="Refresh products"
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <RefreshCw size={16} style={{ animation: refreshing ? 'spin 0.8s linear infinite' : 'none' }} />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>
      
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
          <Search size={18} style={{ position: 'absolute', left: '10px', top: '12px', color: 'var(--text-muted)' }} />
          <input 
            className="form-control" 
            style={{ paddingLeft: '2.5rem' }} 
            type="text" 
            placeholder="Search products..." 
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        
        <div style={{ position: 'relative', minWidth: '150px' }}>
          <Filter size={18} style={{ position: 'absolute', left: '10px', top: '12px', color: 'var(--text-muted)' }} />
          <select 
            className="form-control" 
            style={{ paddingLeft: '2.5rem' }}
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
          >
            <option value="">All Categories</option>
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Status</th>
              <th>Product</th>
              <th>Category</th>
              <th>Vendor</th>
              <th>Current Stock</th>
            </tr>
          </thead>
          <tbody>
            {filteredProducts.map(p => (
              <tr key={p.product_id}>
                <td data-label="Status">
                  <div className={`status-badge ${getStatusClass(p.status)}`} style={{ padding: '0.25rem', width: '24px', height: '24px', justifyContent: 'center' }} title={p.status}>
                    <span className="status-dot"></span>
                  </div>
                </td>
                <td data-label="Product" style={{ fontWeight: '500' }}>{p.product_name}</td>
                <td data-label="Category">{p.category}</td>
                <td data-label="Vendor">{p.vendor_name}</td>
                <td data-label="Current Stock">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <input 
                      type="number" 
                      className="inline-input"
                      value={p.quantity}
                      onChange={e => {
                        // Just update the local input state without firing API on every keystroke
                        setProducts(prev => prev.map(prod => prod.product_id === p.product_id ? { ...prod, quantity: e.target.value } : prod));
                      }}
                      onBlur={(e) => handleStockChange(p.product_id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.target.blur();
                        }
                      }}
                    />
                    <span style={{ color: 'var(--text-muted)' }}>{p.unit}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default StockUpdate;
