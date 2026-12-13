export interface ProductUnit {
  id: number;
  product_id: number;
  unit_name: string;
  conversion_factor: number;
  price: number;
  is_base_unit: boolean;
}

export interface ProductBatch {
  id: number;
  product_id: number;
  batch_number: string;
  expiry_date: string;
  stock_base_unit: number;
  supplier_id?: number | null;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  category: string;
  base_unit: string;
  min_stock_alert: number;
  units: ProductUnit[];
  batches: ProductBatch[];
  total_stock_base: number;
  is_active?: boolean;
}

export interface CartIngredient {
  product_id: number;
  product_name: string;
  unit_name: string;
  quantity: number;
  conversion_factor: number;
  base_units: number;
}

export interface CartItem {
  id: string; // unique cart row id
  item_type: "STANDARD" | "RACIKAN";
  product_id?: number;
  item_name: string;
  unit_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  available_units?: ProductUnit[];
  ingredients?: CartIngredient[];
}

export interface CheckoutPayload {
  invoice_number: string;
  customer_name: string;
  payment_method: "TUNAI" | "QRIS" | "TRANSFER";
  cash_received: number;
  change_amount: number;
  total_amount: number;
  items: CartItem[];
}

export type UserRole = "ADMIN" | "APOTEKER" | "KASIR";

export interface AppUser {
  id: number;
  full_name: string;
  email: string;
  password_hash?: string;
  role: UserRole;
  shift: string;
  is_active: boolean;
  created_at: string;
}

export interface TransactionItemIngredientRecord {
  id?: number;
  product_id: number;
  product_name?: string;
  unit_name: string;
  quantity: number;
  quantity_base_unit: number;
}

export interface TransactionItemRecord {
  id: number;
  transaction_id: number;
  item_type: "STANDARD" | "RACIKAN";
  product_id?: number | null;
  item_name: string;
  unit_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  ingredients?: TransactionItemIngredientRecord[];
}

export interface TransactionRecord {
  id: number;
  invoice_number: string;
  customer_name: string;
  cashier_name?: string | null;
  total_amount: number;
  payment_method: "TUNAI" | "QRIS" | "TRANSFER";
  cash_received: number;
  change_amount: number;
  status: string;
  notes?: string | null;
  created_at: string;
  items?: TransactionItemRecord[];
}

export type StockMutationType =
  | "SALE"
  | "SALE_RACIKAN"
  | "PURCHASE_RECEIPT"
  | "ADJUSTMENT_IN"
  | "ADJUSTMENT_OUT";

export interface StockMutationRecord {
  id: number;
  product_id: number;
  product_name?: string;
  product_sku?: string;
  batch_id: number;
  batch_number?: string;
  mutation_type: StockMutationType;
  quantity_delta: number;
  stock_before: number;
  stock_after: number;
  reference_table?: string | null;
  reference_id?: number | null;
  notes?: string | null;
  created_at: string;
}

export interface CreateProductUnitInput {
  unit_name: string;
  conversion_factor: number;
  price: number;
  is_base_unit: boolean;
}

export interface CreateProductPayload {
  sku: string;
  name: string;
  category: string;
  base_unit: string;
  min_stock_alert: number;
  units: CreateProductUnitInput[];
  initial_batch?: {
    batch_number: string;
    expiry_date: string;
    stock_base_unit: number;
  };
}

export interface AddBatchPayload {
  product_id: number;
  batch_number: string;
  expiry_date: string;
  quantity_base_unit: number;
  notes?: string;
  supplier_id?: number | null;
}

export interface AdjustStockPayload {
  product_id: number;
  batch_id: number;
  adjustment_type: "ADJUSTMENT_IN" | "ADJUSTMENT_OUT";
  quantity: number;
  notes: string;
}

export interface UpdateProductPayload {
  name: string;
  category: string;
  min_stock_alert: number;
  unit_prices: Array<{ unit_id: number; price: number }>;
}

export interface Supplier {
  id: number;
  code: string;
  name: string;
  contact_person?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface SupplierInput {
  code: string;
  name: string;
  contact_person?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}

/** Data master sederhana: kategori obat & satuan kemasan */
export interface MasterItem {
  id: number;
  name: string;
  description?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface MasterItemInput {
  name: string;
  description?: string;
}

export interface AddProductUnitPayload {
  unit_name: string;
  conversion_factor: number;
  price: number;
}
