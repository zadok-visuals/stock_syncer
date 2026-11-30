import { useState, useRef, useEffect, useCallback } from 'react';
import { ScanLine, Camera, CameraOff, Printer, Receipt, Search } from 'lucide-react';
import JsBarcode from 'jsbarcode';
import { lookupBarcode } from '../../utils/api';

/**
 * Scan a barcode, print a shelf-edge price label or a till receipt.
 *
 * USB barcode scanners behave like keyboards: they type the code and press
 * Enter, so the text input is the primary path and stays focused. The camera
 * is the fallback for staff on a phone or tablet.
 *
 * Print sizing is injected as an @page rule just before window.print(),
 * because @page cannot be varied by class.
 */

const LABEL_PAGE_CSS = '@page { size: 58mm 40mm; margin: 0; }';
const RECEIPT_PAGE_CSS = '@page { size: 80mm auto; margin: 0; }';

const formatAmount = (value, prefix) => {
    const n = Number(value);
    return Number.isFinite(n)
        ? `${prefix}${n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '—';
};

/** On screen and on the label (Arial), the naira sign renders. */
const formatNaira = (value) => formatAmount(value, '₦');

/**
 * Receipts print in a monospace face, and no common monospace font — nor most
 * thermal printer ROMs — carries U+20A6. Measured in-browser: Courier New,
 * DejaVu Sans Mono, Liberation Mono and Menlo all fall back to tofu, which
 * shows up as a stray "W". Use the ISO code there instead.
 */
const formatReceiptAmount = (value) => formatAmount(value, 'NGN ');

const ScanToPrint = () => {
    const [code, setCode] = useState('');
    const [product, setProduct] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [cameraOn, setCameraOn] = useState(false);
    const [cameraError, setCameraError] = useState('');
    const [printedAt, setPrintedAt] = useState(null);

    const inputRef = useRef(null);
    const videoRef = useRef(null);
    const readerRef = useRef(null);
    const barcodeSvgRef = useRef(null);
    const receiptBarcodeSvgRef = useRef(null);
    const pageStyleRef = useRef(null);

    // The scanner types into whichever element has focus, so keep it here.
    useEffect(() => {
        inputRef.current?.focus();
    }, []);

    const lookup = useCallback(async (raw) => {
        const value = String(raw || '').trim();
        if (!value) return;

        setLoading(true);
        setError('');
        try {
            const data = await lookupBarcode(value);
            setProduct(data);
            setPrintedAt(new Date());
        } catch (err) {
            setProduct(null);
            setError(err.message === 'Product not found' ? 'Product not found.' : err.message);
        } finally {
            setLoading(false);
            setCode('');
            inputRef.current?.focus();
        }
    }, []);

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            lookup(code);
        }
    };

    // ── Camera ──────────────────────────────────────────────────────────────
    const stopCamera = useCallback(() => {
        try {
            readerRef.current?.reset();
        } catch {
            // Already torn down.
        }
        readerRef.current = null;
    }, []);

    useEffect(() => {
        if (!cameraOn) {
            stopCamera();
            return;
        }

        let cancelled = false;
        setCameraError('');

        (async () => {
            try {
                // Loaded on demand: ZXing is large and most staff use a USB scanner.
                const { BrowserMultiFormatReader } = await import('@zxing/library');
                if (cancelled) return;

                const reader = new BrowserMultiFormatReader();
                readerRef.current = reader;

                await reader.decodeFromVideoDevice(null, videoRef.current, (result) => {
                    if (result) {
                        lookup(result.getText());
                        setCameraOn(false);
                    }
                });
            } catch (err) {
                if (!cancelled) {
                    setCameraError(
                        err?.name === 'NotAllowedError'
                            ? 'Camera permission was denied. Allow access, or use a USB scanner.'
                            : 'Could not start the camera. Note that browsers only allow it over HTTPS.'
                    );
                    setCameraOn(false);
                }
            }
        })();

        return () => { cancelled = true; stopCamera(); };
    }, [cameraOn, lookup, stopCamera]);

    useEffect(() => stopCamera, [stopCamera]);

    // ── Barcode rendering ───────────────────────────────────────────────────
    useEffect(() => {
        if (!product?.sku) return;
        [barcodeSvgRef, receiptBarcodeSvgRef].forEach((ref) => {
            if (!ref.current) return;
            try {
                JsBarcode(ref.current, product.sku, {
                    format: 'CODE128',
                    width: 1.6,
                    height: 34,
                    fontSize: 11,
                    margin: 0,
                    displayValue: true,
                });
            } catch {
                // A SKU Code128 cannot encode: the label still prints without it.
            }
        });
    }, [product]);

    // ── Printing ────────────────────────────────────────────────────────────
    const print = (mode) => {
        setPrintedAt(new Date());

        if (!pageStyleRef.current) {
            pageStyleRef.current = document.createElement('style');
            document.head.appendChild(pageStyleRef.current);
        }
        pageStyleRef.current.textContent = mode === 'label' ? LABEL_PAGE_CSS : RECEIPT_PAGE_CSS;

        document.body.classList.remove('print-mode-label', 'print-mode-receipt');
        document.body.classList.add(`print-mode-${mode}`);

        // Let the class and @page rule apply before the dialog opens.
        window.setTimeout(() => {
            window.print();
            document.body.classList.remove('print-mode-label', 'print-mode-receipt');
        }, 50);
    };

    return (
        <div>
            <h1 style={{ marginTop: 0 }}>Print Labels</h1>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                Scan a product barcode with your USB scanner — the manufacturer EAN on the packaging or one of your own SKU labels — or type a code and press Enter.
            </p>

            <div className="card" style={{ padding: '1.5rem', marginBottom: '1.5rem', maxWidth: '560px' }}>
                <label htmlFor="barcode" className="auth-label">Scan barcode, EAN, or enter SKU</label>
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                    <input
                        id="barcode"
                        ref={inputRef}
                        className="form-control"
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Scan barcode, EAN, or enter SKU"
                        autoComplete="off"
                        style={{ flex: 1 }}
                    />
                    <button className="btn" onClick={() => lookup(code)} disabled={loading || !code.trim()}>
                        {loading ? <span className="spinner"></span> : <Search size={18} />}
                    </button>
                </div>

                <button
                    className="btn btn-outline"
                    onClick={() => setCameraOn((v) => !v)}
                    style={{ marginTop: '0.75rem' }}
                >
                    {cameraOn ? <><CameraOff size={16} /> Stop camera</> : <><Camera size={16} /> Use camera</>}
                </button>

                {cameraError && (
                    <div className="alert alert-error" style={{ marginTop: '0.75rem', fontSize: '0.85rem' }}>
                        {cameraError}
                    </div>
                )}

                <video
                    ref={videoRef}
                    style={{
                        display: cameraOn ? 'block' : 'none',
                        width: '100%',
                        maxWidth: '360px',
                        marginTop: '0.75rem',
                        borderRadius: '8px',
                        background: '#000',
                    }}
                    muted
                    playsInline
                />
            </div>

            {error && (
                <div className="alert alert-error" style={{ maxWidth: '560px' }}>
                    <ScanLine size={16} style={{ verticalAlign: 'text-bottom' }} /> {error}
                </div>
            )}

            {product && (
                <div className="card" style={{ padding: '1.5rem', maxWidth: '560px' }}>
                    <div style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.25rem' }}>
                        {product.item_name}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                        SKU {product.sku}
                        {product.barcode ? ` · EAN ${product.barcode}` : ''}
                        {product.category ? ` · ${product.category}` : ''}
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#5c3b8a', marginBottom: '1.25rem' }}>
                        {formatNaira(product.unit_price)}
                    </div>

                    {(product.unit_price === null || product.unit_price === undefined) && (
                        <div className="alert alert-error" style={{ fontSize: '0.85rem', marginBottom: '1rem' }}>
                            This product has no unit price set, so the label will print without one.
                        </div>
                    )}

                    <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <button className="btn" onClick={() => print('label')}>
                            <Printer size={18} /> Print Price Label
                        </button>
                        <button className="btn btn-outline" onClick={() => print('receipt')}>
                            <Receipt size={18} /> Print Receipt
                        </button>
                    </div>
                </div>
            )}

            {/* ── Print-only surfaces. Hidden on screen; @media print reveals one. ── */}
            {product && (
                <>
                    <div className="print-area print-label">
                        <div className="print-label-store">{product.store_name}</div>
                        <div className="print-label-name">{product.item_name}</div>
                        <div className="print-label-price">{formatNaira(product.unit_price)}</div>
                        <svg ref={barcodeSvgRef} className="print-label-barcode" />
                    </div>

                    <div className="print-area print-receipt">
                        <div className="print-receipt-store">{product.store_name}</div>
                        {product.store_address && (
                            <div className="print-receipt-address">{product.store_address}</div>
                        )}
                        <div className="print-receipt-rule" />
                        <div className="print-receipt-line">
                            <span>{product.item_name}</span>
                            <span>{formatReceiptAmount(product.unit_price)}</span>
                        </div>
                        <div className="print-receipt-sku">SKU {product.sku}</div>
                        <div className="print-receipt-rule" />
                        <div className="print-receipt-meta">
                            {(printedAt || new Date()).toLocaleString('en-GB')}
                        </div>
                        <svg ref={receiptBarcodeSvgRef} className="print-receipt-barcode" />
                        <div className="print-receipt-thanks">Thank you for shopping with us</div>
                    </div>
                </>
            )}
        </div>
    );
};

export default ScanToPrint;
