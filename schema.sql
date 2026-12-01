-- SAFE MIGRATION SCRIPT FOR STOCKSYNC
-- This script ONLY adds missing columns and tables.
-- It will NEVER drop or wipe existing data.

-- ───────────────────────────────────────────
-- ADD MISSING ENUMS (only if they don't exist)
-- ───────────────────────────────────────────

DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('SUPER_ADMIN', 'SUPERMARKET_ADMIN', 'SUPERMARKET_STAFF', 'VENDOR');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE account_status AS ENUM ('active', 'suspended', 'locked', 'read_only', 'trial');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE alert_status AS ENUM ('pending', 'acknowledged', 'delivery_scheduled', 'delivered');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE subscription_entity AS ENUM ('tenant', 'vendor');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE subscription_tier AS ENUM ('free', 'starter', 'growth', 'business', 'enterprise');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ───────────────────────────────────────────
-- TENANTS TABLE — add missing columns only
-- ───────────────────────────────────────────

ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS monthly_fee DECIMAL(10,2) DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS last_payment_date TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS next_billing_date TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS billing_cycle VARCHAR(10) DEFAULT 'monthly',
    ADD COLUMN IF NOT EXISTS license_expires_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS phone VARCHAR(30),
    ADD COLUMN IF NOT EXISTS rc_number VARCHAR(50),
    ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) DEFAULT 'approved';

-- Self-registered supermarket admins land as 'pending' and are held at the
-- auth middleware until a Super Admin approves them. Tenants created any
-- other way — and every tenant that predates this column — are 'approved',
-- which is what the DEFAULT gives existing rows.

-- ───────────────────────────────────────────
-- VENDORS TABLE — add missing columns only
-- ───────────────────────────────────────────

ALTER TABLE vendors
    ADD COLUMN IF NOT EXISTS monthly_fee DECIMAL(10,2) DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS last_payment_date TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS next_billing_date TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS tier_override_note TEXT,
    ADD COLUMN IF NOT EXISTS total_products INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS monthly_fee_auto DECIMAL(10,2) DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS billing_cycle VARCHAR(10) DEFAULT 'monthly',
    ADD COLUMN IF NOT EXISTS license_expires_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMP WITH TIME ZONE;

-- ───────────────────────────────────────────
-- PRODUCTS TABLE — add missing columns only
-- ───────────────────────────────────────────

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS active BOOLEAN DEFAULT TRUE,
    -- Manufacturer barcode (EAN/UPC/GTIN) printed on the packaging, as
    -- distinct from `sku`, which is the supermarket's own internal code.
    -- Scan-to-print matches either.
    ADD COLUMN IF NOT EXISTS barcode VARCHAR(50),
    -- Retail price per unit. Needed by the scan-to-print price label and by
    -- the smart import pipeline's unit_price field.
    ADD COLUMN IF NOT EXISTS unit_price DECIMAL(12,2);

-- products.vendor_id was NOT NULL, but it is the legacy single-vendor column:
-- the real relationship lives in product_vendors, and the Product Matching
-- screen exists precisely to assign vendors AFTER products are created. With
-- the constraint in place, addProduct and bulkUpload both failed with a 500
-- whenever no vendor was supplied, and the smart import — whose field list has
-- no vendor at all — could not insert anything.
-- To reverse: UPDATE products SET vendor_id = <some vendor> WHERE vendor_id IS NULL;
--             ALTER TABLE products ALTER COLUMN vendor_id SET NOT NULL;
ALTER TABLE products ALTER COLUMN vendor_id DROP NOT NULL;

-- ───────────────────────────────────────────
-- BILLING FUNCTIONS
-- ───────────────────────────────────────────

CREATE OR REPLACE FUNCTION fn_calculate_vendor_fee(p_vendor_id UUID)
RETURNS DECIMAL AS $$
DECLARE
  total_fee DECIMAL := 0;
  v_cycle   VARCHAR(10);
  r         RECORD;
BEGIN
  -- Fetch the vendor's chosen billing cycle (default monthly)
  SELECT COALESCE(billing_cycle, 'monthly')
    INTO v_cycle
    FROM vendors
   WHERE vendor_id = p_vendor_id;

  FOR r IN
    SELECT vt.tenant_id,
      COUNT(p.product_id) AS product_count
    FROM vendor_tenants vt
    LEFT JOIN products p
      ON p.vendor_id = vt.vendor_id
      AND p.tenant_id = vt.tenant_id
      AND p.active = TRUE
    WHERE vt.vendor_id = p_vendor_id
      AND vt.status = 'active'
    GROUP BY vt.tenant_id
  LOOP
    IF r.product_count BETWEEN 1 AND 5 THEN
      total_fee := total_fee +
        CASE WHEN v_cycle = 'yearly' THEN 15000 ELSE 1500 END;
    ELSIF r.product_count BETWEEN 6 AND 10 THEN
      total_fee := total_fee +
        CASE WHEN v_cycle = 'yearly' THEN 25000 ELSE 2500 END;
    ELSIF r.product_count >= 11 THEN
      total_fee := total_fee +
        CASE WHEN v_cycle = 'yearly' THEN 45000 ELSE 4500 END;
    END IF;
  END LOOP;
  RETURN total_fee;
END;
$$ LANGUAGE plpgsql;

-- ───────────────────────────────────────────
-- PAYMENTS / TRANSACTIONS TABLE
-- ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS transactions (
    transaction_id SERIAL PRIMARY KEY,
    tx_ref VARCHAR(100) UNIQUE NOT NULL,
    flw_ref VARCHAR(100),
    entity_type VARCHAR(20) NOT NULL CHECK (entity_type IN ('tenant', 'vendor')),
    entity_id UUID NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'NGN',
    status VARCHAR(20) DEFAULT 'pending', -- pending, successful, failed
    payment_type VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ───────────────────────────────────────────
-- USERS TABLE — add missing columns only
-- ───────────────────────────────────────────

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS vendor_id UUID,
    ADD COLUMN IF NOT EXISTS failed_login_attempts INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS locked_until TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS reset_token TEXT,
    ADD COLUMN IF NOT EXISTS reset_token_expiry TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS terms_accepted BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS terms_version VARCHAR(50);

-- Add foreign key for vendor_id on users only if it doesn't exist
DO $$ BEGIN
    ALTER TABLE users
        ADD CONSTRAINT fk_users_vendor
        FOREIGN KEY (vendor_id) REFERENCES vendors (vendor_id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ───────────────────────────────────────────
-- ALERTS TABLE — add missing columns only
-- ───────────────────────────────────────────

ALTER TABLE alerts
    ADD COLUMN IF NOT EXISTS delivery_date TIMESTAMP WITH TIME ZONE;

-- ───────────────────────────────────────────
-- CREATE NEW TABLES IF THEY DON'T EXIST
-- ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    token VARCHAR(100) UNIQUE NOT NULL,
    email VARCHAR(255) NOT NULL,
    name VARCHAR(255),
    role user_role NOT NULL,
    tenant_id UUID,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS email_unsubscribes (
    email VARCHAR(255) PRIMARY KEY,
    unsubscribed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS email_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_email VARCHAR(255) NOT NULL,
    email_type VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL,
    sent_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    error_message TEXT
);

CREATE TABLE IF NOT EXISTS subscriptions (
    sub_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type subscription_entity NOT NULL,
    entity_id UUID NOT NULL,
    tier subscription_tier NOT NULL DEFAULT 'starter',
    amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    billing_date TIMESTAMP WITH TIME ZONE,
    status account_status DEFAULT 'active'
);

-- ───────────────────────────────────────────
-- SAVED COLUMN MAPPINGS FOR THE SMART IMPORT
-- ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS import_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    name VARCHAR(120) NOT NULL,
    column_map JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_import_templates_tenant
        FOREIGN KEY (tenant_id) REFERENCES tenants (tenant_id) ON DELETE CASCADE,
    CONSTRAINT uq_import_templates_tenant_name UNIQUE (tenant_id, name)
);

CREATE INDEX IF NOT EXISTS idx_import_templates_tenant ON import_templates (tenant_id);

-- Lookup index for scan-to-print barcode matching.
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products (barcode, tenant_id);

-- ───────────────────────────────────────────
-- JOB RUN LOGS (created at runtime by create_logs_table.js)
-- ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS job_run_logs (
    id SERIAL PRIMARY KEY,
    job_name VARCHAR(100) NOT NULL,
    ran_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    accounts_checked INT DEFAULT 0,
    accounts_updated INT DEFAULT 0,
    emails_sent INT DEFAULT 0,
    status VARCHAR(20) NOT NULL,
    error_message TEXT
);

-- ───────────────────────────────────────────
-- RECREATE VIEW SAFELY
-- ───────────────────────────────────────────

CREATE OR REPLACE VIEW v_stock_status AS
SELECT 
    s.stock_id,
    p.product_id,
    p.tenant_id,
    p.vendor_id,
    p.name AS product_name,
    p.threshold,
    s.quantity,
    CASE 
        WHEN s.quantity = 0 THEN 'Out of Stock'
        WHEN s.quantity <= p.threshold THEN 'Critical'
        WHEN s.quantity <= (p.threshold * 2) THEN 'Low'
        ELSE 'OK'
    END AS status,
    s.updated_at
FROM stock_levels s
JOIN products p ON s.product_id = p.product_id;

-- ───────────────────────────────────────────
-- JUNCTION TABLE FOR MULTI-VENDOR
-- ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS product_vendors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL,
    vendor_id UUID NOT NULL,
    tenant_id UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pv_product FOREIGN KEY (product_id) REFERENCES products (product_id) ON DELETE CASCADE,
    CONSTRAINT fk_pv_vendor FOREIGN KEY (vendor_id) REFERENCES vendors (vendor_id) ON DELETE CASCADE,
    CONSTRAINT fk_pv_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (tenant_id) ON DELETE CASCADE,
    UNIQUE(product_id, vendor_id)
);