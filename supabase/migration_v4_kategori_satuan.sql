-- ============================================================================
-- Migration v4: Data Master Kategori Obat & Satuan Kemasan
-- Additive migration only (DO NOT DROP existing tables)
--
-- Jalankan SETELAH migration_v3_supplier.sql. Aman dijalankan ulang (idempotent).
--
-- Catatan desain: products.category dan product_units.unit_name tetap disimpan
-- sebagai teks (bukan foreign key) supaya data & RPC checkout yang sudah ada
-- tidak berubah. Aplikasi menjaga konsistensinya:
--   * ganti nama kategori -> ikut mengganti products.category yang memakainya;
--   * kategori / satuan yang masih dipakai obat tidak bisa dihapus.
-- ============================================================================

-- 1. TABEL KATEGORI OBAT
CREATE TABLE IF NOT EXISTS categories (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. TABEL SATUAN KEMASAN
CREATE TABLE IF NOT EXISTS units (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,      -- selalu huruf besar, contoh: TABLET
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. DATA AWAL KATEGORI: daftar bawaan aplikasi + kategori yang sudah dipakai obat
INSERT INTO categories (name, description) VALUES
    ('Analgesik & Antipiretik', 'Pereda nyeri dan penurun demam'),
    ('Antibiotik', 'Obat keras, wajib resep dokter'),
    ('Batuk & Flu', 'Obat batuk, pilek, dan flu'),
    ('Antihistamin', 'Obat alergi'),
    ('Vitamin & Suplemen', NULL),
    ('Obat Lambung', 'Antasida dan obat maag'),
    ('Obat Bebas', 'Obat bebas tanpa resep'),
    ('Lainnya', NULL)
ON CONFLICT (name) DO NOTHING;

INSERT INTO categories (name)
SELECT DISTINCT category FROM products WHERE category IS NOT NULL AND category <> ''
ON CONFLICT (name) DO NOTHING;

-- 4. DATA AWAL SATUAN: satuan umum apotek + satuan yang sudah dipakai obat
INSERT INTO units (name, description) VALUES
    ('TABLET', 'Satuan terkecil tablet'),
    ('KAPSUL', 'Satuan terkecil kapsul'),
    ('KAPLET', NULL),
    ('STRIP', 'Kemasan strip / blister'),
    ('BOX', 'Kemasan kotak'),
    ('BOTOL', 'Sirup, tetes, atau tablet dalam botol'),
    ('TUBE', 'Salep / krim'),
    ('AMPUL', 'Sediaan injeksi'),
    ('SACHET', NULL),
    ('ML', 'Mililiter'),
    ('BUNGKUS', 'Racikan puyer / kapsul racik')
ON CONFLICT (name) DO NOTHING;

INSERT INTO units (name)
SELECT DISTINCT UPPER(unit_name) FROM product_units WHERE unit_name IS NOT NULL AND unit_name <> ''
ON CONFLICT (name) DO NOTHING;

INSERT INTO units (name)
SELECT DISTINCT UPPER(base_unit) FROM products WHERE base_unit IS NOT NULL AND base_unit <> ''
ON CONFLICT (name) DO NOTHING;

-- 5. AKSES CLIENT (mengikuti pola migration v2 & v3)
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE units ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sima_client_categories_access" ON categories;
CREATE POLICY "sima_client_categories_access" ON categories
    FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "sima_client_units_access" ON units;
CREATE POLICY "sima_client_units_access" ON units
    FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

GRANT SELECT, INSERT, UPDATE, DELETE ON categories, units TO anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE categories_id_seq, units_id_seq TO anon, authenticated;
