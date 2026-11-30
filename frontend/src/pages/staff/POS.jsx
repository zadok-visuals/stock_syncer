import { useState, useRef, useEffect, useCallback, useMemo, useContext } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
    ScanLine, Search, Trash2, Printer, Receipt, Banknote,
    Landmark, CreditCard, History, Plus, Minus,
} from 'lucide-react';
import { lookupBarcode, posCheckout } from '../../utils/api';
import { AuthContext } from '../../context/AuthContext';

/**
 * Point of sale till: scan into a cart, take payment, print a receipt.
 *
 * USB barcode scanners behave like keyboards — they type the code and press
 * Enter — so the scan input is the primary path and is refocused after every
 * scan, successful or not, so the next item lands without a click.
 *
 * Prices here are for the cashier's eyes only. The checkout call sends product
 * ids and quantities, and the server re-reads unit_price from the database, so
 * what the customer is charged never comes from this screen. The totals below
 * are recomputed from the server's response once the sale is confirmed.
 */

const VAT_RATE = 0.075;

const PAYMENT_METHODS = [
    { value: 'cash', label: 'Cash', Icon: Banknote },
    { value: 'transfer', label: 'Bank Transfer', Icon: Landmark },
    { value: 'pos_terminal', label: 'POS Terminal', Icon: CreditCard },
];

const methodLabel = (value) =>
    PAYMENT_METHODS.find((m) => m.value === value)?.label || value;

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const formatAmount = (value, prefix) => {
    const n = Number(value);
    return Number.isFinite(n)
        ? `${prefix}${n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '—';
};

/** On screen the naira sign renders. */
const formatNaira = (value) => formatAmount(value, '₦');

/**
 * The receipt prints in monospace, and no common monospace font — nor most
 * thermal printer ROMs — carries U+20A6; it comes out as tofu. Use the ISO
 * code on the printed surface instead, as the shelf-edge receipt does.
 */
const formatReceiptAmount = (value) => formatAmount(value, 'NGN ');

const RECEIPT_PAGE_CSS = '@page { size: 80mm auto; margin: 0; }';

const POS = () => {
    const { user } = useContext(AuthContext);

    const [code, setCode] = useState('');
    const [cart, setCart] = useState([]);
    const [scanError, setScanError] = useState('');
    const [looking, setLooking] = useState(false);

    const [vatExempt, setVatExempt] = useState(false);
    const [discountInput, setDiscountInput] = useState('');
    const [paymentMethod, setPaymentMethod] = useState('cash');
    const [tenderedInput, setTenderedInput] = useState('');

    const [submitting, setSubmitting] = useState(false);
    const [checkoutError, setCheckoutError] = useState('');
    const [sale, setSale] = useState(null);

    const inputRef = useRef(null);
    const pageStyleRef = useRef(null);

    // The scanner types into whichever element has focus, so keep it here
    // whenever the cart is on screen.
    useEffect(() => {
        if (!sale) inputRef.current?.focus();
    }, [sale]);

    // ── Totals ──────────────────────────────────────────────────────────────
    const subtotal = useMemo(
        () => round2(cart.reduce((sum, line) => sum + Number(line.unit_price) * line.quantity, 0)),
        [cart]
    );

    const discount = useMemo(() => {
        const n = Number(discountInput);
        if (!Number.isFinite(n) || n <= 0) return 0;
        // A discount larger than the basket would make the total negative; the
        // server rejects that outright, so clamp it here rather than show a
        // figure the cashier cannot charge.
        return round2(Math.min(n, subtotal));
    }, [discountInput, subtotal]);

    // VAT is charged on what the customer actually pays, so the discount comes
    // off first. The server applies the same order.
    const netSubtotal = round2(subtotal - discount);
    const vat = vatExempt ? 0 : round2(netSubtotal * VAT_RATE);
    const total = round2(netSubtotal + vat);

    const tendered = Number(tenderedInput);
    const hasTendered = tenderedInput !== '' && Number.isFinite(tendered);
    const change = hasTendered ? round2(tendered - total) : null;
    const shortBy = hasTendered && change < 0 ? Math.abs(change) : 0;

    const cashShort = paymentMethod === 'cash' && (!hasTendered || change < 0);

    // ── Scanning ────────────────────────────────────────────────────────────
    const addToCart = useCallback((product) => {
        setCart((current) => {
            const existing = current.find((line) => line.product_id === product.product_id);
            if (existing) {
                return current.map((line) =>
                    line.product_id === product.product_id
                        ? { ...line, quantity: line.quantity + 1 }
                        : line
                );
            }
            return [
                ...current,
                {
                    product_id: product.product_id,
                    item_name: product.item_name,
                    sku: product.sku,
                    barcode: product.barcode,
                    unit_price: Number(product.unit_price),
                    quantity: 1,
                },
            ];
        });
    }, []);

    const lookup = useCallback(async (raw) => {
        const value = String(raw || '').trim();
        if (!value) return;

        setLooking(true);
        setScanError('');
        setCheckoutError('');

        try {
            const product = await lookupBarcode(value);

            if (product.unit_price === null || product.unit_price === undefined) {
                setScanError(`${product.item_name} has no unit price set and cannot be sold. Ask an admin to price it.`);
            } else {
                addToCart(product);
            }
        } catch (err) {
            setScanError(err.status === 404 ? 'Product not found' : err.message);
        } finally {
            setLooking(false);
            // Clear and refocus either way, so the next scan lands immediately.
            setCode('');
            inputRef.current?.focus();
        }
    }, [addToCart]);

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            lookup(code);
        }
    };

    // ── Cart editing ────────────────────────────────────────────────────────
    const setQuantity = (productId, next) => {
        const qty = Number.parseInt(next, 10);
        setCart((current) =>
            current.map((line) =>
                line.product_id === productId
                    ? { ...line, quantity: Number.isFinite(qty) && qty > 0 ? qty : 1 }
                    : line
            )
        );
    };

    const bumpQuantity = (productId, by) => {
        setCart((current) =>
            current.map((line) =>
                line.product_id === productId
                    ? { ...line, quantity: Math.max(1, line.quantity + by) }
                    : line
            )
        );
    };

    const removeLine = (productId) => {
        setCart((current) => current.filter((line) => line.product_id !== productId));
        inputRef.current?.focus();
    };

    // ── Checkout ────────────────────────────────────────────────────────────
    const confirmSale = async () => {
        if (cart.length === 0 || submitting) return;

        setSubmitting(true);
        setCheckoutError('');

        try {
            const result = await posCheckout({
                items: cart.map(({ product_id, quantity }) => ({ product_id, quantity })),
                payment_method: paymentMethod,
                amount_tendered: paymentMethod === 'cash' ? tendered : undefined,
                discount,
                vat_exempt: vatExempt,
            });
            setSale(result);
        } catch (err) {
            setCheckoutError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    const newSale = () => {
        setSale(null);
        setCart([]);
        setCode('');
        setDiscountInput('');
        setTenderedInput('');
        setPaymentMethod('cash');
        setVatExempt(false);
        setScanError('');
        setCheckoutError('');
        // The effect above refocuses once `sale` clears.
    };

    // ── Printing ────────────────────────────────────────────────────────────
    // @page cannot be varied by class, so the size rule is injected just
    // before the dialog opens and cleared afterwards — the same approach the
    // shelf-edge label screen takes, and clearing it keeps the two from
    // fighting over the page size.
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

    const soldAt = sale ? new Date(sale.created_at) : null;

    return (
        <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                <h1 style={{ marginTop: 0, marginBottom: '0.25rem' }}>Point of Sale</h1>
                <Link to="/staff/pos/history" className="btn btn-outline">
                    <History size={18} /> Sales History
                </Link>
            </div>

            {!sale && (
                <>
                    {/* ── Section A: scanner ─────────────────────────────── */}
                    <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                        Scan each item with the USB scanner, or type a barcode, EAN or SKU and press Enter.
                    </p>

                    <div className="card" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
                        <label htmlFor="pos-scan" className="auth-label">Scan barcode, EAN, or enter SKU</label>
                        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                            <input
                                id="pos-scan"
                                ref={inputRef}
                                className="form-control"
                                value={code}
                                onChange={(e) => setCode(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder="Scan barcode, EAN, or enter SKU"
                                autoComplete="off"
                                autoFocus
                                style={{ flex: 1 }}
                            />
                            <button className="btn" onClick={() => lookup(code)} disabled={looking || !code.trim()}>
                                {looking ? <span className="spinner"></span> : <Search size={18} />}
                            </button>
                        </div>

                        {scanError && (
                            <div style={{ color: 'var(--error, #c62828)', marginTop: '0.75rem', fontSize: '0.9rem', fontWeight: 500 }}>
                                <ScanLine size={16} style={{ verticalAlign: 'text-bottom' }} /> {scanError}
                            </div>
                        )}
                    </div>

                    {/* ── Section B: cart ────────────────────────────────── */}
                    <div className="card" style={{ padding: '1.5rem' }}>
                        <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>
                            Cart {cart.length > 0 && <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>· {cart.length} line{cart.length !== 1 ? 's' : ''}</span>}
                        </h2>

                        {cart.length === 0 ? (
                            <p style={{ color: 'var(--text-muted)', margin: '1rem 0 0' }}>
                                Nothing scanned yet. The cart fills as you scan.
                            </p>
                        ) : (
                            <div className="table-container" style={{ marginTop: '1rem' }}>
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Product</th>
                                            <th style={{ textAlign: 'right' }}>Unit price</th>
                                            <th style={{ textAlign: 'center' }}>Qty</th>
                                            <th style={{ textAlign: 'right' }}>Line total</th>
                                            <th></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {cart.map((line) => (
                                            <tr key={line.product_id}>
                                                <td>
                                                    <div style={{ fontWeight: 600 }}>{line.item_name}</div>
                                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                                                        {line.sku ? `SKU ${line.sku}` : ''}
                                                        {line.barcode ? `${line.sku ? ' · ' : ''}EAN ${line.barcode}` : ''}
                                                    </div>
                                                </td>
                                                <td style={{ textAlign: 'right' }}>{formatNaira(line.unit_price)}</td>
                                                <td>
                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem' }}>
                                                        <button
                                                            className="btn btn-outline"
                                                            onClick={() => bumpQuantity(line.product_id, -1)}
                                                            aria-label={`Reduce quantity of ${line.item_name}`}
                                                            style={{ padding: '0.25rem 0.4rem' }}
                                                        >
                                                            <Minus size={14} />
                                                        </button>
                                                        <input
                                                            className="form-control"
                                                            type="number"
                                                            min="1"
                                                            step="1"
                                                            value={line.quantity}
                                                            onChange={(e) => setQuantity(line.product_id, e.target.value)}
                                                            aria-label={`Quantity of ${line.item_name}`}
                                                            style={{ width: '4.5rem', textAlign: 'center', padding: '0.35rem' }}
                                                        />
                                                        <button
                                                            className="btn btn-outline"
                                                            onClick={() => bumpQuantity(line.product_id, 1)}
                                                            aria-label={`Increase quantity of ${line.item_name}`}
                                                            style={{ padding: '0.25rem 0.4rem' }}
                                                        >
                                                            <Plus size={14} />
                                                        </button>
                                                    </div>
                                                </td>
                                                <td style={{ textAlign: 'right', fontWeight: 600 }}>
                                                    {formatNaira(round2(line.unit_price * line.quantity))}
                                                </td>
                                                <td style={{ textAlign: 'right' }}>
                                                    <button
                                                        className="btn btn-danger"
                                                        onClick={() => removeLine(line.product_id)}
                                                        aria-label={`Remove ${line.item_name}`}
                                                        style={{ padding: '0.35rem 0.5rem' }}
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {/* ── Totals ─────────────────────────────────────── */}
                        <div style={{ maxWidth: '420px', marginLeft: 'auto', marginTop: '1.5rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0' }}>
                                <span>Subtotal</span>
                                <strong>{formatNaira(subtotal)}</strong>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.4rem 0', gap: '1rem' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', margin: 0 }}>
                                    <input
                                        type="checkbox"
                                        checked={vatExempt}
                                        onChange={(e) => setVatExempt(e.target.checked)}
                                    />
                                    <span>Tax exempt (no VAT)</span>
                                </label>
                                <span>
                                    VAT 7.5% <strong>{vatExempt ? '—' : formatNaira(vat)}</strong>
                                </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.4rem 0', gap: '1rem' }}>
                                <label htmlFor="pos-discount" style={{ margin: 0 }}>Discount</label>
                                <input
                                    id="pos-discount"
                                    className="form-control"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    placeholder="0.00"
                                    value={discountInput}
                                    onChange={(e) => setDiscountInput(e.target.value)}
                                    style={{ width: '10rem', textAlign: 'right' }}
                                />
                            </div>

                            <div style={{
                                display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
                                borderTop: '1px solid #E2E8F0', marginTop: '0.75rem', paddingTop: '0.75rem',
                            }}>
                                <span style={{ fontSize: '1.1rem', fontWeight: 600 }}>Total</span>
                                <span style={{ fontSize: '2rem', fontWeight: 800, color: '#5c3b8a' }}>
                                    {formatNaira(total)}
                                </span>
                            </div>
                        </div>

                        {/* ── Payment ────────────────────────────────────── */}
                        <div style={{ marginTop: '1.5rem', borderTop: '1px solid #E2E8F0', paddingTop: '1.25rem' }}>
                            <div className="auth-label" style={{ marginBottom: '0.5rem' }}>Payment method</div>
                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                {PAYMENT_METHODS.map(({ value, label, Icon }) => (
                                    <button
                                        key={value}
                                        className={paymentMethod === value ? 'btn' : 'btn btn-outline'}
                                        onClick={() => setPaymentMethod(value)}
                                        aria-pressed={paymentMethod === value}
                                        style={{ borderRadius: '999px', padding: '0.5rem 1.1rem' }}
                                    >
                                        <Icon size={16} /> {label}
                                    </button>
                                ))}
                            </div>

                            {paymentMethod === 'cash' && (
                                <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'flex-end', marginTop: '1.25rem' }}>
                                    <div>
                                        <label htmlFor="pos-tendered" className="auth-label">Amount tendered</label>
                                        <input
                                            id="pos-tendered"
                                            className="form-control"
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            placeholder="0.00"
                                            value={tenderedInput}
                                            onChange={(e) => setTenderedInput(e.target.value)}
                                            style={{ width: '12rem', marginTop: '0.4rem' }}
                                        />
                                    </div>
                                    <div>
                                        <div className="auth-label">Change due</div>
                                        <div style={{
                                            fontSize: '1.5rem', fontWeight: 700, marginTop: '0.4rem',
                                            color: shortBy > 0 ? 'var(--error, #c62828)' : '#15803d',
                                        }}>
                                            {!hasTendered ? '—' : shortBy > 0 ? `Short ${formatNaira(shortBy)}` : formatNaira(change)}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {checkoutError && (
                                <div className="alert alert-error" style={{ marginTop: '1.25rem' }}>
                                    {checkoutError}
                                </div>
                            )}

                            <button
                                className="btn"
                                onClick={confirmSale}
                                disabled={cart.length === 0 || submitting || cashShort}
                                style={{ marginTop: '1.25rem', padding: '0.75rem 1.75rem', fontSize: '1rem' }}
                            >
                                {submitting ? <span className="spinner"></span> : <Receipt size={18} />}
                                {submitting ? ' Recording sale…' : ` Confirm sale · ${formatNaira(total)}`}
                            </button>

                            {cart.length > 0 && cashShort && (
                                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.5rem' }}>
                                    Enter an amount tendered that covers the total to confirm a cash sale.
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}

            {/* ── Section C: receipt ─────────────────────────────────────── */}
            {sale && (
                <div className="card" style={{ padding: '1.5rem', maxWidth: '560px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#15803d', fontWeight: 700, marginBottom: '1rem' }}>
                        <Receipt size={20} /> Sale completed
                    </div>

                    <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{sale.store_name}</div>
                    {sale.store_address && (
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{sale.store_address}</div>
                    )}
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.5rem' }}>
                        {soldAt?.toLocaleString('en-GB')}
                        {' · '}Cashier: {sale.cashier_name || user?.name || '—'}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem' }}>
                        Receipt {sale.sale_id}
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
                                {sale.items.map((line) => (
                                    <tr key={line.product_id}>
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
                            <span>Subtotal</span><span>{formatNaira(sale.subtotal)}</span>
                        </div>
                        {Number(sale.discount) > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0' }}>
                                <span>Discount</span><span>- {formatNaira(sale.discount)}</span>
                            </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0' }}>
                            <span>VAT {Number(sale.vat) === 0 ? '(exempt)' : '7.5%'}</span>
                            <span>{formatNaira(sale.vat)}</span>
                        </div>
                        <div style={{
                            display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
                            borderTop: '1px solid #E2E8F0', marginTop: '0.5rem', paddingTop: '0.5rem',
                        }}>
                            <strong>Total</strong>
                            <span style={{ fontSize: '1.5rem', fontWeight: 800, color: '#5c3b8a' }}>
                                {formatNaira(sale.total)}
                            </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0', marginTop: '0.5rem' }}>
                            <span>Paid by</span><span>{methodLabel(sale.payment_method)}</span>
                        </div>
                        {sale.payment_method === 'cash' && (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0' }}>
                                    <span>Tendered</span><span>{formatNaira(sale.amount_tendered)}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0', fontWeight: 700 }}>
                                    <span>Change given</span><span>{formatNaira(sale.change_given)}</span>
                                </div>
                            </>
                        )}
                    </div>

                    {sale.low_stock?.length > 0 && (
                        <div className="alert alert-error" style={{ marginTop: '1.25rem', fontSize: '0.85rem' }}>
                            Now at or below the reorder threshold:{' '}
                            {sale.low_stock.map((p) => `${p.item_name} (${p.quantity} left)`).join(', ')}
                        </div>
                    )}

                    <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '1.5rem' }}>
                        <button className="btn" onClick={printReceipt}>
                            <Printer size={18} /> Print receipt
                        </button>
                        <button className="btn btn-outline" onClick={newSale}>
                            <Plus size={18} /> New sale
                        </button>
                    </div>
                </div>
            )}

            {/*
              The printed surface. It is rendered into <body> through a portal
              rather than left in the React tree, because the print rule hides
              `body > *:not(#pos-receipt)` — as a descendant of the app root it
              would be hidden along with everything else.
            */}
            {sale && createPortal(
                <div id="pos-receipt">
                    <div className="pos-receipt-store">{sale.store_name}</div>
                    {sale.store_address && (
                        <div className="pos-receipt-centre">{sale.store_address}</div>
                    )}
                    <div className="pos-receipt-rule" />

                    <div className="pos-receipt-meta">{soldAt?.toLocaleString('en-GB')}</div>
                    <div className="pos-receipt-meta">Cashier: {sale.cashier_name || user?.name || '—'}</div>
                    <div className="pos-receipt-meta">Receipt: {String(sale.sale_id).slice(0, 8).toUpperCase()}</div>
                    <div className="pos-receipt-rule" />

                    {sale.items.map((line) => (
                        <div key={line.product_id} className="pos-receipt-item">
                            <div className="pos-receipt-item-name">{line.item_name}</div>
                            <div className="pos-receipt-line">
                                <span>{line.quantity} x {formatReceiptAmount(line.unit_price)}</span>
                                <span>{formatReceiptAmount(line.line_total)}</span>
                            </div>
                        </div>
                    ))}

                    <div className="pos-receipt-rule" />
                    <div className="pos-receipt-line">
                        <span>Subtotal</span><span>{formatReceiptAmount(sale.subtotal)}</span>
                    </div>
                    {Number(sale.discount) > 0 && (
                        <div className="pos-receipt-line">
                            <span>Discount</span><span>-{formatReceiptAmount(sale.discount)}</span>
                        </div>
                    )}
                    <div className="pos-receipt-line">
                        <span>VAT {Number(sale.vat) === 0 ? '(exempt)' : '7.5%'}</span>
                        <span>{formatReceiptAmount(sale.vat)}</span>
                    </div>
                    <div className="pos-receipt-line pos-receipt-total">
                        <span>TOTAL</span><span>{formatReceiptAmount(sale.total)}</span>
                    </div>
                    <div className="pos-receipt-rule" />
                    <div className="pos-receipt-line">
                        <span>{methodLabel(sale.payment_method)}</span>
                        <span>{formatReceiptAmount(sale.total)}</span>
                    </div>
                    {sale.payment_method === 'cash' && (
                        <>
                            <div className="pos-receipt-line">
                                <span>Tendered</span><span>{formatReceiptAmount(sale.amount_tendered)}</span>
                            </div>
                            <div className="pos-receipt-line">
                                <span>Change</span><span>{formatReceiptAmount(sale.change_given)}</span>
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

export default POS;
