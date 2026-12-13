-- ============================================================================
-- Migration v2: Authentication, RBAC Staff, Cashier Tracking & FEFO Expiry Guard
-- Additive migration only (DO NOT DROP existing tables)
--
-- Jalankan SETELAH supabase/schema.sql. Aman dijalankan ulang (idempotent):
-- memakai IF NOT EXISTS, ON CONFLICT DO NOTHING, dan CREATE OR REPLACE.
--
-- CATATAN KEAMANAN (khusus lingkungan demo/tugas):
--   * password akun contoh disimpan sebagai teks biasa di kolom password_hash;
--   * policy RLS di bawah membuka semua tabel untuk role anon.
--   Jangan dipakai untuk data apotek sungguhan sebelum diganti Supabase Auth.
-- ============================================================================

-- 1. APP USERS TABLE (RBAC: ADMIN, APOTEKER, KASIR)
CREATE TABLE IF NOT EXISTS app_users (
    id BIGSERIAL PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN', 'APOTEKER', 'KASIR')),
    shift VARCHAR(50) NOT NULL DEFAULT 'Full Day',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_users_email ON app_users(email);
CREATE INDEX IF NOT EXISTS idx_app_users_role ON app_users(role);

-- Seed 3 initial demo accounts (idempotent)
INSERT INTO app_users (full_name, email, password_hash, role, shift, is_active)
VALUES
    ('dr. Hendra Wijaya', 'admin@sima.id', 'admin123', 'ADMIN', 'Full Day', TRUE),
    ('apt. Rina Kusuma', 'apoteker@sima.id', 'apoteker123', 'APOTEKER', 'Shift Pagi', TRUE),
    ('Budi Santoso', 'kasir@sima.id', 'kasir123', 'KASIR', 'Shift Siang', TRUE)
ON CONFLICT (email) DO NOTHING;

-- 2. OPTIONAL CASHIER NAME ON TRANSACTIONS
ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS cashier_name VARCHAR(150);

-- 3. UPDATE CHECKOUT RPC: Enforce Non-Expired FEFO & Store Cashier Name
CREATE OR REPLACE FUNCTION checkout_sale(payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
SET timezone = 'Asia/Jakarta'
AS $$
DECLARE
    v_invoice VARCHAR(50);
    v_customer VARCHAR(255);
    v_cashier VARCHAR(150);
    v_payment_method VARCHAR(30);
    v_cash_received NUMERIC;
    v_change_amount NUMERIC;
    v_total_amount NUMERIC;
    v_transaction_id BIGINT;
    v_item RECORD;
    v_ing RECORD;
    v_batch RECORD;
    v_item_id BIGINT;
    v_needed_base_units INTEGER;
    v_remaining_deduct INTEGER;
    v_deduct_qty INTEGER;
    v_subtotal NUMERIC;
    v_factor INTEGER;
BEGIN
    v_invoice := payload->>'invoice_number';
    v_customer := COALESCE(NULLIF(TRIM(payload->>'customer_name'), ''), 'Umum / Walk-in');
    v_cashier := NULLIF(TRIM(payload->>'cashier_name'), '');
    v_payment_method := COALESCE(payload->>'payment_method', 'TUNAI');
    v_cash_received := COALESCE((payload->>'cash_received')::NUMERIC, 0);
    v_change_amount := COALESCE((payload->>'change_amount')::NUMERIC, 0);
    v_total_amount := (payload->>'total_amount')::NUMERIC;

    -- Reject underpaid cash transactions server-side (defense in depth)
    IF v_payment_method = 'TUNAI' AND v_cash_received < v_total_amount THEN
        RAISE EXCEPTION 'Uang tunai diterima (%) kurang dari total tagihan (%)', v_cash_received, v_total_amount;
    END IF;

    -- 1. Insert Transaction Header (with optional cashier_name)
    INSERT INTO transactions (
        invoice_number, customer_name, cashier_name, total_amount, payment_method, cash_received, change_amount, status
    ) VALUES (
        v_invoice, v_customer, v_cashier, v_total_amount, v_payment_method, v_cash_received, v_change_amount, 'COMPLETED'
    ) RETURNING id INTO v_transaction_id;

    -- 2. Process Items
    FOR v_item IN SELECT * FROM jsonb_to_recordset(payload->'items') AS x(
        item_type VARCHAR,
        product_id BIGINT,
        item_name VARCHAR,
        unit_name VARCHAR,
        quantity INTEGER,
        unit_price NUMERIC,
        ingredients JSONB
    )
    LOOP
        v_subtotal := v_item.unit_price * v_item.quantity;

        -- Insert Line Item
        INSERT INTO transaction_items (
            transaction_id, item_type, product_id, item_name, unit_name, quantity, unit_price, subtotal
        ) VALUES (
            v_transaction_id, v_item.item_type, v_item.product_id, v_item.item_name, v_item.unit_name, v_item.quantity, v_item.unit_price, v_subtotal
        ) RETURNING id INTO v_item_id;

        -- CASE A: STANDARD ITEM
        IF v_item.item_type = 'STANDARD' THEN
            SELECT conversion_factor INTO v_factor
            FROM product_units
            WHERE product_id = v_item.product_id AND UPPER(unit_name) = UPPER(v_item.unit_name);

            IF v_factor IS NULL THEN
                v_factor := 1;
            END IF;

            v_needed_base_units := v_item.quantity * v_factor;
            v_remaining_deduct := v_needed_base_units;

            -- Deduct via FEFO (strictly non-expired batches: expiry_date >= CURRENT_DATE)
            FOR v_batch IN
                SELECT id, stock_base_unit
                FROM product_batches
                WHERE product_id = v_item.product_id
                  AND stock_base_unit > 0
                  AND expiry_date >= CURRENT_DATE
                ORDER BY expiry_date ASC, id ASC
                FOR UPDATE
            LOOP
                EXIT WHEN v_remaining_deduct <= 0;
                v_deduct_qty := LEAST(v_remaining_deduct, v_batch.stock_base_unit);

                UPDATE product_batches
                SET stock_base_unit = stock_base_unit - v_deduct_qty
                WHERE id = v_batch.id;

                INSERT INTO stock_mutations (
                    product_id, batch_id, mutation_type, quantity_delta,
                    stock_before, stock_after, reference_table, reference_id, notes
                ) VALUES (
                    v_item.product_id, v_batch.id, 'SALE', -v_deduct_qty,
                    v_batch.stock_base_unit, v_batch.stock_base_unit - v_deduct_qty,
                    'transactions', v_transaction_id, 'Invoice: ' || v_invoice
                );

                v_remaining_deduct := v_remaining_deduct - v_deduct_qty;
            END LOOP;

            IF v_remaining_deduct > 0 THEN
                RAISE EXCEPTION 'Stok layak jual (belum kedaluwarsa) tidak mencukupi untuk %', v_item.item_name;
            END IF;

        -- CASE B: RACIKAN ITEM (Compounded Prescription BOM)
        ELSIF v_item.item_type = 'RACIKAN' THEN
            FOR v_ing IN SELECT * FROM jsonb_to_recordset(v_item.ingredients) AS y(
                product_id BIGINT,
                unit_name VARCHAR,
                quantity INTEGER
            )
            LOOP
                SELECT conversion_factor INTO v_factor
                FROM product_units
                WHERE product_id = v_ing.product_id AND UPPER(unit_name) = UPPER(v_ing.unit_name);

                IF v_factor IS NULL THEN
                    v_factor := 1;
                END IF;

                v_needed_base_units := v_ing.quantity * v_factor;

                INSERT INTO racikan_ingredients (
                    transaction_item_id, product_id, unit_name, quantity, quantity_base_unit
                ) VALUES (
                    v_item_id, v_ing.product_id, v_ing.unit_name, v_ing.quantity, v_needed_base_units
                );

                v_remaining_deduct := v_needed_base_units;

                -- Deduct via FEFO (strictly non-expired batches: expiry_date >= CURRENT_DATE)
                FOR v_batch IN
                    SELECT id, stock_base_unit
                    FROM product_batches
                    WHERE product_id = v_ing.product_id
                      AND stock_base_unit > 0
                      AND expiry_date >= CURRENT_DATE
                    ORDER BY expiry_date ASC, id ASC
                    FOR UPDATE
                LOOP
                    EXIT WHEN v_remaining_deduct <= 0;
                    v_deduct_qty := LEAST(v_remaining_deduct, v_batch.stock_base_unit);

                    UPDATE product_batches
                    SET stock_base_unit = stock_base_unit - v_deduct_qty
                    WHERE id = v_batch.id;

                    INSERT INTO stock_mutations (
                        product_id, batch_id, mutation_type, quantity_delta,
                        stock_before, stock_after, reference_table, reference_id, notes
                    ) VALUES (
                        v_ing.product_id, v_batch.id, 'SALE_RACIKAN', -v_deduct_qty,
                        v_batch.stock_base_unit, v_batch.stock_base_unit - v_deduct_qty,
                        'transactions', v_transaction_id, 'Racikan: ' || v_item.item_name
                    );

                    v_remaining_deduct := v_remaining_deduct - v_deduct_qty;
                END LOOP;

                IF v_remaining_deduct > 0 THEN
                    RAISE EXCEPTION 'Bahan racikan ID % (layak jual) tidak mencukupi', v_ing.product_id;
                END IF;
            END LOOP;
        END IF;
    END LOOP;

    RETURN jsonb_build_object(
        'success', true,
        'transaction_id', v_transaction_id,
        'invoice_number', v_invoice,
        'total_amount', v_total_amount
    );
END;
$$;

-- 4. RLS access for the client application (Supabase anon key)
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE transaction_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE racikan_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_mutations ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sima_client_products_access" ON products;
CREATE POLICY "sima_client_products_access" ON products
    FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "sima_client_product_units_access" ON product_units;
CREATE POLICY "sima_client_product_units_access" ON product_units
    FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "sima_client_product_batches_access" ON product_batches;
CREATE POLICY "sima_client_product_batches_access" ON product_batches
    FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "sima_client_transactions_access" ON transactions;
CREATE POLICY "sima_client_transactions_access" ON transactions
    FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "sima_client_transaction_items_access" ON transaction_items;
CREATE POLICY "sima_client_transaction_items_access" ON transaction_items
    FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "sima_client_racikan_ingredients_access" ON racikan_ingredients;
CREATE POLICY "sima_client_racikan_ingredients_access" ON racikan_ingredients
    FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "sima_client_stock_mutations_access" ON stock_mutations;
CREATE POLICY "sima_client_stock_mutations_access" ON stock_mutations
    FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

DROP POLICY IF EXISTS "sima_client_app_users_access" ON app_users;
CREATE POLICY "sima_client_app_users_access" ON app_users
    FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

GRANT SELECT, INSERT, UPDATE, DELETE ON
    products, product_units, product_batches, transactions, transaction_items,
    racikan_ingredients, stock_mutations, app_users
TO anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE
    products_id_seq, product_units_id_seq, product_batches_id_seq, transactions_id_seq,
    transaction_items_id_seq, racikan_ingredients_id_seq, stock_mutations_id_seq, app_users_id_seq
TO anon, authenticated;
GRANT EXECUTE ON FUNCTION checkout_sale(JSONB) TO anon, authenticated;
