import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getProducts, getVendors, updateProductVendors, createVendorInline } from '../../utils/api';
import { CheckCircle2, ChevronDown, Plus, X, Search } from 'lucide-react';

/* ────────────────────────────────────────────────
   MultiVendorDropdown — per product
──────────────────────────────────────────────── */
const MultiVendorDropdown = ({ productId, selectedVendors, allVendors, onChange, onNewVendor }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [showNewInput, setShowNewInput] = useState(false);
  const [creating, setCreating] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const filtered = allVendors.filter(v =>
    v.company_name.toLowerCase().includes(search.toLowerCase())
  );

  const isSelected = (vId) => selectedVendors.some(s => s.vendor_id === vId);

  const toggle = (vendor) => {
    if (isSelected(vendor.vendor_id)) {
      onChange(selectedVendors.filter(s => s.vendor_id !== vendor.vendor_id));
    } else {
      onChange([...selectedVendors, vendor]);
    }
  };

  const handleAddNew = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const created = await createVendorInline(newName.trim());
      onNewVendor(created); // propagate to parent so all dropdowns see it
      onChange([...selectedVendors, created]);
      setNewName('');
      setShowNewInput(false);
    } catch (err) {
      alert(err.message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div ref={ref} style={{ position: 'relative', minWidth: '220px' }}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '8px 12px',
          border: '1px solid var(--border)',
          borderRadius: '8px',
          background: 'var(--card-bg)',
          cursor: 'pointer',
          width: '100%',
          justifyContent: 'space-between',
          color: 'var(--text)',
          fontSize: '0.9rem',
        }}
      >
        <span style={{ color: selectedVendors.length === 0 ? 'var(--text-muted)' : 'inherit' }}>
          {selectedVendors.length === 0 ? '+ Select vendor(s)' : `${selectedVendors.length} vendor${selectedVendors.length > 1 ? 's' : ''} selected`}
        </span>
        <ChevronDown size={16} />
      </button>

      {selectedVendors.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
          {selectedVendors.map(v => (
            <span
              key={v.vendor_id}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                background: 'var(--accent)',
                color: '#fff',
                padding: '2px 8px',
                borderRadius: '999px',
                fontSize: '0.78rem',
                fontWeight: 500,
              }}
            >
              {v.company_name}
              <X size={12} style={{ cursor: 'pointer' }} onClick={() => onChange(selectedVendors.filter(s => s.vendor_id !== v.vendor_id))} />
            </span>
          ))}
        </div>
      )}

      {open && (
        <div style={{
          position: 'absolute',
          top: '100%',
          left: 0,
          right: 0,
          zIndex: 200,
          background: 'var(--card-bg)',
          border: '1px solid var(--border)',
          borderRadius: '10px',
          boxShadow: '0 8px 30px rgba(0,0,0,0.15)',
          marginTop: '4px',
          minWidth: '260px',
          maxHeight: '320px',
          display: 'flex',
          flexDirection: 'column',
        }}>
          {/* Search */}
          <div style={{ padding: '10px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Search size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <input
              autoFocus
              type="text"
              placeholder="Search vendors…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ border: 'none', outline: 'none', background: 'transparent', color: 'var(--text)', width: '100%', fontSize: '0.9rem' }}
            />
          </div>

          {/* List */}
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {filtered.length === 0 && (
              <div style={{ padding: '12px', color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center' }}>
                No vendors found
              </div>
            )}
            {filtered.map(v => (
              <label
                key={v.vendor_id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 14px',
                  cursor: 'pointer',
                  transition: 'background 0.15s',
                  background: isSelected(v.vendor_id) ? 'rgba(var(--accent-rgb),0.08)' : 'transparent',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(var(--accent-rgb),0.06)'}
                onMouseLeave={e => e.currentTarget.style.background = isSelected(v.vendor_id) ? 'rgba(var(--accent-rgb),0.08)' : 'transparent'}
              >
                <input
                  type="checkbox"
                  checked={isSelected(v.vendor_id)}
                  onChange={() => toggle(v)}
                  style={{ accentColor: 'var(--accent)', width: '16px', height: '16px' }}
                />
                <span style={{ fontSize: '0.9rem' }}>{v.company_name}</span>
              </label>
            ))}
          </div>

          {/* Add new vendor */}
          <div style={{ borderTop: '1px solid var(--border)', padding: '10px' }}>
            {!showNewInput ? (
              <button
                type="button"
                onClick={() => setShowNewInput(true)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: 'var(--accent)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  padding: '4px 0',
                }}
              >
                <Plus size={15} /> Add new vendor
              </button>
            ) : (
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  autoFocus
                  type="text"
                  placeholder="Vendor name…"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleAddNew()}
                  style={{
                    flex: 1,
                    padding: '6px 10px',
                    border: '1px solid var(--border)',
                    borderRadius: '6px',
                    background: 'var(--bg)',
                    color: 'var(--text)',
                    fontSize: '0.87rem',
                  }}
                />
                <button
                  type="button"
                  onClick={handleAddNew}
                  disabled={creating || !newName.trim()}
                  style={{
                    padding: '6px 12px',
                    background: 'var(--accent)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                  }}
                >
                  {creating ? '…' : 'Add'}
                </button>
                <button type="button" onClick={() => { setShowNewInput(false); setNewName(''); }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                  <X size={16} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* ────────────────────────────────────────────────
   Main ProductMatching component
──────────────────────────────────────────────── */
const ProductMatching = () => {
  const navigate = useNavigate();
  const [allProducts, setAllProducts] = useState([]);
  const [allVendors, setAllVendors] = useState([]);
  // Map: productId → array of { vendor_id, company_name }
  const [vendorMap, setVendorMap] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showUnmatchedOnly, setShowUnmatchedOnly] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [prods, vends] = await Promise.all([getProducts(), getVendors()]);
      setAllProducts(prods);
      setAllVendors(vends);

      // Pre-fill vendorMap from existing assignments
      const initial = {};
      prods.forEach(p => {
        initial[p.product_id] = p.vendors || [];
      });
      setVendorMap(initial);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleNewVendor = (created) => {
    setAllVendors(prev => {
      if (prev.some(v => v.vendor_id === created.vendor_id)) return prev;
      return [...prev, { vendor_id: created.vendor_id, company_name: created.company_name }];
    });
  };

  const handleVendorChange = (productId, vendors) => {
    setVendorMap(prev => ({ ...prev, [productId]: vendors }));
  };

  const matchedCount = Object.values(vendorMap).filter(v => v.length > 0).length;
  const totalProducts = allProducts.length;
  const unmatchedCount = totalProducts - matchedCount;

  const handleSave = async () => {
    setSaving(true);
    try {
      const toSave = allProducts.filter(p => (vendorMap[p.product_id] || []).length > 0);
      await Promise.all(
        toSave.map(p =>
          updateProductVendors(p.product_id, (vendorMap[p.product_id] || []).map(v => v.vendor_id))
        )
      );
      navigate('/dashboard');
    } catch (err) {
      alert(err.message);
      setSaving(false);
    }
  };

  const displayedProducts = showUnmatchedOnly
    ? allProducts.filter(p => (vendorMap[p.product_id] || []).length === 0)
    : allProducts;

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '50vh', flexDirection: 'column', gap: '1rem' }}>
        <span className="spinner" style={{ width: '2rem', height: '2rem', borderWidth: '3px' }}></span>
        <p style={{ color: 'var(--text-muted)' }}>Loading products…</p>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '2rem' }}>
        <h1 style={{ margin: '0 0 0.5rem' }}>Match Products to Vendors</h1>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          padding: '14px 20px',
          background: 'var(--card-bg)',
          borderRadius: '12px',
          border: '1px solid var(--border)',
          flexWrap: 'wrap',
        }}>
          {/* Progress bar */}
          <div style={{ flex: 1, minWidth: '180px' }}>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '6px' }}>
              <strong style={{ color: 'var(--text)' }}>{matchedCount}</strong> of <strong style={{ color: 'var(--text)' }}>{totalProducts}</strong> products matched
              {unmatchedCount > 0 && <span style={{ color: '#f59e0b', marginLeft: '8px' }}>· {unmatchedCount} still need a vendor</span>}
            </div>
            <div style={{ background: 'var(--border)', borderRadius: '99px', height: '8px', overflow: 'hidden' }}>
              <div style={{
                width: `${totalProducts > 0 ? (matchedCount / totalProducts) * 100 : 0}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #10b981, #059669)',
                borderRadius: '99px',
                transition: 'width 0.4s ease',
              }} />
            </div>
          </div>

          {/* Filter toggle */}
          <button
            onClick={() => setShowUnmatchedOnly(!showUnmatchedOnly)}
            className={`btn ${showUnmatchedOnly ? '' : 'btn-outline'}`}
            style={{ fontSize: '0.85rem', padding: '7px 14px' }}
          >
            {showUnmatchedOnly ? 'Show All' : 'Show Unmatched Only'}
          </button>
        </div>
      </div>

      {/* Product list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '2rem' }}>
        {displayedProducts.length === 0 && (
          <div style={{
            padding: '3rem',
            textAlign: 'center',
            color: 'var(--text-muted)',
            background: 'var(--card-bg)',
            borderRadius: '12px',
            border: '1px solid var(--border)',
          }}>
            <CheckCircle2 size={40} style={{ color: '#10b981', marginBottom: '1rem' }} />
            <p style={{ fontWeight: 600, margin: 0 }}>All products are matched!</p>
          </div>
        )}

        {displayedProducts.map(p => {
          const vendors = vendorMap[p.product_id] || [];
          const matched = vendors.length > 0;

          return (
            <div
              key={p.product_id}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '1rem',
                padding: '16px 20px',
                background: matched ? 'rgba(16,185,129,0.06)' : 'var(--card-bg)',
                border: `1px solid ${matched ? 'rgba(16,185,129,0.25)' : 'var(--border)'}`,
                borderRadius: '12px',
                transition: 'background 0.3s, border-color 0.3s',
              }}
            >
              {/* Checkmark / circle */}
              <div style={{ paddingTop: '4px', flexShrink: 0 }}>
                {matched ? (
                  <CheckCircle2 size={22} style={{ color: '#10b981' }} />
                ) : (
                  <div style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '50%',
                    border: '2px solid var(--border)',
                  }} />
                )}
              </div>

              {/* Product info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: '0.95rem', marginBottom: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.product_name}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{p.sku || 'No SKU'} {p.category ? `· ${p.category}` : ''}</div>
              </div>

              {/* Multi-vendor dropdown */}
              <div style={{ flexShrink: 0, minWidth: '240px' }}>
                <MultiVendorDropdown
                  productId={p.product_id}
                  selectedVendors={vendors}
                  allVendors={allVendors}
                  onChange={(v) => handleVendorChange(p.product_id, v)}
                  onNewVendor={handleNewVendor}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer CTA */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '16px 20px',
        background: 'var(--card-bg)',
        border: '1px solid var(--border)',
        borderRadius: '12px',
        position: 'sticky',
        bottom: '16px',
        zIndex: 10,
        flexWrap: 'wrap',
        gap: '1rem',
      }}>
        <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
          {unmatchedCount > 0
            ? `${unmatchedCount} product${unmatchedCount > 1 ? 's' : ''} without a vendor — you can finish matching later.`
            : '✅ All products have at least one vendor assigned.'}
        </div>
        <button
          className="btn"
          onClick={handleSave}
          disabled={saving}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          {saving ? <><span className="spinner"></span> Saving…</> : 'Save & Continue to Dashboard'}
        </button>
      </div>
    </div>
  );
};

export default ProductMatching;
