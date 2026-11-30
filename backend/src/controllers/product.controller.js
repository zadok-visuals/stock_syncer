const db = require('../db/pool');
const { parse } = require('csv-parse');
const billingController = require('./billing.controller');

exports.getProducts = async (req, res) => {
    try {
        const { tenantId } = req.user;
        
        // Use the view to get products with stock status
        const query = `
            SELECT v.*, p.category, p.sku, p.barcode, p.unit, p.active,
                   (
                       SELECT json_agg(json_build_object('vendor_id', ven.vendor_id, 'company_name', ven.company_name))
                       FROM product_vendors pv
                       JOIN vendors ven ON pv.vendor_id = ven.vendor_id
                       WHERE pv.product_id = v.product_id
                   ) as vendors
            FROM v_stock_status v
            JOIN products p ON v.product_id = p.product_id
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
    let client;
    try {
        client = await db.getClient();
        const { tenantId } = req.user;
        const { vendor_id, name, sku, barcode, category, unit, threshold } = req.body;

        // Start transaction
        await client.query('BEGIN');

        const productResult = await client.query(
            'INSERT INTO products (tenant_id, vendor_id, name, sku, barcode, category, unit, threshold) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING product_id',
            // An empty barcode is stored as NULL: '' would otherwise match every
            // other blank barcode on a scan lookup.
            [tenantId, vendor_id, name, sku, barcode?.trim() || null, category, unit, threshold]
        );
        
        const productId = productResult.rows[0].product_id;

        if (vendor_id) {
            await client.query(
                'INSERT INTO product_vendors (product_id, vendor_id, tenant_id) VALUES ($1, $2, $3)',
                [productId, vendor_id, tenantId]
            );
        }

        // Create initial stock level of 0
        await client.query(
            'INSERT INTO stock_levels (product_id, tenant_id, quantity, updated_by) VALUES ($1, $2, 0, $3)',
            [productId, tenantId, req.user.id]
        );

        await client.query('COMMIT');
        
        billingController.recalculateVendorTiers(vendor_id).catch(console.error);

        res.status(201).json({ message: 'Product added successfully', productId });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error(err);
        res.status(500).json({ error: 'Failed to add product' });
    } finally {
        if (client) client.release();
    }
};

exports.editProduct = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { productId } = req.params;
        const { name, sku, barcode, category, unit, threshold, active } = req.body;

        // Built positionally rather than with hardcoded placeholders: the
        // previous form pinned the id and tenant to $6/$7 while appending
        // `active` at $8, which only worked by coincidence and broke as soon
        // as another column was added.
        const sets = ['name = $1', 'sku = $2', 'barcode = $3', 'category = $4', 'unit = $5', 'threshold = $6'];
        const params = [name, sku, barcode?.trim() || null, category, unit, threshold];

        if (active !== undefined) {
            params.push(active);
            sets.push(`active = $${params.length}`);
        }

        params.push(productId, tenantId);
        const query =
            `UPDATE products SET ${sets.join(', ')} ` +
            `WHERE product_id = $${params.length - 1} AND tenant_id = $${params.length} RETURNING *`;

        const result = await db.query(query, params);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Product not found or access denied' });
        }

        const updatedProduct = result.rows[0];
        
        if (active !== undefined) {
            billingController.recalculateVendorTiers(updatedProduct.vendor_id).catch(console.error);
        }

        res.json({ message: 'Product updated successfully', product: updatedProduct });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to update product' });
    }
};

exports.updateVendors = async (req, res) => {
    let client;
    try {
        client = await db.getClient();
        const { tenantId } = req.user;
        const { productId } = req.params;
        const { vendorIds } = req.body;

        if (!Array.isArray(vendorIds)) {
            return res.status(400).json({ error: 'vendorIds must be an array' });
        }

        await client.query('BEGIN');
        
        await client.query('DELETE FROM product_vendors WHERE product_id = $1 AND tenant_id = $2', [productId, tenantId]);
        
        for (const vId of vendorIds) {
            await client.query('INSERT INTO product_vendors (product_id, vendor_id, tenant_id) VALUES ($1, $2, $3)', [productId, vId, tenantId]);
            billingController.recalculateVendorTiers(vId).catch(console.error);
        }

        await client.query('COMMIT');
        res.json({ message: 'Vendors updated successfully' });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error(err);
        res.status(500).json({ error: 'Failed to update vendors' });
    } finally {
        if (client) client.release();
    }
};

const { queueAlertEmail } = require('../jobs/email.queue');

exports.updateStock = async (req, res) => {
    let client;
    try {
        client = await db.getClient();
        const { tenantId, id: userId } = req.user;
        const { productId } = req.params;
        const { quantity } = req.body;
        const qty = parseInt(quantity, 10);

        await client.query('BEGIN');

        // 1. Update stock level
        await client.query(
            'UPDATE stock_levels SET quantity = $1, updated_by = $2, updated_at = CURRENT_TIMESTAMP WHERE product_id = $3 AND tenant_id = $4',
            [qty, userId, productId, tenantId]
        );

        // 2. Fetch product and vendor info to check threshold
        const prodRes = await client.query(`
            SELECT p.threshold, p.name as product_name, t.name as supermarket_name
            FROM products p
            JOIN tenants t ON p.tenant_id = t.tenant_id
            WHERE p.product_id = $1 AND p.tenant_id = $2
        `, [productId, tenantId]);

        if (prodRes.rows.length > 0) {
            const prod = prodRes.rows[0];
            
            // Check if alert condition met
            if (qty <= prod.threshold) {
                // 3. Duplicate Suppression Check (last 24 hours unless it dropped to 0)
                const dupCheck = await client.query(`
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
                    const vendorsRes = await client.query(`
                        SELECT v.vendor_id, v.email as vendor_email
                        FROM product_vendors pv
                        JOIN vendors v ON pv.vendor_id = v.vendor_id
                        WHERE pv.product_id = $1
                    `, [productId]);

                    for (const vendor of vendorsRes.rows) {
                        await client.query(
                            'INSERT INTO alerts (product_id, tenant_id, vendor_id, status) VALUES ($1, $2, $3, $4)',
                            [productId, tenantId, vendor.vendor_id, 'pending']
                        );
                        
                        // Queue Email Job
                        await queueAlertEmail(vendor.vendor_email, {
                            product_name: prod.product_name,
                            supermarket_name: prod.supermarket_name,
                            quantity: qty,
                            threshold: prod.threshold
                        });
                    }
                }
            }
        }

        await client.query('COMMIT');
        res.json({ message: 'Stock updated successfully' });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error(err);
        res.status(500).json({ error: 'Failed to update stock' });
    } finally {
        if (client) client.release();
    }
};

exports.bulkUpload = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No CSV file uploaded' });
    }

    try {
        const { tenantId } = req.user;
        const csvData = req.file.buffer.toString('utf8');
        
        // comment: '#' skips the guidance lines the downloadable template puts
        // above the header row; without it csv-parse read the first comment as
        // the header and threw "Invalid Record Length".
        parse(csvData, { columns: (headers) => headers.map(h => h.trim()), skip_empty_lines: true, comment: '#' }, async (err, records) => {
            if (err) return res.status(400).json({ error: 'Failed to parse CSV' });

            if (records.length === 0) {
                return res.status(400).json({ error: 'No valid products found in this file. Please check the format and try again.' });
            }

            let client;
            try {
                client = await db.getClient();
                await client.query('BEGIN');

                let processedRows = 0;
                let newCount = 0;
                let updatedCount = 0;
                let unchangedCount = 0;
                let skippedRows = [];
                let discrepancies = [];
                let newVendors = [];
                let existingVendors = [];
                let affectedVendorIds = new Set();
                
                let seenSkus = new Map();
                
                for (let i = 0; i < records.length; i++) {
                    try {
                        const row = records[i];
                        processedRows++;
                        
                        const productName = row.name ? row.name.trim() : null;
                        const vendorName = row.vendor_name ? row.vendor_name.trim() : null;
                        const rowSku = row.sku ? row.sku.trim() : null;
                        
                        if (!productName) {
                            skippedRows.push(`Row ${i+1}: Missing product name — skipped`);
                            continue;
                        }
                        
                        if (rowSku) {
                            if (seenSkus.has(rowSku)) {
                                skippedRows.push(`Row ${i+1}: Duplicate SKU '${rowSku}' already used by row ${seenSkus.get(rowSku)} in this file — skipped`);
                                continue;
                            }
                            seenSkus.set(rowSku, i+1);
                        }
                        
                        let threshold = undefined;
                        if (row.threshold !== undefined && row.threshold !== null && String(row.threshold).trim() !== '') {
                            const cleanedThreshold = String(row.threshold).replace(/,/g, '').trim();
                            threshold = parseInt(cleanedThreshold, 10);
                            if (isNaN(threshold)) {
                                skippedRows.push(`Row ${i+1}: Threshold value '${row.threshold}' could not be read as a number — defaulted to 10`);
                                threshold = undefined;
                            }
                        }

                    // Duplicate check (1. by SKU, 2. by Name)
                    let existingProduct = null;
                    if (rowSku) {
                        const skuCheck = await client.query(
                            'SELECT product_id, name, sku, category, unit, threshold FROM products WHERE tenant_id = $1 AND LOWER(sku) = LOWER($2) AND active = TRUE',
                            [tenantId, rowSku]
                        );
                        if (skuCheck.rows.length > 0) {
                            existingProduct = skuCheck.rows[0];
                        }
                    }
                    
                    if (!existingProduct) {
                        const nameCheck = await client.query(
                            'SELECT product_id, name, sku, category, unit, threshold FROM products WHERE tenant_id = $1 AND LOWER(name) = LOWER($2) AND active = TRUE',
                            [tenantId, productName]
                        );
                        if (nameCheck.rows.length > 0) {
                            existingProduct = nameCheck.rows[0];
                        }
                    }

                    if (existingProduct) {
                        const existingProdId = existingProduct.product_id;
                        
                        // Check if any product fields differ; only overwrite with non-empty CSV values
                        const newSku = rowSku || existingProduct.sku || null;
                        const newCategory = row.category?.trim() || existingProduct.category || null;
                        const newUnit = row.unit?.trim() || existingProduct.unit || null;
                        const newThreshold = threshold !== undefined ? threshold : (existingProduct.threshold || 10);
                        const newName = productName;
                        
                        let isUpdated = false;
                        if (newName !== existingProduct.name ||
                            newSku !== existingProduct.sku ||
                            newCategory !== existingProduct.category ||
                            newUnit !== existingProduct.unit ||
                            newThreshold !== existingProduct.threshold) {
                            
                            await client.query(
                                `UPDATE products SET 
                                    name = $1, sku = $2, category = $3, unit = $4, threshold = $5
                                 WHERE product_id = $6 AND tenant_id = $7`,
                                [newName, newSku, newCategory, newUnit, newThreshold, existingProdId, tenantId]
                            );
                            isUpdated = true;
                        }

                        // Resolve vendor for re-upload and upsert product_vendors if vendor_name present
                        if (vendorName) {
                            let resolvedVendorId = null;
                            const vendorCheck = await client.query(
                                `SELECT v.vendor_id, v.company_name 
                                 FROM vendors v 
                                 JOIN vendor_tenants vt ON v.vendor_id = vt.vendor_id 
                                 WHERE LOWER(v.company_name) = LOWER($1) AND vt.tenant_id = $2`,
                                [vendorName, tenantId]
                            );
                            if (vendorCheck.rows.length > 0) {
                                resolvedVendorId = vendorCheck.rows[0].vendor_id;
                                if (!existingVendors.includes(vendorCheck.rows[0].company_name)) {
                                    existingVendors.push(vendorCheck.rows[0].company_name);
                                }
                            } else {
                                // Reuse vendor already created earlier in this loop, or create anew
                                const newVendorMatch = newVendors.find(v => v.company_name.toLowerCase() === vendorName.toLowerCase());
                                if (newVendorMatch) {
                                    resolvedVendorId = newVendorMatch.vendor_id;
                                } else {
                                    const vendorRes = await client.query(
                                        "INSERT INTO vendors (company_name, email, status, subscription_tier, trial_ends_at, license_expires_at) VALUES ($1, '', 'trial', 'starter', NOW() + INTERVAL '14 days', NOW() + INTERVAL '14 days') RETURNING vendor_id",
                                        [vendorName]
                                    );
                                    resolvedVendorId = vendorRes.rows[0].vendor_id;
                                    await client.query(
                                        "INSERT INTO vendor_tenants (vendor_id, tenant_id, status) VALUES ($1, $2, 'pending_invite')",
                                        [resolvedVendorId, tenantId]
                                    );
                                    newVendors.push({ vendor_id: resolvedVendorId, company_name: vendorName });
                                }
                            }

                            // Check if this product already has this vendor linked
                            const pvCheck = await client.query(
                                'SELECT 1 FROM product_vendors WHERE product_id = $1 AND vendor_id = $2 AND tenant_id = $3',
                                [existingProdId, resolvedVendorId, tenantId]
                            );
                            if (pvCheck.rows.length === 0) {
                                // Remove old vendor links for this product/tenant and insert the new one
                                await client.query(
                                    'DELETE FROM product_vendors WHERE product_id = $1 AND tenant_id = $2',
                                    [existingProdId, tenantId]
                                );
                                await client.query(
                                    'INSERT INTO product_vendors (product_id, vendor_id, tenant_id) VALUES ($1, $2, $3)',
                                    [existingProdId, resolvedVendorId, tenantId]
                                );
                                // Also update the legacy vendor_id column on the product itself
                                await client.query(
                                    'UPDATE products SET vendor_id = $1 WHERE product_id = $2 AND tenant_id = $3',
                                    [resolvedVendorId, existingProdId, tenantId]
                                );
                                isUpdated = true;
                            }
                            affectedVendorIds.add(resolvedVendorId);
                        }

                        // Check stock discrepancy (do not auto-apply; surface for admin review)
                        if (row.quantity !== undefined && row.quantity !== null && String(row.quantity).trim() !== '') {
                            const cleanedQty = String(row.quantity).replace(/,/g, '').trim();
                            const uploadedQty = parseInt(cleanedQty, 10);
                            if (isNaN(uploadedQty)) {
                                skippedRows.push(`Row ${i+1}: Stock value '${row.quantity}' could not be read as a number — ignored for stock check`);
                            } else if (uploadedQty >= 0) {
                                const stockCheck = await client.query(
                                    'SELECT quantity FROM stock_levels WHERE product_id = $1 AND tenant_id = $2',
                                    [existingProdId, tenantId]
                                );
                                const dbQty = stockCheck.rows.length > 0 ? parseInt(stockCheck.rows[0].quantity, 10) : 0;
                                
                                if (dbQty !== uploadedQty) {
                                    discrepancies.push({
                                        product_id: existingProdId,
                                        product_name: newName,
                                        db_stock: dbQty,
                                        uploaded_stock: uploadedQty
                                    });
                                }
                            }
                        }
                        
                        if (isUpdated) {
                            updatedCount++;
                        } else {
                            unchangedCount++;
                        }
                        continue;
                    }

                    
                    // Vendor check (Only for new products)
                    let vendorId = null;
                    if (vendorName) {
                        const vendorCheck = await client.query(
                            `SELECT v.vendor_id, v.company_name 
                             FROM vendors v 
                             JOIN vendor_tenants vt ON v.vendor_id = vt.vendor_id 
                             WHERE LOWER(v.company_name) = LOWER($1) AND vt.tenant_id = $2`,
                            [vendorName, tenantId]
                        );
                        
                        if (vendorCheck.rows.length > 0) {
                            vendorId = vendorCheck.rows[0].vendor_id;
                            if (!existingVendors.includes(vendorCheck.rows[0].company_name)) {
                                existingVendors.push(vendorCheck.rows[0].company_name);
                            }
                        } else {
                            // Check if we already auto-created this vendor in THIS loop
                            const newVendorMatch = newVendors.find(v => v.company_name.toLowerCase() === vendorName.toLowerCase());
                            if (newVendorMatch) {
                                vendorId = newVendorMatch.vendor_id;
                            } else {
                                // Create new vendor
                                const vendorRes = await client.query(
                                    "INSERT INTO vendors (company_name, email, status, subscription_tier, trial_ends_at, license_expires_at) VALUES ($1, '', 'trial', 'starter', NOW() + INTERVAL '14 days', NOW() + INTERVAL '14 days') RETURNING vendor_id",
                                    [vendorName]
                                );
                                vendorId = vendorRes.rows[0].vendor_id;
                                
                                await client.query(
                                    "INSERT INTO vendor_tenants (vendor_id, tenant_id, status) VALUES ($1, $2, 'pending_invite')",
                                    [vendorId, tenantId]
                                );
                                
                                newVendors.push({ vendor_id: vendorId, company_name: vendorName });
                            }
                        }
                    }
                    
                    // Add product
                    const defaultThreshold = threshold !== undefined ? threshold : 10;
                    const cat = row.category?.trim() || null;
                    const unit = row.unit?.trim() || null;
                    
                    const pRes = await client.query(
                        'INSERT INTO products (tenant_id, vendor_id, name, sku, category, unit, threshold) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING product_id',
                        [tenantId, vendorId, productName, rowSku, cat, unit, defaultThreshold]
                    );

                    if (vendorId) {
                        await client.query(
                            'INSERT INTO product_vendors (product_id, vendor_id, tenant_id) VALUES ($1, $2, $3)',
                            [pRes.rows[0].product_id, vendorId, tenantId]
                        );
                        affectedVendorIds.add(vendorId);
                    }

                    let initialQty = 0;
                    if (row.quantity !== undefined && row.quantity !== null && String(row.quantity).trim() !== '') {
                        const cleanedQty = String(row.quantity).replace(/,/g, '').trim();
                        const qtyParsed = parseInt(cleanedQty, 10);
                        if (isNaN(qtyParsed)) {
                            skippedRows.push(`Row ${i+1}: Stock value '${row.quantity}' could not be read as a number — defaulted to 0`);
                            initialQty = 0;
                        } else if (qtyParsed >= 0) {
                            initialQty = qtyParsed;
                        }
                    }

                    await client.query(
                        'INSERT INTO stock_levels (product_id, tenant_id, quantity, updated_by) VALUES ($1, $2, $3, $4)',
                        [pRes.rows[0].product_id, tenantId, initialQty, req.user.id]
                    );
                    
                    if (vendorId) affectedVendorIds.add(vendorId);
                    newCount++;
                    } catch (rowError) {
                        skippedRows.push(`Row ${i+1}: Unexpected error — ${rowError.message}`);
                        console.error(`Row ${i+1} processing error:`, rowError);
                        continue;
                    }
                }
                
                await client.query('COMMIT');
                
                for (const vId of affectedVendorIds) {
                    billingController.recalculateVendorTiers(vId).catch(console.error);
                }
                
                res.json({ 
                    message: `Successfully processed ${processedRows} rows`,
                    summary: {
                        processedRows,
                        newCount,
                        updatedCount,
                        unchangedCount,
                        skippedRows,
                        discrepancies,
                        newVendors,
                        existingVendors
                    }
                });
            } catch (innerErr) {
                if (client) await client.query('ROLLBACK').catch(() => {});
                console.error(innerErr);
                res.status(500).json({ error: 'Database error during bulk upload' });
            } finally {
                if (client) client.release();
            }
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
};

exports.bulkResolveStock = async (req, res) => {
    let client;
    try {
        client = await db.getClient();
        const { tenantId, id: userId } = req.user;
        const { updates } = req.body; // Array of { product_id, quantity }

        if (!Array.isArray(updates)) {
            return res.status(400).json({ error: 'updates must be an array' });
        }

        await client.query('BEGIN');

        for (const update of updates) {
            const qty = parseInt(update.quantity, 10);
            const productId = update.product_id;

            if (isNaN(qty) || qty < 0) continue;

            // 1. Update stock level
            await client.query(
                'UPDATE stock_levels SET quantity = $1, updated_by = $2, updated_at = CURRENT_TIMESTAMP WHERE product_id = $3 AND tenant_id = $4',
                [qty, userId, productId, tenantId]
            );

            // 2. Fetch product and vendor info to check threshold
            const prodRes = await client.query(`
                SELECT p.threshold, p.name as product_name, t.name as supermarket_name
                FROM products p
                JOIN tenants t ON p.tenant_id = t.tenant_id
                WHERE p.product_id = $1 AND p.tenant_id = $2
            `, [productId, tenantId]);

            if (prodRes.rows.length > 0) {
                const prod = prodRes.rows[0];
                
                // Check if alert condition met
                if (qty <= prod.threshold) {
                    // 3. Duplicate Suppression Check (last 24 hours unless it dropped to 0)
                    const dupCheck = await client.query(`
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
                        const vendorsRes = await client.query(`
                            SELECT v.vendor_id, v.email as vendor_email
                            FROM product_vendors pv
                            JOIN vendors v ON pv.vendor_id = v.vendor_id
                            WHERE pv.product_id = $1
                        `, [productId]);

                        for (const vendor of vendorsRes.rows) {
                            await client.query(
                                'INSERT INTO alerts (product_id, tenant_id, vendor_id, status) VALUES ($1, $2, $3, $4)',
                                [productId, tenantId, vendor.vendor_id, 'pending']
                            );
                            
                            // Queue Email Job
                            await queueAlertEmail(vendor.vendor_email, {
                                product_name: prod.product_name,
                                supermarket_name: prod.supermarket_name,
                                quantity: qty,
                                threshold: prod.threshold
                            });
                        }
                    }
                }
            }
        }

        await client.query('COMMIT');
        res.json({ message: 'Stock updated successfully' });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error(err);
        res.status(500).json({ error: 'Failed to update stock' });
    } finally {
        if (client) client.release();
    }
};

/**
 * GET /api/products/lookup?barcode=<sku>
 *
 * Backs the scan-to-print screen: a USB barcode scanner types the code and
 * presses Enter, or the camera decodes one. Scoped to the caller's tenant.
 *
 * Matches the supermarket's own `sku` (case-insensitively, since staff may
 * type it) OR the manufacturer `barcode` from the packaging (exactly — EAN,
 * UPC and GTIN codes are numeric, and an index covers (barcode, tenant_id)).
 *
 * The store name and address travel with the response so the label and
 * receipt can be rendered from a single round trip.
 */
exports.lookupByBarcode = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const barcode = String(req.query.barcode || '').trim();

        if (!barcode) {
            return res.status(400).json({ error: 'A barcode or SKU is required' });
        }

        // product_id and the live stock count are here for the POS till, which
        // scans into a cart and needs the id to post a checkout line. The
        // scan-to-print label ignores both.
        const result = await db.query(
            `SELECT p.product_id,
                    p.name          AS item_name,
                    p.sku,
                    p.barcode,
                    p.unit_price,
                    p.category,
                    p.unit,
                    COALESCE(s.quantity, 0) AS quantity,
                    t.name          AS store_name,
                    t.address       AS store_address
             FROM products p
             JOIN tenants t ON t.tenant_id = p.tenant_id
             LEFT JOIN stock_levels s
                    ON s.product_id = p.product_id AND s.tenant_id = p.tenant_id
             WHERE p.tenant_id = $1
               AND (LOWER(p.sku) = LOWER($2) OR p.barcode = $2)
               AND p.active = TRUE
             LIMIT 1`,
            [tenantId, barcode]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Product not found' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        console.error('Barcode lookup failed:', err);
        res.status(500).json({ error: 'Lookup failed' });
    }
};
