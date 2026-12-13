-- ============================================================================
-- Migration v3: Data Master Supplier (PBF / Distributor)
-- Additive migration only (DO NOT DROP existing tables)
--
-- Jalankan SETELAH supabase/schema.sql dan supabase/migration_v2_auth_admin.sql.
-- Aman dijalankan ulang (idempotent).
-- ============================================================================

-- 1. TABEL SUPPLIER
CREATE TABLE IF NOT EXISTS suppliers (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,          -- contoh: SUP-001
    name VARCHAR(150) NOT NULL,                -- nama PBF / distributor
    contact_person VARCHAR(150),
    phone VARCHAR(30),
    email VARCHAR(150),
    address TEXT,
    notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers(name);

-- 2. RELASI BATCH -> SUPPLIER (opsional: batch lama boleh tanpa supplier)
--    ON DELETE RESTRICT: supplier yang sudah pernah memasok batch tidak bisa
--    dihapus, cukup dinonaktifkan agar riwayat penerimaan barang tetap utuh.
ALTER TABLE product_batches
    ADD COLUMN IF NOT EXISTS supplier_id BIGINT REFERENCES suppliers(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_product_batches_supplier ON product_batches(supplier_id);

-- 3. DATA CONTOH (fiktif)
INSERT INTO suppliers (code, name, contact_person, phone, email, address, notes) VALUES
    ('SUP-001', 'PT Sehat Sentosa Farma', 'Andi Pratama', '022-7201234', 'order@sehatsentosa.co.id',
     'Jl. Soekarno-Hatta No. 120, Bandung', 'PBF obat bebas & antibiotik, pengiriman Senin & Kamis'),
    ('SUP-002', 'CV Medika Nusantara', 'Siti Rahmawati', '0812-2345-6789', 'sales@medikanusantara.id',
     'Jl. Cibaduyut Raya No. 45, Bandung', 'Distributor vitamin & suplemen'),
    ('SUP-003', 'PT Prima Husada Distribusi', 'Rudi Hartono', '022-6034567', NULL,
     'Jl. Kopo No. 300, Bandung', NULL)
ON CONFLICT (code) DO NOTHING;

-- 4. AKSES CLIENT (mengikuti pola migration v2)
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sima_client_suppliers_access" ON suppliers;
CREATE POLICY "sima_client_suppliers_access" ON suppliers
    FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

GRANT SELECT, INSERT, UPDATE, DELETE ON suppliers TO anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE suppliers_id_seq TO anon, authenticated;
