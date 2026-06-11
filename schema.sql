-- Drop tables if they exist to allow clean re-runs
DROP TABLE IF EXISTS "tenant_vendors" CASCADE;
DROP TABLE IF EXISTS "users" CASCADE;
DROP TABLE IF EXISTS "tenants" CASCADE;

-- Create Enums
CREATE TYPE user_role AS ENUM ('SUPER_ADMIN', 'SUPERMARKET_ADMIN', 'SUPERMARKET_STAFF', 'VENDOR');
CREATE TYPE account_status AS ENUM ('active', 'suspended', 'locked');

-- 1. Tenants Table (Supermarkets)
CREATE TABLE "tenants" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "name" VARCHAR(255) NOT NULL,
    "status" account_status DEFAULT 'active',
    "created_at" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Users Table
CREATE TABLE "users" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "email" VARCHAR(255) UNIQUE NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "password" TEXT NOT NULL, -- Hashed password
    "role" user_role NOT NULL,
    "status" account_status DEFAULT 'active',
    "failed_login_attempts" INT DEFAULT 0,
    "locked_until" TIMESTAMP WITH TIME ZONE,
    "reset_token" TEXT,
    "reset_token_expiry" TIMESTAMP WITH TIME ZONE,
    "tenant_id" UUID, -- Nullable for SUPER_ADMIN and VENDOR
    "created_at" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tenant
        FOREIGN KEY ("tenant_id") 
        REFERENCES "tenants" ("id")
        ON DELETE SET NULL
);

-- 3. Tenant-Vendor Junction Table
-- Vendors are global but can be associated with multiple tenants
CREATE TABLE "tenant_vendors" (
    "tenant_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    PRIMARY KEY ("tenant_id", "vendor_id"),
    CONSTRAINT fk_tv_tenant
        FOREIGN KEY ("tenant_id") 
        REFERENCES "tenants" ("id")
        ON DELETE CASCADE,
    CONSTRAINT fk_tv_vendor
        FOREIGN KEY ("vendor_id") 
        REFERENCES "users" ("id")
        ON DELETE CASCADE
);

-- Optional: Initial Seed Data for testing
-- INSERT INTO "users" ("email", "name", "password", "role") 
-- VALUES ('admin@stocksync.com', 'Super Admin', '$2b$10$YourHashedPasswordHere', 'SUPER_ADMIN');
