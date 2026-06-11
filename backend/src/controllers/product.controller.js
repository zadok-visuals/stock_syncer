const db = require('../db/pool');
const { parse } = require('csv-parse');

exports.getProducts = async (req, res) => {
    try {
        const { tenantId } = req.user;
        
        // Use the view to get products with stock status
        const query = `
            SELECT v.*, ven.company_name as vendor_name, p.category, p.sku, p.unit, p.active
            FROM v_stock_status v
            JOIN products p ON v.product_id = p.product_id
            JOIN vendors ven ON v.vendor_id = ven.vendor_id
            WHERE v.tenant_id = $1
            ORDER BY v.product_name ASC
        `;
        
        const result = await db.query(query, [tenantId]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch products' });
    }
};

exports.addProduct = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { vendor_id, name, sku, category, unit, threshold } = req.body;

        // Start transaction
        await db.query('BEGIN');

        const productResult = await db.query(
            'INSERT INTO products (tenant_id, vendor_id, name, sku, category, unit, threshold) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING product_id',
            [tenantId, vendor_id, name, sku, category, unit, threshold]
        );
        
        const productId = productResult.rows[0].product_id;

        // Create initial stock level of 0
        await db.query(
            'INSERT INTO stock_levels (product_id, tenant_id, quantity, updated_by) VALUES ($1, $2, 0, $3)',
            [productId, tenantId, req.user.id]
        );

        await db.query('COMMIT');
        res.status(201).json({ message: 'Product added successfully', productId });
    } catch (err) {
        await db.query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: 'Failed to add product' });
    }
};

const { queueAlertEmail } = require('../jobs/email.queue');

exports.updateStock = async (req, res) => {
    try {
        const { tenantId, id: userId } = req.user;
        const { productId } = req.params;
        const { quantity } = req.body;
        const qty = parseInt(quantity, 10);

        await db.query('BEGIN');

        // 1. Update stock level
        await db.query(
            'UPDATE stock_levels SET quantity = $1, updated_by = $2, updated_at = CURRENT_TIMESTAMP WHERE product_id = $3 AND tenant_id = $4',
            [qty, userId, productId, tenantId]
        );

        // 2. Fetch product and vendor info to check threshold
        const prodRes = await db.query(`
            SELECT p.threshold, p.name as product_name, p.vendor_id, v.email as vendor_email, t.name as supermarket_name
            FROM products p
            JOIN vendors v ON p.vendor_id = v.vendor_id
            JOIN tenants t ON p.tenant_id = t.tenant_id
            WHERE p.product_id = $1 AND p.tenant_id = $2
        `, [productId, tenantId]);

        if (prodRes.rows.length > 0) {
            const prod = prodRes.rows[0];
            
            // Check if alert condition met
            if (qty <= prod.threshold) {
                // 3. Duplicate Suppression Check (last 24 hours unless it dropped to 0)
                const dupCheck = await db.query(`
                    SELECT alert_id
                    FROM alerts 
                    WHERE product_id = $1 AND triggered_at > NOW() - INTERVAL '24 hours'
                    ORDER BY triggered_at DESC LIMIT 1
                `, [productId]);

                let shouldAlert = true;
                if (dupCheck.rows.length > 0) {
                    // Only re-alert if stock worsened to 0
                    if (qty > 0) {
                        shouldAlert = false;
                    }
                }

                if (shouldAlert) {
                    await db.query(
                        'INSERT INTO alerts (product_id, tenant_id, vendor_id, status) VALUES ($1, $2, $3, $4)',
                        [productId, tenantId, prod.vendor_id, 'pending']
                    );
                    
                    // Queue Email Job
                    await queueAlertEmail(prod.vendor_email, {
                        product_name: prod.product_name,
                        supermarket_name: prod.supermarket_name,
                        quantity: qty,
                        threshold: prod.threshold
                    });
                }
            }
        }

        await db.query('COMMIT');
        res.json({ message: 'Stock updated successfully' });
    } catch (err) {
        await db.query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: 'Failed to update stock' });
    }
};

exports.bulkUpload = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No CSV file uploaded' });
    }

    try {
        const { tenantId } = req.user;
        const csvData = req.file.buffer.toString('utf8');
        
        parse(csvData, { columns: true, skip_empty_lines: true }, async (err, records) => {
            if (err) return res.status(400).json({ error: 'Failed to parse CSV' });

            try {
                await db.query('BEGIN');
                for (const row of records) {
                    // row expects: vendor_id, name, sku, category, unit, threshold
                    // Basic validation
                    if (!row.vendor_id || !row.name) continue; 
                    
                    const pRes = await db.query(
                        'INSERT INTO products (tenant_id, vendor_id, name, sku, category, unit, threshold) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING product_id',
                        [tenantId, row.vendor_id, row.name, row.sku, row.category, row.unit, row.threshold || 10]
                    );

                    await db.query(
                        'INSERT INTO stock_levels (product_id, tenant_id, quantity, updated_by) VALUES ($1, $2, 0, $3)',
                        [pRes.rows[0].product_id, tenantId, req.user.id]
                    );
                }
                await db.query('COMMIT');
                res.json({ message: `Successfully uploaded ${records.length} products` });
            } catch (innerErr) {
                await db.query('ROLLBACK');
                console.error(innerErr);
                res.status(500).json({ error: 'Database error during bulk upload' });
            }
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
};
