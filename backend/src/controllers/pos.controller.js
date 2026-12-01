const db = require('../db/pool');

/**
 * Point of sale: till checkout, sale history, receipt reprint.
 *
 * Two things about this schema matter throughout:
 *
 *   - Stock is NOT a column on products. It lives in stock_levels.quantity,
 *     one row per (product_id, tenant_id), which is what the rest of the app
 *     (product.controller updateStock, the v_stock_status view) reads and
 *     writes. Checkout decrements that row.
 *   - The low-stock trigger is products.threshold; there is no
 *     low_stock_threshold column.
 *
 * Prices are never taken from the request. The client sends product ids and
 * quantities only, and unit_price is read from the database inside the same
 * transaction that writes the sale, so a tampered cart cannot change what the
 * customer is charged.
 *
 * No VAT is charged at the till. sales.vat is kept so that historical sales
 * which did carry VAT still read back correctly, but every new sale writes 0
 * and the total is the subtotal less the discount.
 */

/** Round to kobo. Money is handled in Numbers here and stored as NUMERIC(12,2). */
const money = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/**
 * Validate and normalise the posted cart.
 *
 * Returns { items } on success or { error } with a message fit to show the
 * cashier.
 */
const normaliseItems = (raw) => {
    if (!Array.isArray(raw) || raw.length === 0) {
        return { error: 'The cart is empty.' };
    }

    // A till can legitimately scan the same item twice; merge rather than
    // writing two lines and two separate stock decrements for one product.
    const merged = new Map();

    for (const entry of raw) {
        const productId = entry && entry.product_id;
        if (!productId || typeof productId !== 'string') {
            return { error: 'Every cart line needs a product_id.' };
        }

        const qty = Number.parseInt(entry.quantity, 10);
        if (!Number.isFinite(qty) || qty <= 0) {
            return { error: 'Quantities must be whole numbers greater than zero.' };
        }

        merged.set(productId, (merged.get(productId) || 0) + qty);
    }

    return { items: [...merged.entries()].map(([product_id, quantity]) => ({ product_id, quantity })) };
};

exports.checkout = async (req, res) => {
    const { tenantId, id: staffId } = req.user;
    const { payment_method, amount_tendered, discount } = req.body;

    const VALID_METHODS = ['cash', 'transfer', 'pos_terminal'];
    if (!VALID_METHODS.includes(payment_method)) {
        return res.status(400).json({ error: 'Choose a payment method: cash, transfer or pos_terminal.' });
    }

    const { items, error: itemsError } = normaliseItems(req.body.items);
    if (itemsError) {
        return res.status(400).json({ error: itemsError });
    }

    const discountAmount = discount === undefined || discount === null || discount === ''
        ? 0
        : Number(discount);
    if (!Number.isFinite(discountAmount) || discountAmount < 0) {
        return res.status(400).json({ error: 'The discount must be a positive amount.' });
    }

    let client;
    try {
        client = await db.getClient();
        await client.query('BEGIN');

        const ids = items.map((i) => i.product_id);

        // Lock the stock rows for this sale up front, in a stable order, so two
        // tills ringing up the same product cannot both read the old quantity
        // and oversell it. Ordering by product_id keeps concurrent checkouts
        // from deadlocking against each other.
        //
        // This is a statement of its own because Postgres refuses FOR UPDATE on
        // the nullable side of an outer join, and the pricing query below needs
        // that LEFT JOIN to tell "no stock row" apart from "no such product".
        // A product with no stock row is simply not locked — it also cannot be
        // sold, since the quantity check treats a missing row as zero.
        await client.query(
            `SELECT stock_id
             FROM stock_levels
             WHERE product_id = ANY($1::uuid[])
               AND tenant_id = $2
             ORDER BY product_id
             FOR UPDATE`,
            [ids, tenantId]
        );

        const priced = await client.query(
            `SELECT p.product_id,
                    p.name AS item_name,
                    p.sku,
                    p.barcode,
                    p.unit_price,
                    p.threshold,
                    p.active,
                    s.quantity AS in_stock
             FROM products p
             LEFT JOIN stock_levels s
                    ON s.product_id = p.product_id AND s.tenant_id = p.tenant_id
             WHERE p.product_id = ANY($1::uuid[])
               AND p.tenant_id = $2
             ORDER BY p.product_id`,
            [ids, tenantId]
        );

        // Any id the tenant does not own simply does not come back. Naming the
        // ids would confirm the existence of another store's products, so the
        // message stays generic.
        if (priced.rows.length !== items.length) {
            await client.query('ROLLBACK');
            return res.status(400).json({
                error: 'One or more items are no longer available in this store. Clear the cart and re-scan.',
            });
        }

        const byId = new Map(priced.rows.map((r) => [r.product_id, r]));

        const lines = [];
        let subtotal = 0;

        for (const { product_id, quantity } of items) {
            const product = byId.get(product_id);

            if (!product.active) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: `${product.item_name} is no longer on sale.` });
            }

            if (product.unit_price === null) {
                await client.query('ROLLBACK');
                return res.status(400).json({
                    error: `${product.item_name} has no unit price set. An admin must price it before it can be sold.`,
                });
            }

            const inStock = product.in_stock === null ? 0 : Number(product.in_stock);
            if (inStock < quantity) {
                await client.query('ROLLBACK');
                return res.status(400).json({
                    error: `Only ${inStock} of ${product.item_name} left in stock.`,
                });
            }

            const unitPrice = money(product.unit_price);
            const lineTotal = money(unitPrice * quantity);
            subtotal = money(subtotal + lineTotal);

            lines.push({
                product_id,
                sku: product.sku,
                barcode: product.barcode,
                item_name: product.item_name,
                unit_price: unitPrice,
                quantity,
                line_total: lineTotal,
                threshold: product.threshold,
                stock_after: inStock - quantity,
            });
        }

        if (discountAmount > subtotal) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'The discount cannot be more than the subtotal.' });
        }

        // No VAT: the customer pays the subtotal less the discount. The
        // column is still written, always as zero.
        const vat = 0;
        const total = money(subtotal - discountAmount);

        let tendered = null;
        let change = null;

        if (payment_method === 'cash') {
            tendered = Number(amount_tendered);
            if (!Number.isFinite(tendered) || tendered < total) {
                await client.query('ROLLBACK');
                return res.status(400).json({
                    error: `Amount tendered must cover the total of ${total.toFixed(2)}.`,
                });
            }
            tendered = money(tendered);
            change = money(tendered - total);
        }

        const saleResult = await client.query(
            `INSERT INTO sales
                (tenant_id, staff_id, subtotal, discount, vat, total,
                 payment_method, amount_tendered, change_given)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING id, created_at`,
            [tenantId, staffId, subtotal, discountAmount, vat, total, payment_method, tendered, change]
        );

        const saleId = saleResult.rows[0].id;

        const lowStock = [];

        for (const line of lines) {
            await client.query(
                `INSERT INTO sale_items
                    (sale_id, product_id, sku, barcode, item_name, unit_price, quantity, line_total)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                [saleId, line.product_id, line.sku, line.barcode, line.item_name,
                 line.unit_price, line.quantity, line.line_total]
            );

            // Stock lives in stock_levels, not on products. The guard in the
            // WHERE clause is belt and braces: the row is already locked and
            // the quantity checked above, so a zero rowCount here means
            // something changed underneath us and the sale must not stand.
            const deducted = await client.query(
                `UPDATE stock_levels
                    SET quantity = quantity - $1,
                        updated_by = $2,
                        updated_at = CURRENT_TIMESTAMP
                  WHERE product_id = $3
                    AND tenant_id = $4
                    AND quantity >= $1
                  RETURNING quantity`,
                [line.quantity, staffId, line.product_id, tenantId]
            );

            if (deducted.rowCount === 0) {
                await client.query('ROLLBACK');
                return res.status(409).json({
                    error: `Stock for ${line.item_name} changed while the sale was being recorded. Re-scan the cart.`,
                });
            }

            // Noted for a future low-stock alert hook. The alert itself is
            // raised by product.controller.updateStock today, which this path
            // deliberately does not call — firing vendor emails from inside the
            // till transaction would make every scan wait on SMTP.
            const remaining = Number(deducted.rows[0].quantity);
            if (line.threshold !== null && remaining <= Number(line.threshold)) {
                lowStock.push({
                    product_id: line.product_id,
                    item_name: line.item_name,
                    quantity: remaining,
                    threshold: Number(line.threshold),
                });
            }
        }

        await client.query('COMMIT');

        const staff = await db.query(
            `SELECT u.name AS cashier_name, t.name AS store_name, t.address AS store_address
             FROM users u
             JOIN tenants t ON t.tenant_id = $1
             WHERE u.id = $2`,
            [tenantId, staffId]
        );

        res.status(201).json({
            sale_id: saleId,
            created_at: saleResult.rows[0].created_at,
            cashier_name: staff.rows[0]?.cashier_name || null,
            store_name: staff.rows[0]?.store_name || null,
            store_address: staff.rows[0]?.store_address || null,
            subtotal,
            discount: discountAmount,
            vat,
            total,
            payment_method,
            amount_tendered: tendered,
            change_given: change,
            items: lines.map(({ threshold, stock_after, ...line }) => line),
            low_stock: lowStock,
        });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error('POS checkout failed:', err);
        res.status(500).json({ error: 'The sale could not be completed. Nothing was charged or deducted.' });
    } finally {
        if (client) client.release();
    }
};

exports.getSales = async (req, res) => {
    try {
        const { tenantId } = req.user;

        const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 100);
        const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
        const offset = (page - 1) * limit;

        const countResult = await db.query(
            'SELECT COUNT(*)::int AS total FROM sales WHERE tenant_id = $1',
            [tenantId]
        );

        const result = await db.query(
            `SELECT s.id,
                    s.subtotal,
                    s.discount,
                    s.vat,
                    s.total,
                    s.payment_method,
                    s.amount_tendered,
                    s.change_given,
                    s.created_at,
                    u.name AS cashier_name,
                    COALESCE(SUM(si.quantity), 0)::int AS item_count,
                    COALESCE(
                        json_agg(
                            json_build_object(
                                'product_id', si.product_id,
                                'sku', si.sku,
                                'barcode', si.barcode,
                                'item_name', si.item_name,
                                'unit_price', si.unit_price,
                                'quantity', si.quantity,
                                'line_total', si.line_total
                            ) ORDER BY si.item_name
                        ) FILTER (WHERE si.id IS NOT NULL),
                        '[]'
                    ) AS items
             FROM sales s
             LEFT JOIN users u ON u.id = s.staff_id
             LEFT JOIN sale_items si ON si.sale_id = s.id
             WHERE s.tenant_id = $1
             GROUP BY s.id, u.name
             ORDER BY s.created_at DESC
             LIMIT $2 OFFSET $3`,
            [tenantId, limit, offset]
        );

        const total = countResult.rows[0].total;

        res.json({
            sales: result.rows,
            page,
            limit,
            total,
            totalPages: Math.max(Math.ceil(total / limit), 1),
        });
    } catch (err) {
        console.error('Failed to fetch sales:', err);
        res.status(500).json({ error: 'Failed to fetch sale history' });
    }
};

exports.getSale = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { id } = req.params;

        // An id from the URL that is not a UUID would make Postgres raise
        // 22P02 and surface as a 500; it is simply not found.
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
            return res.status(404).json({ error: 'Sale not found' });
        }

        const result = await db.query(
            `SELECT s.id AS sale_id,
                    s.subtotal,
                    s.discount,
                    s.vat,
                    s.total,
                    s.payment_method,
                    s.amount_tendered,
                    s.change_given,
                    s.created_at,
                    u.name AS cashier_name,
                    t.name AS store_name,
                    t.address AS store_address,
                    COALESCE(
                        json_agg(
                            json_build_object(
                                'product_id', si.product_id,
                                'sku', si.sku,
                                'barcode', si.barcode,
                                'item_name', si.item_name,
                                'unit_price', si.unit_price,
                                'quantity', si.quantity,
                                'line_total', si.line_total
                            ) ORDER BY si.item_name
                        ) FILTER (WHERE si.id IS NOT NULL),
                        '[]'
                    ) AS items
             FROM sales s
             LEFT JOIN users u ON u.id = s.staff_id
             JOIN tenants t ON t.tenant_id = s.tenant_id
             LEFT JOIN sale_items si ON si.sale_id = s.id
             WHERE s.id = $1 AND s.tenant_id = $2
             GROUP BY s.id, u.name, t.name, t.address`,
            [id, tenantId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Sale not found' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        console.error('Failed to fetch sale:', err);
        res.status(500).json({ error: 'Failed to fetch sale' });
    }
};
