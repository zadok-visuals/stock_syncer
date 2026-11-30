const { parse } = require('csv-parse/sync');
const ExcelJS = require('exceljs');
const db = require('../db/pool');
const billingController = require('./billing.controller');

/**
 * Adaptive product import.
 *
 * Supermarkets export from whatever POS they happen to run, so the column
 * names are never ours. The client uploads a file, we hand back its headers
 * and a few sample rows, the user maps their columns onto StockSync fields,
 * and the mapping can be saved per tenant for next time.
 *
 * StockSync field names used on the wire, and where each actually lands:
 *   item_name       -> products.name          (required)
 *   sku             -> products.sku           (required)
 *   unit_price      -> products.unit_price    (required)
 *   stock_quantity  -> stock_levels.quantity  (required)
 *   category        -> products.category      (optional)
 *   reorder_level   -> products.threshold     (optional)
 *   barcode         -> products.barcode       (optional, EAN/UPC/GTIN)
 */
const REQUIRED_FIELDS = ['item_name', 'sku', 'unit_price', 'stock_quantity'];
const OPTIONAL_FIELDS = ['category', 'reorder_level', 'barcode'];
const ALL_FIELDS = [...REQUIRED_FIELDS, ...OPTIONAL_FIELDS];

const PREVIEW_ROWS = 3;
const DEFAULT_THRESHOLD = 10;

/** Keys that must never be accepted from client JSON. */
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const isCsv = (file) =>
    /\.csv$/i.test(file.originalname || '') || (file.mimetype || '').includes('csv');

const isExcel = (file) =>
    /\.xlsx$/i.test(file.originalname || '')
    || (file.mimetype || '').includes('spreadsheetml');

/**
 * Read headers and every data row out of an uploaded CSV or .xlsx.
 * @returns {Promise<{headers: string[], rows: Array<Record<string, string>>}>}
 */
const readWorkbook = async (file) => {
    if (isCsv(file)) {
        const records = parse(file.buffer.toString('utf8'), {
            columns: (headers) => headers.map((h) => String(h ?? '').trim()),
            skip_empty_lines: true,
            relax_column_count: true,
            comment: '#',
            bom: true,
        });
        const headers = records.length ? Object.keys(records[0]) : [];
        return { headers, rows: records };
    }

    if (isExcel(file)) {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(file.buffer);

        const sheet = wb.worksheets[0];
        if (!sheet) return { headers: [], rows: [] };

        const headerRow = sheet.getRow(1);
        const headers = [];
        headerRow.eachCell({ includeEmpty: true }, (cell) => {
            headers.push(String(cell.value ?? '').trim());
        });

        const rows = [];
        sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
            if (rowNumber === 1) return;
            const obj = {};
            headers.forEach((h, i) => {
                if (!h) return;
                const cell = row.getCell(i + 1);
                let v = cell.value;
                // Unwrap the shapes ExcelJS uses for formulas, hyperlinks and rich text.
                if (v && typeof v === 'object') {
                    if ('result' in v) v = v.result;
                    else if ('text' in v) v = v.text;
                    else if ('richText' in v) v = v.richText.map((t) => t.text).join('');
                    else if (v instanceof Date) v = v.toISOString();
                }
                obj[h] = v === null || v === undefined ? '' : String(v);
            });
            rows.push(obj);
        });

        return { headers: headers.filter(Boolean), rows };
    }

    const err = new Error('Unsupported file type. Upload a .csv or .xlsx file.');
    err.statusCode = 400;
    throw err;
};

/** Numeric parse that tolerates thousands separators and currency symbols. */
const toNumber = (raw) => {
    if (raw === null || raw === undefined) return NaN;
    const cleaned = String(raw).replace(/[^0-9.\-]/g, '').trim();
    if (cleaned === '' || cleaned === '-') return NaN;
    return Number(cleaned);
};

/**
 * Invert the client's { "Their Header": "our_field" } map into
 * { our_field: "Their Header" }, dropping anything unrecognised.
 */
const normaliseColumnMap = (columnMap) => {
    const byField = {};
    if (!columnMap || typeof columnMap !== 'object') return byField;

    for (const [header, field] of Object.entries(columnMap)) {
        if (FORBIDDEN_KEYS.has(header) || FORBIDDEN_KEYS.has(field)) continue;
        if (!field || field === 'skip' || !ALL_FIELDS.includes(field)) continue;
        // First mapping wins if two headers claim the same field.
        if (!byField[field]) byField[field] = header;
    }
    return byField;
};

// ─── POST /api/import/preview ────────────────────────────────────────────────

exports.preview = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const { headers, rows } = await readWorkbook(req.file);

        if (headers.length === 0) {
            return res.status(400).json({ error: 'Could not read a header row from this file.' });
        }

        // Nothing is written to the database at this stage.
        const preview = rows
            .slice(0, PREVIEW_ROWS)
            .map((row) => headers.map((h) => (row[h] === undefined ? '' : String(row[h]))));

        res.json({
            headers,
            preview,
            totalRows: rows.length,
            fields: { required: REQUIRED_FIELDS, optional: OPTIONAL_FIELDS },
        });
    } catch (err) {
        console.error('Import preview failed:', err);
        res.status(err.statusCode || 500).json({ error: err.message || 'Could not read that file.' });
    }
};

// ─── POST /api/import/confirm ────────────────────────────────────────────────

exports.confirm = async (req, res) => {
    let client;
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const { tenantId, id: userId } = req.user;

        let columnMap;
        try {
            // Sent as a JSON string because the request is multipart.
            columnMap = typeof req.body.columnMap === 'string'
                ? JSON.parse(req.body.columnMap)
                : req.body.columnMap;
        } catch {
            return res.status(400).json({ error: 'columnMap is not valid JSON' });
        }

        const byField = normaliseColumnMap(columnMap);
        const missing = REQUIRED_FIELDS.filter((f) => !byField[f]);

        if (missing.length) {
            return res.status(400).json({
                error: `These required fields are not mapped: ${missing.join(', ')}`,
                missing,
            });
        }

        const { rows } = await readWorkbook(req.file);
        if (rows.length === 0) {
            return res.status(400).json({ error: 'That file has a header row but no data rows.' });
        }

        const errors = [];
        let imported = 0;
        let skipped = 0;
        const affectedVendorIds = new Set();
        const seenSkus = new Map();

        client = await db.getClient();
        await client.query('BEGIN');

        for (let i = 0; i < rows.length; i++) {
            const rowNumber = i + 2; // +1 for the header, +1 for 1-based display
            const row = rows[i];

            const name = String(row[byField.item_name] ?? '').trim();
            const sku = String(row[byField.sku] ?? '').trim();
            const price = toNumber(row[byField.unit_price]);
            const qty = toNumber(row[byField.stock_quantity]);

            const category = byField.category
                ? String(row[byField.category] ?? '').trim() || null
                : null;
            // Stored as NULL when blank, so an empty barcode cannot match
            // every other blank one during a scan lookup.
            const barcode = byField.barcode
                ? String(row[byField.barcode] ?? '').trim() || null
                : null;
            const reorder = byField.reorder_level
                ? toNumber(row[byField.reorder_level])
                : NaN;
            const threshold = Number.isFinite(reorder) && reorder >= 0
                ? Math.trunc(reorder)
                : DEFAULT_THRESHOLD;

            if (!name) {
                errors.push({ row: rowNumber, reason: 'Missing product name' });
                skipped++;
                continue;
            }
            if (!sku) {
                errors.push({ row: rowNumber, product: name, reason: 'Missing SKU' });
                skipped++;
                continue;
            }
            if (!Number.isFinite(price) || price < 0) {
                errors.push({ row: rowNumber, product: name, reason: `Unit price "${row[byField.unit_price]}" is not a valid number` });
                skipped++;
                continue;
            }
            if (!Number.isFinite(qty) || qty < 0) {
                errors.push({ row: rowNumber, product: name, reason: `Stock quantity "${row[byField.stock_quantity]}" is not a valid number` });
                skipped++;
                continue;
            }

            const skuKey = sku.toLowerCase();
            if (seenSkus.has(skuKey)) {
                errors.push({ row: rowNumber, product: name, reason: `Duplicate SKU "${sku}", already used by row ${seenSkus.get(skuKey)} in this file` });
                skipped++;
                continue;
            }
            seenSkus.set(skuKey, rowNumber);

            // Upsert on (tenant, sku): re-importing a POS export should update
            // the catalogue rather than duplicate it.
            const existing = await client.query(
                'SELECT product_id, vendor_id FROM products WHERE tenant_id = $1 AND LOWER(sku) = LOWER($2) LIMIT 1',
                [tenantId, sku]
            );

            let productId;
            if (existing.rows.length) {
                productId = existing.rows[0].product_id;
                if (existing.rows[0].vendor_id) affectedVendorIds.add(existing.rows[0].vendor_id);

                await client.query(
                    `UPDATE products
                     SET name = $1, category = COALESCE($2, category), unit_price = $3,
                         threshold = $4, barcode = COALESCE($5, barcode)
                     WHERE product_id = $6 AND tenant_id = $7`,
                    [name, category, price, threshold, barcode, productId, tenantId]
                );

                const stock = await client.query(
                    'UPDATE stock_levels SET quantity = $1, updated_by = $2, updated_at = CURRENT_TIMESTAMP WHERE product_id = $3 AND tenant_id = $4 RETURNING stock_id',
                    [Math.trunc(qty), userId, productId, tenantId]
                );
                if (stock.rows.length === 0) {
                    await client.query(
                        'INSERT INTO stock_levels (product_id, tenant_id, quantity, updated_by) VALUES ($1, $2, $3, $4)',
                        [productId, tenantId, Math.trunc(qty), userId]
                    );
                }
            } else {
                const inserted = await client.query(
                    `INSERT INTO products (tenant_id, name, sku, barcode, category, unit_price, threshold)
                     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING product_id`,
                    [tenantId, name, sku, barcode, category, price, threshold]
                );
                productId = inserted.rows[0].product_id;

                await client.query(
                    'INSERT INTO stock_levels (product_id, tenant_id, quantity, updated_by) VALUES ($1, $2, $3, $4)',
                    [productId, tenantId, Math.trunc(qty), userId]
                );
            }

            imported++;
        }

        await client.query('COMMIT');

        for (const vId of affectedVendorIds) {
            billingController.recalculateVendorTiers(vId).catch(console.error);
        }

        res.json({ imported, skipped, errors });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error('Import confirm failed:', err);
        res.status(err.statusCode || 500).json({ error: err.message || 'Import failed' });
    } finally {
        if (client) client.release();
    }
};

// ─── Saved templates ─────────────────────────────────────────────────────────

exports.saveTemplate = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { name, columnMap } = req.body;

        if (!name || !String(name).trim()) {
            return res.status(400).json({ error: 'A template name is required' });
        }

        const byField = normaliseColumnMap(columnMap);
        if (Object.keys(byField).length === 0) {
            return res.status(400).json({ error: 'That mapping does not reference any StockSync fields' });
        }

        // Store the client-facing shape (their header -> our field), filtered to
        // recognised fields only so nothing unexpected is persisted.
        const safeMap = {};
        for (const [field, header] of Object.entries(byField)) {
            safeMap[header] = field;
        }

        const result = await db.query(
            `INSERT INTO import_templates (tenant_id, name, column_map)
             VALUES ($1, $2, $3)
             ON CONFLICT (tenant_id, name)
             DO UPDATE SET column_map = EXCLUDED.column_map, created_at = CURRENT_TIMESTAMP
             RETURNING id, name, column_map, created_at`,
            [tenantId, String(name).trim(), JSON.stringify(safeMap)]
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error('Save import template failed:', err);
        res.status(500).json({ error: 'Could not save that mapping' });
    }
};

exports.listTemplates = async (req, res) => {
    try {
        const { tenantId } = req.user;
        const result = await db.query(
            'SELECT id, name, column_map, created_at FROM import_templates WHERE tenant_id = $1 ORDER BY created_at DESC',
            [tenantId]
        );
        res.json(result.rows);
    } catch (err) {
        console.error('List import templates failed:', err);
        res.status(500).json({ error: 'Could not load saved mappings' });
    }
};
