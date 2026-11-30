import { useState, useRef, useEffect, useCallback } from 'react';
import { Upload, Check, AlertTriangle, Download, Save } from 'lucide-react';
import { importPreview, importConfirm, getImportTemplates, saveImportTemplate } from '../utils/api';

/**
 * Adaptive product import.
 *
 * Step 1 upload, step 2 map their columns onto StockSync fields with a live
 * preview, step 3 confirm and import. Mappings can be saved per tenant so the
 * next export from the same POS maps itself.
 */

const SKIP = 'skip';

const STOCKSYNC_FIELDS = [
    { key: 'item_name', label: 'Product name', required: true, synonyms: ['item name', 'product name', 'product', 'name', 'description', 'item description', 'product description', 'item'] },
    { key: 'sku', label: 'SKU / barcode', required: true, synonyms: ['sku', 'item code', 'code', 'barcode', 'ean', 'upc', 'product code', 'ref'] },
    { key: 'unit_price', label: 'Unit price', required: true, synonyms: ['price', 'unit price', 'retail price', 'selling price', 'cost price', 'cost', 'amount', 'rate'] },
    { key: 'stock_quantity', label: 'Stock quantity', required: true, synonyms: ['qty', 'quantity', 'stock', 'stock quantity', 'qty on hand', 'on hand', 'qty left', 'in stock', 'balance'] },
    { key: 'category', label: 'Category', required: false, synonyms: ['category', 'dept', 'department', 'group', 'type', 'class'] },
    { key: 'reorder_level', label: 'Reorder level', required: false, synonyms: ['reorder level', 'reorder', 'min level', 'min stock', 'minimum', 'threshold', 'reorder point'] },
    { key: 'barcode', label: 'Barcode / EAN', required: false, synonyms: ['barcode', 'ean', 'upc', 'ean13', 'ean 13', 'gtin', 'manufacturer barcode', 'product barcode', 'bar code'] },
];

const normalise = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Score how well a file header matches a StockSync field.
 * Exact synonym match beats containment, which beats shared words.
 */
const scoreMatch = (header, field) => {
    const h = normalise(header);
    if (!h) return 0;

    for (const syn of field.synonyms) {
        const s = normalise(syn);
        if (h === s) return 100;
    }
    for (const syn of field.synonyms) {
        const s = normalise(syn);
        if (h.includes(s) || s.includes(h)) return 70 - Math.abs(h.length - s.length);
    }

    const hw = new Set(h.split(' '));
    let best = 0;
    for (const syn of field.synonyms) {
        const shared = normalise(syn).split(' ').filter((w) => hw.has(w)).length;
        if (shared > best) best = shared;
    }
    return best > 0 ? 20 + best : 0;
};

/** Best-effort initial mapping: { header: field } with each field used once. */
const suggestMapping = (headers) => {
    const pairs = [];
    headers.forEach((h) => {
        STOCKSYNC_FIELDS.forEach((f) => {
            const score = scoreMatch(h, f);
            if (score > 0) pairs.push({ header: h, field: f.key, score });
        });
    });
    pairs.sort((a, b) => b.score - a.score);

    const mapping = {};
    const takenFields = new Set();
    pairs.forEach(({ header, field }) => {
        if (mapping[header] || takenFields.has(field)) return;
        mapping[header] = field;
        takenFields.add(field);
    });

    headers.forEach((h) => { if (!mapping[h]) mapping[h] = SKIP; });
    return mapping;
};

const ImportModal = ({ onClose, onImported }) => {
    const [step, setStep] = useState(1);
    const [file, setFile] = useState(null);
    const [headers, setHeaders] = useState([]);
    const [preview, setPreview] = useState([]);
    const [totalRows, setTotalRows] = useState(0);
    const [mapping, setMapping] = useState({});
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState(null);

    const [templates, setTemplates] = useState([]);
    const [saveAsTemplate, setSaveAsTemplate] = useState(false);
    const [templateName, setTemplateName] = useState('');

    const fileInputRef = useRef(null);

    useEffect(() => {
        getImportTemplates()
            .then((t) => setTemplates(Array.isArray(t) ? t : []))
            .catch(() => setTemplates([]));
    }, []);

    const handleFile = useCallback(async (picked) => {
        if (!picked) return;
        setError('');
        setFile(picked);
        setLoading(true);
        try {
            const data = await importPreview(picked);
            setHeaders(data.headers);
            setPreview(data.preview);
            setTotalRows(data.totalRows);
            setMapping(suggestMapping(data.headers));
            setStep(2);
        } catch (err) {
            setError(err.message);
            setFile(null);
        } finally {
            setLoading(false);
        }
    }, []);

    const assignedFields = Object.values(mapping).filter((f) => f !== SKIP);
    const missingRequired = STOCKSYNC_FIELDS
        .filter((f) => f.required && !assignedFields.includes(f.key))
        .map((f) => f.label);

    const setHeaderField = (header, field) => {
        setMapping((prev) => {
            const next = { ...prev, [header]: field };
            // A StockSync field can only come from one column.
            if (field !== SKIP) {
                Object.keys(next).forEach((h) => {
                    if (h !== header && next[h] === field) next[h] = SKIP;
                });
            }
            return next;
        });
    };

    const loadTemplate = (templateId) => {
        const t = templates.find((x) => String(x.id) === String(templateId));
        if (!t) return;
        const next = {};
        headers.forEach((h) => { next[h] = t.column_map[h] || SKIP; });
        setMapping(next);
    };

    const runImport = async () => {
        setLoading(true);
        setError('');
        try {
            const toSend = {};
            Object.entries(mapping).forEach(([h, f]) => { if (f !== SKIP) toSend[h] = f; });

            if (saveAsTemplate && templateName.trim()) {
                try {
                    await saveImportTemplate(templateName.trim(), toSend);
                } catch (err) {
                    // A failed save must not lose the import itself.
                    console.error('Could not save mapping template', err);
                }
            }

            const data = await importConfirm(file, toSend);
            setResult(data);
            setStep(4);
            if (onImported) onImported();
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const downloadErrorReport = () => {
        const rows = [['Row', 'Product', 'Reason']].concat(
            (result?.errors || []).map((e) => [e.row, e.product || '', e.reason])
        );
        const csv = rows
            .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
            .join('\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'import_errors.csv';
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="modal-overlay">
            <div className="modal-content" style={{ maxWidth: '820px', width: '95%' }}>
                <div className="modal-header">
                    <h2>Import products</h2>
                    <button className="modal-close" onClick={onClose}>&times;</button>
                </div>

                {/* Step indicator */}
                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', fontSize: '0.8rem' }}>
                    {['Upload', 'Map columns', 'Confirm'].map((label, i) => {
                        const n = i + 1;
                        const done = step > n || step === 4;
                        const active = step === n;
                        return (
                            <div key={label} style={{
                                flex: 1, padding: '0.5rem 0.75rem', borderRadius: '6px', textAlign: 'center',
                                background: active ? '#5c3b8a' : done ? '#ede9f4' : 'var(--bg, #f3f4f6)',
                                color: active ? 'white' : done ? '#5c3b8a' : 'var(--text-muted, #6b7280)',
                                fontWeight: active ? 600 : 400,
                            }}>
                                {done && step !== n ? '✓ ' : `${n}. `}{label}
                            </div>
                        );
                    })}
                </div>

                {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

                {/* ── Step 1: upload ── */}
                {step === 1 && (
                    <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                        <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                            Upload a product export from your POS or spreadsheet. Any column
                            names will do — you&apos;ll match them to StockSync fields next.
                        </p>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".csv,.xlsx"
                            style={{ display: 'none' }}
                            onChange={(e) => { handleFile(e.target.files[0]); e.target.value = null; }}
                        />
                        <button className="btn" onClick={() => fileInputRef.current?.click()} disabled={loading}>
                            {loading
                                ? (<><span className="spinner"></span> Reading file...</>)
                                : (<><Upload size={18} /> Choose a .csv or .xlsx file</>)}
                        </button>
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-light, #9ca3af)', marginTop: '1rem' }}>
                            Nothing is saved until you confirm at step 3.
                        </p>
                    </div>
                )}

                {/* ── Step 2: map columns ── */}
                {step === 2 && (
                    <>
                        {templates.length > 0 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem', padding: '0.75rem', background: 'var(--bg, #f9fafb)', borderRadius: '6px' }}>
                                <span style={{ fontSize: '0.85rem', fontWeight: 500 }}>Load saved mapping:</span>
                                <select className="form-control" style={{ maxWidth: '260px' }} defaultValue="" onChange={(e) => loadTemplate(e.target.value)}>
                                    <option value="">Choose a saved mapping…</option>
                                    {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                                </select>
                            </div>
                        )}

                        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1rem' }}>
                            {file?.name} — {totalRows} data row{totalRows === 1 ? '' : 's'}.
                            We&apos;ve guessed the matches below; correct any that look wrong.
                        </p>

                        <div style={{ overflowX: 'auto', marginBottom: '1.25rem' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                                <thead>
                                    <tr>
                                        <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '2px solid #e5e7eb' }}>Your column</th>
                                        <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '2px solid #e5e7eb' }}>StockSync field</th>
                                        <th style={{ textAlign: 'left', padding: '0.5rem', borderBottom: '2px solid #e5e7eb' }}>Your first rows</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {headers.map((h, colIdx) => (
                                        <tr key={h}>
                                            <td style={{ padding: '0.5rem', borderBottom: '1px solid #f3f4f6', fontWeight: 500, whiteSpace: 'nowrap' }}>{h}</td>
                                            <td style={{ padding: '0.5rem', borderBottom: '1px solid #f3f4f6' }}>
                                                <select
                                                    className="form-control"
                                                    style={{ minWidth: '170px' }}
                                                    value={mapping[h] || SKIP}
                                                    onChange={(e) => setHeaderField(h, e.target.value)}
                                                >
                                                    <option value={SKIP}>Skip this column</option>
                                                    {STOCKSYNC_FIELDS.map((f) => (
                                                        <option key={f.key} value={f.key}>
                                                            {f.label}{f.required ? ' *' : ''}
                                                        </option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td style={{ padding: '0.5rem', borderBottom: '1px solid #f3f4f6', color: 'var(--text-muted)' }}>
                                                {preview.map((row, i) => (
                                                    <div key={i} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '220px' }}>
                                                        {row[colIdx] || <span style={{ color: '#d1d5db' }}>—</span>}
                                                    </div>
                                                ))}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {missingRequired.length > 0 && (
                            <div className="alert alert-error" style={{ marginBottom: '1rem', fontSize: '0.85rem' }}>
                                <AlertTriangle size={14} style={{ verticalAlign: 'text-bottom' }} />{' '}
                                Still to map: <strong>{missingRequired.join(', ')}</strong>
                            </div>
                        )}

                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                            <input type="checkbox" checked={saveAsTemplate} onChange={(e) => setSaveAsTemplate(e.target.checked)} />
                            <Save size={14} /> Save this mapping as a template
                        </label>
                        {saveAsTemplate && (
                            <input
                                type="text"
                                className="form-control"
                                placeholder="e.g. Quickbooks export"
                                value={templateName}
                                onChange={(e) => setTemplateName(e.target.value)}
                                style={{ maxWidth: '320px', marginBottom: '1rem' }}
                            />
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button className="btn btn-outline" onClick={() => { setStep(1); setFile(null); }}>Back</button>
                            <button className="btn" onClick={() => setStep(3)} disabled={missingRequired.length > 0}>
                                Continue
                            </button>
                        </div>
                    </>
                )}

                {/* ── Step 3: confirm ── */}
                {step === 3 && (
                    <div style={{ padding: '1rem 0' }}>
                        <p style={{ marginBottom: '1rem' }}>
                            Ready to import <strong>{totalRows}</strong> row{totalRows === 1 ? '' : 's'} from <strong>{file?.name}</strong>.
                        </p>
                        <ul style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.8, marginBottom: '1.5rem', paddingLeft: '1.25rem' }}>
                            {Object.entries(mapping).filter(([, f]) => f !== SKIP).map(([h, f]) => (
                                <li key={h}>
                                    <strong>{h}</strong> → {STOCKSYNC_FIELDS.find((x) => x.key === f)?.label}
                                </li>
                            ))}
                        </ul>
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-light, #9ca3af)', marginBottom: '1.5rem' }}>
                            Products are matched on SKU: existing ones are updated, new ones are created.
                        </p>

                        {loading && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', fontSize: '0.85rem' }}>
                                <span className="spinner" style={{ borderTopColor: '#5c3b8a', borderColor: 'rgba(92,59,138,0.2)' }}></span>
                                Importing {totalRows} rows…
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button className="btn btn-outline" onClick={() => setStep(2)} disabled={loading}>Back</button>
                            <button className="btn" onClick={runImport} disabled={loading}>
                                {loading ? 'Importing…' : `Import ${totalRows} rows`}
                            </button>
                        </div>
                    </div>
                )}

                {/* ── Step 4: result ── */}
                {step === 4 && result && (
                    <div style={{ padding: '1rem 0' }}>
                        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem' }}>
                            <div style={{ flex: 1, padding: '1rem', background: '#ecfdf5', borderRadius: '8px', textAlign: 'center' }}>
                                <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#047857' }}>{result.imported}</div>
                                <div style={{ fontSize: '0.8rem', color: '#047857' }}>imported</div>
                            </div>
                            <div style={{ flex: 1, padding: '1rem', background: result.skipped ? '#fffbeb' : 'var(--bg, #f9fafb)', borderRadius: '8px', textAlign: 'center' }}>
                                <div style={{ fontSize: '1.5rem', fontWeight: 700, color: result.skipped ? '#b45309' : 'var(--text-muted)' }}>{result.skipped}</div>
                                <div style={{ fontSize: '0.8rem', color: result.skipped ? '#b45309' : 'var(--text-muted)' }}>skipped</div>
                            </div>
                        </div>

                        {result.errors?.length > 0 && (
                            <>
                                <p style={{ fontSize: '0.85rem', fontWeight: 500, marginBottom: '0.5rem' }}>
                                    Rows that could not be imported:
                                </p>
                                <div style={{ maxHeight: '180px', overflowY: 'auto', fontSize: '0.8rem', border: '1px solid #e5e7eb', borderRadius: '6px', marginBottom: '1rem' }}>
                                    {result.errors.map((e, i) => (
                                        <div key={i} style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid #f3f4f6' }}>
                                            <strong>Row {e.row}</strong>
                                            {e.product ? ` (${e.product})` : ''} — {e.reason}
                                        </div>
                                    ))}
                                </div>
                                <button className="btn btn-outline" onClick={downloadErrorReport} style={{ marginBottom: '1rem' }}>
                                    <Download size={16} /> Download error report
                                </button>
                            </>
                        )}

                        {result.errors?.length === 0 && (
                            <p style={{ color: '#047857', fontSize: '0.9rem', marginBottom: '1rem' }}>
                                <Check size={16} style={{ verticalAlign: 'text-bottom' }} /> Every row imported cleanly.
                            </p>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                            <button className="btn" onClick={onClose}>Done</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ImportModal;
