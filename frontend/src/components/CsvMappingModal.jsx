import { useState, useEffect, useMemo } from 'react';
import Papa from 'papaparse';

const CsvMappingModal = ({ file, mode = 'product', onCancel, onConfirm }) => {
  const [headers, setHeaders] = useState([]);
  const [parsedData, setParsedData] = useState([]);
  const [mapping, setMapping] = useState({});
  const [defaults, setDefaults] = useState({});
  const [error, setError] = useState(null);

  const productFields = useMemo(() => [
    { key: 'name', label: 'Product Name', required: true, autoMatch: ['Item Name', 'Product Description', 'Product', 'Name'] },
    { key: 'sku', label: 'SKU', required: false, autoMatch: ['Item Code', 'Code', 'SKU'] },
    { key: 'category', label: 'Category', required: false, autoMatch: ['Group', 'Dept', 'Department', 'Category'] },
    { key: 'unit', label: 'Unit', required: false, autoMatch: ['Pack Size', 'UOM', 'Unit of Measure', 'Unit'] },
    { key: 'threshold', label: 'Threshold', required: false, autoMatch: ['Min Stock', 'Threshold', 'Reorder Level'], defaultVal: 10 },
    { key: 'quantity', label: 'Current Stock', required: false, autoMatch: ['Qty', 'Quantity', 'Stock', 'Qty in Stock'], defaultVal: 0 },
    { key: 'vendor_name', label: 'Vendor Name', required: false, autoMatch: ['Supplier', 'Vendor', 'Manufacturer', 'Vendor Name'] }
  ], []);

  const vendorFields = useMemo(() => [
    { key: 'company_name', label: 'Vendor Name', required: true, autoMatch: ['Supplier', 'Vendor', 'Company', 'Vendor Name', 'Supplier Name'] },
    { key: 'email', label: 'Email', required: false, autoMatch: ['Email', 'Email Address', 'Contact Email'] },
    { key: 'phone', label: 'Phone', required: false, autoMatch: ['Phone', 'Phone Number', 'Contact Number'] },
    { key: 'contact_name', label: 'Contact Name', required: false, autoMatch: ['Contact', 'Person', 'Contact Name'] }
  ], []);

  const expectedFields = useMemo(
    () => (mode === 'product' ? productFields : vendorFields),
    [mode, productFields, vendorFields]
  );

  useEffect(() => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      // The downloadable template puts '#' guidance lines above the header
      // row. Without this, the first comment line is read as the header and
      // the import cannot be mapped. PapaParse spells this option 'comments'.
      comments: '#',
      complete: (results) => {
        if (results.meta.fields) {
          setHeaders(results.meta.fields);
          setParsedData(results.data);
          
          // Auto-mapping logic
          const initialMapping = {};
          const initialDefaults = {};
          
          expectedFields.forEach(field => {
            let matchedHeader = '';
            // Case insensitive match
            for (let h of results.meta.fields) {
              if (field.autoMatch.some(am => am.toLowerCase() === h.toLowerCase())) {
                matchedHeader = h;
                break;
              }
            }
            if (matchedHeader) {
              initialMapping[field.key] = matchedHeader;
            } else {
              initialMapping[field.key] = 'NONE';
              if (field.defaultVal !== undefined) {
                initialDefaults[field.key] = field.defaultVal;
              }
            }
          });
          
          setMapping(initialMapping);
          setDefaults(initialDefaults);
        } else {
          setError("Could not read headers from the file.");
        }
      },
      error: (err) => {
        setError(err.message);
      }
    });
  }, [file, expectedFields]);

  const handleMappingChange = (key, val) => {
    setMapping({ ...mapping, [key]: val });
  };

  const handleDefaultChange = (key, val) => {
    setDefaults({ ...defaults, [key]: val });
  };

  const isConfirmed = expectedFields.every(f => 
    !f.required || (mapping[f.key] && mapping[f.key] !== 'NONE')
  );

  const handleConfirm = () => {
    // Transform data
    const transformedData = parsedData.map(row => {
      const newRow = {};
      expectedFields.forEach(f => {
        if (mapping[f.key] !== 'NONE') {
          newRow[f.key] = row[mapping[f.key]];
        } else if (defaults[f.key] !== undefined) {
          newRow[f.key] = defaults[f.key];
        }
      });
      return newRow;
    });

    // Back to CSV
    const newCsv = Papa.unparse(transformedData);
    const blob = new Blob([newCsv], { type: 'text/csv' });
    const mappedFile = new File([blob], file.name, { type: 'text/csv' });
    
    onConfirm(mappedFile);
  };

  if (error) {
    return (
      <div className="modal-overlay">
        <div className="modal-content">
          <div className="modal-header">
            <h2>CSV Error</h2>
            <button className="modal-close" onClick={onCancel}>&times;</button>
          </div>
          <p style={{color: 'red'}}>{error}</p>
        </div>
      </div>
    );
  }

  if (headers.length === 0) return null;

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: '600px', width: '90%' }}>
        <div className="modal-header">
          <h2>Map CSV Columns</h2>
          <button className="modal-close" onClick={onCancel}>&times;</button>
        </div>
        
        <p style={{ marginBottom: '1.5rem', color: 'var(--text-muted)' }}>
          Please match the columns from your file to our system fields.
        </p>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {expectedFields.map(f => (
            <div key={f.key} style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1rem', alignItems: 'start' }}>
              <div style={{ fontWeight: '500', paddingTop: '8px' }}>
                {f.label} {f.required && <span style={{ color: 'red' }}>*</span>}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <select 
                  className="form-control" 
                  value={mapping[f.key] || 'NONE'} 
                  onChange={(e) => handleMappingChange(f.key, e.target.value)}
                >
                  <option value="NONE">Not in this file</option>
                  {headers.map(h => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
                
                {mapping[f.key] === 'NONE' && (f.defaultVal !== undefined || !f.required) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Default value:</span>
                    <input 
                      type="text" 
                      className="form-control" 
                      style={{ padding: '4px 8px', fontSize: '0.85rem' }} 
                      value={defaults[f.key] !== undefined ? defaults[f.key] : ''} 
                      onChange={(e) => handleDefaultChange(f.key, e.target.value)}
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2rem' }}>
          <button className="btn btn-outline" onClick={onCancel}>Cancel</button>
          <button className="btn" onClick={handleConfirm} disabled={!isConfirmed}>
            Confirm Mapping & Import
          </button>
        </div>
      </div>
    </div>
  );
};

export default CsvMappingModal;
