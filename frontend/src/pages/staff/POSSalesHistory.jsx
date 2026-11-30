import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Printer, Receipt, ArrowLeft, Eye, X } from 'lucide-react';
import { getPosSales, getPosSale } from '../../utils/api';

/**
 * Past sales for this store, newest first, with receipt reprint.
 *
 * The printed surface is the same 80mm layout the till produces, so a reprint
 * is indistinguishable from the original receipt apart from the data being
 * re-read from the database.
 */

const PAYMENT_LABELS = {
    cash: 'Cash',
    transfer: 'Bank Transfer',
    pos_terminal: 'POS Terminal',
};

const methodLabel = (value) => PAYMENT_LABELS[value] || value;

const formatAmount = (value, prefix) => {
    const n = Number(value);
    return Number.isFinite(n)
        ? `${prefix}${n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '—';
};

const formatNaira = (value) => formatAmount(value, '₦');

/** Monospace faces and thermal ROMs have no U+20A6; use the ISO code. */
const formatReceiptAmount = (value) => formatAmount(value, 'NGN ');

const RECEIPT_PAGE_CSS = '@page { size: 80mm auto; margin: 0; }';

const POSSalesHistory = () => {
    const [sales, setSales] = useState([]);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalSales, setTotalSales] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [selected, setSelected] = useState(null);
    const [loadingSale, setLoadingSale] = useState(null);

    const pageStyleRef = useRef(null);

    // `loading` already starts true, so the fetch itself sets no state before
    // its first await — which keeps the mount effect below free of the
    // synchronous setState that cascades renders. Paging through goes via
    // goToPage, which puts the spinner back up first.
    const load = useCallback(async (nextPage) => {
        try {
            const data = await getPosSales(nextPage);
            setSales(data.sales);
            setTotalPages(data.totalPages);
            setTotalSales(data.total);
            setPage(data.page);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(1); }, [load]);

    const goToPage = (nextPage) => {
        setLoading(true);
        setError('');
        load(nextPage);
    };

    // Escape closes the receipt, matching the logout modal's behaviour.
    useEffect(() => {
        if (!selected) return;
        const onKeyDown = (e) => { if (e.key === 'Escape') setSelected(null); };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [selected]);

    const viewSale = async (saleId) => {
        setLoadingSale(saleId);
        setError('');
        try {
            setSelected(await getPosSale(saleId));
        } catch (err) {
            setError(err.message);
        } finally {
            setLoadingSale(null);
        }
    };

    // @page cannot be varied by class, so inject the size just before the
    // dialog opens and clear it afterwards.
    const printReceipt = () => {
        if (!pageStyleRef.current) {
            pageStyleRef.current = document.createElement('style');
            document.head.appendChild(pageStyleRef.current);
        }
        pageStyleRef.current.textContent = RECEIPT_PAGE_CSS;

        window.setTimeout(() => {
            window.print();
            if (pageStyleRef.current) pageStyleRef.current.textContent = '';
        }, 50);
    };

    const soldAt = selected ? new Date(selected.created_at) : null;

    return (
        <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                <h1 style={{ marginTop: 0, marginBottom: '0.25rem' }}>Sales History</h1>
                <Link to="/staff/pos" className="btn btn-outline">
                    <ArrowLeft size={18} /> Back to till
                </Link>
            </div>

            <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                {totalSales > 0
                    ? `${totalSales} sale${totalSales !== 1 ? 's' : ''} recorded at this store.`
                    : 'Sales recorded at this store appear here.'}
            </p>

            {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

            {loading ? (
                <div className="card" style={{ padding: '1.5rem', color: 'var(--text-muted)' }}>Loading sales…</div>
            ) : sales.length === 0 ? (
                <div className="card" style={{ padding: '1.5rem' }}>
                    <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                        No sales yet. <Link to="/staff/pos">Open the till</Link> to ring one up.
                    </p>
                </div>
            ) : (
                <>
                    <div className="table-container">
                        <table>
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Cashier</th>
                                    <th style={{ textAlign: 'center' }}>Items</th>
                                    <th>Payment</th>
                                    <th style={{ textAlign: 'right' }}>Total</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                {sales.map((sale) => (
                                    <tr key={sale.id}>
                                        <td>{new Date(sale.created_at).toLocaleString('en-GB')}</td>
                                        <td>{sale.cashier_name || '—'}</td>
                                        <td style={{ textAlign: 'center' }}>{sale.item_count}</td>
                                        <td>{methodLabel(sale.payment_method)}</td>
                                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatNaira(sale.total)}</td>
                                        <td style={{ textAlign: 'right' }}>
                                            <button
                                                className="btn btn-outline"
                                                onClick={() => viewSale(sale.id)}
                                                disabled={loadingSale === sale.id}
                                                style={{ padding: '0.35rem 0.75rem', whiteSpace: 'nowrap' }}
                                            >
                                                {loadingSale === sale.id
                                                    ? <span className="spinner"></span>
                                                    : <><Eye size={16} /> View / Reprint</>}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {totalPages > 1 && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '1rem' }}>
                            <button className="btn btn-outline" onClick={() => goToPage(page - 1)} disabled={page <= 1}>
                                Previous
                            </button>
                            <span style={{ color: 'var(--text-muted)' }}>Page {page} of {totalPages}</span>
                            <button className="btn btn-outline" onClick={() => goToPage(page + 1)} disabled={page >= totalPages}>
                                Next
                            </button>
                        </div>
                    )}
                </>
            )}

            {/* ── Receipt viewer ─────────────────────────────────────────── */}
            {selected && (
                <div className="card" style={{ padding: '1.5rem', maxWidth: '560px', marginTop: '1.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
                            <Receipt size={20} /> Receipt
                        </div>
                        <button
                            className="btn btn-outline"
                            onClick={() => setSelected(null)}
                            aria-label="Close receipt"
                            style={{ padding: '0.3rem 0.5rem' }}
                        >
                            <X size={16} />
                        </button>
                    </div>

                    <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: '1rem' }}>{selected.store_name}</div>
                    {selected.store_address && (
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{selected.store_address}</div>
                    )}
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.5rem' }}>
                        {soldAt?.toLocaleString('en-GB')} · Cashier: {selected.cashier_name || '—'}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem' }}>
                        Receipt {selected.sale_id}
                    </div>

                    <div className="table-container" style={{ marginTop: '1.25rem' }}>
                        <table>
                            <thead>
                                <tr>
                                    <th>Item</th>
                                    <th style={{ textAlign: 'center' }}>Qty</th>
                                    <th style={{ textAlign: 'right' }}>Line total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {selected.items.map((line, i) => (
                                    <tr key={`${line.product_id}-${i}`}>
                                        <td>
                                            {line.item_name}
                                            <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                                                {formatNaira(line.unit_price)} each
                                            </div>
                                        </td>
                                        <td style={{ textAlign: 'center' }}>{line.quantity}</td>
                                        <td style={{ textAlign: 'right' }}>{formatNaira(line.line_total)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div style={{ marginTop: '1.25rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0' }}>
                            <span>Subtotal</span><span>{formatNaira(selected.subtotal)}</span>
                        </div>
                        {Number(selected.discount) > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0' }}>
                                <span>Discount</span><span>- {formatNaira(selected.discount)}</span>
                            </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0' }}>
                            <span>VAT {Number(selected.vat) === 0 ? '(exempt)' : '7.5%'}</span>
                            <span>{formatNaira(selected.vat)}</span>
                        </div>
                        <div style={{
                            display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
                            borderTop: '1px solid #E2E8F0', marginTop: '0.5rem', paddingTop: '0.5rem',
                        }}>
                            <strong>Total</strong>
                            <span style={{ fontSize: '1.5rem', fontWeight: 800, color: '#5c3b8a' }}>
                                {formatNaira(selected.total)}
                            </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0', marginTop: '0.5rem' }}>
                            <span>Paid by</span><span>{methodLabel(selected.payment_method)}</span>
                        </div>
                        {selected.payment_method === 'cash' && (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0' }}>
                                    <span>Tendered</span><span>{formatNaira(selected.amount_tendered)}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0', fontWeight: 700 }}>
                                    <span>Change given</span><span>{formatNaira(selected.change_given)}</span>
                                </div>
                            </>
                        )}
                    </div>

                    <button className="btn" onClick={printReceipt} style={{ marginTop: '1.5rem' }}>
                        <Printer size={18} /> Print receipt
                    </button>
                </div>
            )}

            {/*
              Portaled into <body> so the print rule, which hides
              `body > *:not(#pos-receipt)`, leaves it standing.
            */}
            {selected && createPortal(
                <div id="pos-receipt">
                    <div className="pos-receipt-store">{selected.store_name}</div>
                    {selected.store_address && (
                        <div className="pos-receipt-centre">{selected.store_address}</div>
                    )}
                    <div className="pos-receipt-rule" />

                    <div className="pos-receipt-meta">{soldAt?.toLocaleString('en-GB')}</div>
                    <div className="pos-receipt-meta">Cashier: {selected.cashier_name || '—'}</div>
                    <div className="pos-receipt-meta">Receipt: {String(selected.sale_id).slice(0, 8).toUpperCase()}</div>
                    <div className="pos-receipt-meta">REPRINT</div>
                    <div className="pos-receipt-rule" />

                    {selected.items.map((line, i) => (
                        <div key={`${line.product_id}-${i}`} className="pos-receipt-item">
                            <div className="pos-receipt-item-name">{line.item_name}</div>
                            <div className="pos-receipt-line">
                                <span>{line.quantity} x {formatReceiptAmount(line.unit_price)}</span>
                                <span>{formatReceiptAmount(line.line_total)}</span>
                            </div>
                        </div>
                    ))}

                    <div className="pos-receipt-rule" />
                    <div className="pos-receipt-line">
                        <span>Subtotal</span><span>{formatReceiptAmount(selected.subtotal)}</span>
                    </div>
                    {Number(selected.discount) > 0 && (
                        <div className="pos-receipt-line">
                            <span>Discount</span><span>-{formatReceiptAmount(selected.discount)}</span>
                        </div>
                    )}
                    <div className="pos-receipt-line">
                        <span>VAT {Number(selected.vat) === 0 ? '(exempt)' : '7.5%'}</span>
                        <span>{formatReceiptAmount(selected.vat)}</span>
                    </div>
                    <div className="pos-receipt-line pos-receipt-total">
                        <span>TOTAL</span><span>{formatReceiptAmount(selected.total)}</span>
                    </div>
                    <div className="pos-receipt-rule" />
                    <div className="pos-receipt-line">
                        <span>{methodLabel(selected.payment_method)}</span>
                        <span>{formatReceiptAmount(selected.total)}</span>
                    </div>
                    {selected.payment_method === 'cash' && (
                        <>
                            <div className="pos-receipt-line">
                                <span>Tendered</span><span>{formatReceiptAmount(selected.amount_tendered)}</span>
                            </div>
                            <div className="pos-receipt-line">
                                <span>Change</span><span>{formatReceiptAmount(selected.change_given)}</span>
                            </div>
                        </>
                    )}
                    <div className="pos-receipt-rule" />
                    <div className="pos-receipt-centre">Thank you for shopping with us</div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default POSSalesHistory;
