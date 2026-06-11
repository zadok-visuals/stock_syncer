-- Drop everything to allow clean re-runs
DROP FUNCTION IF EXISTS fn_check_stock_and_alert CASCADE;
DROP VIEW IF EXISTS v_stock_status;

DROP TABLE IF EXISTS subscriptions CASCADE;
DROP TABLE IF EXISTS alerts CASCADE;
DROP TABLE IF EXISTS stock_levels CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS vendor_tenants CASCADE;
DROP TABLE IF EXISTS vendors CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS tenants CASCADE;
DROP TABLE IF EXISTS invitations CASCADE;
DROP TABLE IF EXISTS email_logs CASCADE;

DROP TYPE IF EXISTS user_role CASCADE;
DROP TYPE IF EXISTS account_status CASCADE;
DROP TYPE IF EXISTS alert_status CASCADE;
DROP TYPE IF EXISTS subscription_entity CASCADE;
DROP TYPE IF EXISTS subscription_tier CASCADE;

-- Create Enums
CREATE TYPE user_role AS ENUM ('SUPER_ADMIN', 'SUPERMARKET_ADMIN', 'SUPERMARKET_STAFF', 'VENDOR');
CREATE TYPE account_status AS ENUM ('active', 'suspended', 'locked', 'read_only');
CREATE TYPE alert_status AS ENUM ('pending', 'acknowledged', 'delivery_scheduled', 'delivered');
CREATE TYPE subscription_entity AS ENUM ('tenant', 'vendor');
CREATE TYPE subscription_tier AS ENUM ('free', 'starter', 'growth', 'business', 'enterprise');

-- 1. Tenants Table (Supermarkets)
CREATE TABLE tenants (
    tenant_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    address TEXT,
    subscription_status account_status DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Vendors Table (Moved up so users can reference it)
CREATE TABLE vendors (
    vendor_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_name VARCHAR(255) NOT NULL,
    contact_name VARCHAR(255),
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    subscription_tier subscription_tier DEFAULT 'starter',
    status account_status DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Users Table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID GENERATED ALWAYS AS (id) STORED, 
    tenant_id UUID, -- For SUPERMARKET_ADMIN / STAFF
    vendor_id UUID, -- NEW: For VENDOR accounts
    role user_role NOT NULL,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password TEXT NOT NULL, 
    status account_status DEFAULT 'active',
    last_login TIMESTAMP WITH TIME ZONE,
    failed_login_attempts INT DEFAULT 0,
    locked_until TIMESTAMP WITH TIME ZONE,
    reset_token TEXT,
    reset_token_expiry TIMESTAMP WITH TIME ZONE,
    terms_accepted BOOLEAN DEFAULT FALSE,
    terms_accepted_at TIMESTAMP WITH TIME ZONE,
    terms_version VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_users_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (tenant_id) ON DELETE SET NULL,
    CONSTRAINT fk_users_vendor FOREIGN KEY (vendor_id) REFERENCES vendors (vendor_id) ON DELETE CASCADE
);

-- 4. Vendor_Tenants Junction Table
CREATE TABLE vendor_tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL,
    tenant_id UUID NOT NULL,
    connected_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    status account_status DEFAULT 'active',
    CONSTRAINT fk_vt_vendor FOREIGN KEY (vendor_id) REFERENCES vendors (vendor_id) ON DELETE CASCADE,
    CONSTRAINT fk_vt_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (tenant_id) ON DELETE CASCADE,
    UNIQUE(vendor_id, tenant_id)
);

-- 5. Products Table
CREATE TABLE products (
    product_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    vendor_id UUID NOT NULL,
    name VARCHAR(255) NOT NULL,
    sku VARCHAR(100),
    category VARCHAR(100),
    unit VARCHAR(50), 
    threshold INT NOT NULL DEFAULT 10,
    active BOOLEAN DEFAULT TRUE,
    CONSTRAINT fk_prod_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (tenant_id) ON DELETE CASCADE,
    CONSTRAINT fk_prod_vendor FOREIGN KEY (vendor_id) REFERENCES vendors (vendor_id) ON DELETE CASCADE
);

-- 6. Stock Levels Table
CREATE TABLE stock_levels (
    stock_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL,
    tenant_id UUID NOT NULL,
    quantity INT NOT NULL DEFAULT 0,
    updated_by UUID,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sl_product FOREIGN KEY (product_id) REFERENCES products (product_id) ON DELETE CASCADE,
    CONSTRAINT fk_sl_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (tenant_id) ON DELETE CASCADE,
    CONSTRAINT fk_sl_user FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

-- 7. Alerts Table
CREATE TABLE alerts (
    alert_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL,
    tenant_id UUID NOT NULL,
    vendor_id UUID NOT NULL,
    triggered_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    status alert_status DEFAULT 'pending',
    acknowledged_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT fk_alert_product FOREIGN KEY (product_id) REFERENCES products (product_id) ON DELETE CASCADE,
    CONSTRAINT fk_alert_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (tenant_id) ON DELETE CASCADE,
    CONSTRAINT fk_alert_vendor FOREIGN KEY (vendor_id) REFERENCES vendors (vendor_id) ON DELETE CASCADE
);

-- 8. Subscriptions Table
CREATE TABLE subscriptions (
    sub_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type subscription_entity NOT NULL,
    entity_id UUID NOT NULL,
    tier subscription_tier NOT NULL DEFAULT 'starter',
    amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    billing_date TIMESTAMP WITH TIME ZONE,
    status account_status DEFAULT 'active'
);

-- 9. Invitations Table
CREATE TABLE invitations (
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

-- 10. Email Logs Table
CREATE TABLE email_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_email VARCHAR(255) NOT NULL,
    email_type VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL,
    sent_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    error_message TEXT
);

-- View: v_stock_status
CREATE VIEW v_stock_status AS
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

-- NOTE: The PostgreSQL Trigger for Alerts has been removed!
-- The logic is now handled in the Node.js backend using a Bull queue for reliable email notifications.
