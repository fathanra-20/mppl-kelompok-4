import { supabase, isSupabaseConfigured } from "./supabase";
import type {
  Product,
  CheckoutPayload,
  AppUser,
  UserRole,
  TransactionRecord,
  TransactionItemRecord,
  StockMutationRecord,
  CreateProductPayload,
  AddBatchPayload,
  AdjustStockPayload,
  UpdateProductPayload,
  Supplier,
  SupplierInput,
  MasterItem,
  MasterItemInput,
  AddProductUnitPayload,
} from "./types";

/**
 * Tanggal kedaluwarsa data contoh dihitung relatif dari hari ini (YYYY-MM-DD)
 * agar status FEFO (kritis / waspada / aman) selalu relevan saat demo.
 */
function daysFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Realistic baseline seed data for Indonesian Pharmacy
const INITIAL_PRODUCTS: Product[] = [
  {
    id: 1,
    sku: "MED-001",
    name: "Paracetamol 500mg",
    category: "Analgesik & Antipiretik",
    base_unit: "TABLET",
    min_stock_alert: 50,
    units: [
      { id: 1, product_id: 1, unit_name: "TABLET", conversion_factor: 1, price: 1000, is_base_unit: true },
      { id: 2, product_id: 1, unit_name: "STRIP", conversion_factor: 10, price: 9500, is_base_unit: false },
      { id: 3, product_id: 1, unit_name: "BOX", conversion_factor: 100, price: 90000, is_base_unit: false },
    ],
    batches: [
      { id: 1, product_id: 1, batch_number: "B-PCT-202610-01", expiry_date: daysFromToday(10), stock_base_unit: 45 },
      { id: 2, product_id: 1, batch_number: "B-PCT-202701-02", expiry_date: daysFromToday(210), stock_base_unit: 180 },
    ],
    total_stock_base: 225,
  },
  {
    id: 2,
    sku: "MED-002",
    name: "Amoxicillin 500mg",
    category: "Antibiotik",
    base_unit: "TABLET",
    min_stock_alert: 50,
    units: [
      { id: 4, product_id: 2, unit_name: "TABLET", conversion_factor: 1, price: 1500, is_base_unit: true },
      { id: 5, product_id: 2, unit_name: "STRIP", conversion_factor: 10, price: 14000, is_base_unit: false },
      { id: 6, product_id: 2, unit_name: "BOX", conversion_factor: 100, price: 130000, is_base_unit: false },
    ],
    batches: [
      { id: 3, product_id: 2, batch_number: "B-AMX-202611-01", expiry_date: daysFromToday(45), stock_base_unit: 30 },
      { id: 4, product_id: 2, batch_number: "B-AMX-202703-02", expiry_date: daysFromToday(270), stock_base_unit: 250 },
    ],
    total_stock_base: 280,
  },
  {
    id: 3,
    sku: "MED-003",
    name: "Ambroxol 30mg",
    category: "Batuk & Flu",
    base_unit: "TABLET",
    min_stock_alert: 30,
    units: [
      { id: 7, product_id: 3, unit_name: "TABLET", conversion_factor: 1, price: 800, is_base_unit: true },
      { id: 8, product_id: 3, unit_name: "STRIP", conversion_factor: 10, price: 7500, is_base_unit: false },
      { id: 9, product_id: 3, unit_name: "BOX", conversion_factor: 100, price: 70000, is_base_unit: false },
    ],
    batches: [
      { id: 5, product_id: 3, batch_number: "B-AMB-202612-01", expiry_date: daysFromToday(120), stock_base_unit: 90 },
      { id: 6, product_id: 3, batch_number: "B-AMB-202705-02", expiry_date: daysFromToday(330), stock_base_unit: 200 },
    ],
    total_stock_base: 290,
  },
  {
    id: 4,
    sku: "MED-004",
    name: "CTM 4mg",
    category: "Antihistamin",
    base_unit: "TABLET",
    min_stock_alert: 100,
    units: [
      { id: 10, product_id: 4, unit_name: "TABLET", conversion_factor: 1, price: 300, is_base_unit: true },
      { id: 11, product_id: 4, unit_name: "BOTOL", conversion_factor: 1000, price: 250000, is_base_unit: false },
    ],
    batches: [
      { id: 7, product_id: 4, batch_number: "B-CTM-202706-01", expiry_date: daysFromToday(365), stock_base_unit: 850 },
    ],
    total_stock_base: 850,
  },
  {
    id: 5,
    sku: "MED-005",
    name: "Cetirizine 10mg",
    category: "Antihistamin",
    base_unit: "TABLET",
    min_stock_alert: 30,
    units: [
      { id: 12, product_id: 5, unit_name: "TABLET", conversion_factor: 1, price: 1800, is_base_unit: true },
      { id: 13, product_id: 5, unit_name: "STRIP", conversion_factor: 10, price: 17000, is_base_unit: false },
    ],
    batches: [
      { id: 8, product_id: 5, batch_number: "B-CET-202610-15", expiry_date: daysFromToday(20), stock_base_unit: 20 },
      { id: 9, product_id: 5, batch_number: "B-CET-202704-01", expiry_date: daysFromToday(300), stock_base_unit: 120 },
    ],
    total_stock_base: 140,
  },
  {
    id: 6,
    sku: "MED-006",
    name: "Vitamin C 500mg",
    category: "Vitamin & Suplemen",
    base_unit: "TABLET",
    min_stock_alert: 50,
    units: [
      { id: 14, product_id: 6, unit_name: "TABLET", conversion_factor: 1, price: 1200, is_base_unit: true },
      { id: 15, product_id: 6, unit_name: "STRIP", conversion_factor: 10, price: 11000, is_base_unit: false },
      { id: 16, product_id: 6, unit_name: "BOX", conversion_factor: 100, price: 105000, is_base_unit: false },
    ],
    batches: [
      { id: 10, product_id: 6, batch_number: "B-VTC-202708-01", expiry_date: daysFromToday(420), stock_base_unit: 300 },
    ],
    total_stock_base: 300,
  },
];

const INITIAL_USERS: AppUser[] = [
  {
    id: 1,
    full_name: "dr. Hendra Wijaya",
    email: "admin@sima.id",
    password_hash: "admin123",
    role: "ADMIN",
    shift: "Full Day",
    is_active: true,
    created_at: "2026-10-01T08:00:00.000Z",
  },
  {
    id: 2,
    full_name: "apt. Rina Kusuma",
    email: "apoteker@sima.id",
    password_hash: "apoteker123",
    role: "APOTEKER",
    shift: "Shift Pagi",
    is_active: true,
    created_at: "2026-10-01T08:05:00.000Z",
  },
  {
    id: 3,
    full_name: "Budi Santoso",
    email: "kasir@sima.id",
    password_hash: "kasir123",
    role: "KASIR",
    shift: "Shift Siang",
    is_active: true,
    created_at: "2026-10-01T08:10:00.000Z",
  },
];

const INITIAL_SUPPLIERS: Supplier[] = [
  {
    id: 1,
    code: "SUP-001",
    name: "PT Sehat Sentosa Farma",
    contact_person: "Andi Pratama",
    phone: "022-7201234",
    email: "order@sehatsentosa.co.id",
    address: "Jl. Soekarno-Hatta No. 120, Bandung",
    notes: "PBF obat bebas & antibiotik, pengiriman Senin & Kamis",
    is_active: true,
    created_at: "2026-10-01T08:00:00.000Z",
  },
  {
    id: 2,
    code: "SUP-002",
    name: "CV Medika Nusantara",
    contact_person: "Siti Rahmawati",
    phone: "0812-2345-6789",
    email: "sales@medikanusantara.id",
    address: "Jl. Cibaduyut Raya No. 45, Bandung",
    notes: "Distributor vitamin & suplemen",
    is_active: true,
    created_at: "2026-10-01T08:00:00.000Z",
  },
  {
    id: 3,
    code: "SUP-003",
    name: "PT Prima Husada Distribusi",
    contact_person: "Rudi Hartono",
    phone: "022-6034567",
    email: null,
    address: "Jl. Kopo No. 300, Bandung",
    notes: null,
    is_active: true,
    created_at: "2026-10-01T08:00:00.000Z",
  },
];

const INITIAL_TRANSACTIONS: TransactionRecord[] = [
  {
    id: 1,
    invoice_number: "INV-20261206-1024",
    customer_name: "Ibu Siti Aminah",
    cashier_name: "Budi Santoso",
    total_amount: 30000,
    payment_method: "TUNAI",
    cash_received: 50000,
    change_amount: 20000,
    status: "COMPLETED",
    created_at: "2026-12-06T09:15:00.000Z",
    items: [
      {
        id: 1,
        transaction_id: 1,
        item_type: "STANDARD",
        product_id: 1,
        item_name: "Paracetamol 500mg",
        unit_name: "STRIP",
        quantity: 2,
        unit_price: 9500,
        subtotal: 19000,
      },
      {
        id: 2,
        transaction_id: 1,
        item_type: "STANDARD",
        product_id: 6,
        item_name: "Vitamin C 500mg",
        unit_name: "STRIP",
        quantity: 1,
        unit_price: 11000,
        subtotal: 11000,
      },
    ],
  },
  {
    id: 2,
    invoice_number: "INV-20261206-2145",
    customer_name: "Tn. Ahmad Fauzi",
    cashier_name: "apt. Rina Kusuma",
    total_amount: 45000,
    payment_method: "QRIS",
    cash_received: 45000,
    change_amount: 0,
    status: "COMPLETED",
    created_at: "2026-12-06T14:30:00.000Z",
    items: [
      {
        id: 3,
        transaction_id: 2,
        item_type: "RACIKAN",
        product_id: null,
        item_name: "Puyer Batuk Pilek Anak",
        unit_name: "BUNGKUS",
        quantity: 10,
        unit_price: 4500,
        subtotal: 45000,
        ingredients: [
          {
            id: 1,
            product_id: 1,
            product_name: "Paracetamol 500mg",
            unit_name: "TABLET",
            quantity: 5,
            quantity_base_unit: 5,
          },
          {
            id: 2,
            product_id: 3,
            product_name: "Ambroxol 30mg",
            unit_name: "TABLET",
            quantity: 5,
            quantity_base_unit: 5,
          },
          {
            id: 3,
            product_id: 4,
            product_name: "CTM 4mg",
            unit_name: "TABLET",
            quantity: 3,
            quantity_base_unit: 3,
          },
        ],
      },
    ],
  },
  {
    id: 3,
    invoice_number: "INV-20261207-0830",
    customer_name: "Ny. Dewi Lestari",
    cashier_name: "Budi Santoso",
    total_amount: 164000,
    payment_method: "TRANSFER",
    cash_received: 164000,
    change_amount: 0,
    status: "COMPLETED",
    created_at: "2026-12-07T02:30:00.000Z",
    items: [
      {
        id: 4,
        transaction_id: 3,
        item_type: "STANDARD",
        product_id: 2,
        item_name: "Amoxicillin 500mg",
        unit_name: "BOX",
        quantity: 1,
        unit_price: 130000,
        subtotal: 130000,
      },
      {
        id: 5,
        transaction_id: 3,
        item_type: "STANDARD",
        product_id: 5,
        item_name: "Cetirizine 10mg",
        unit_name: "STRIP",
        quantity: 2,
        unit_price: 17000,
        subtotal: 34000,
      },
    ],
  },
  {
    id: 4,
    invoice_number: "INV-20261207-1115",
    customer_name: "Umum / Walk-in",
    cashier_name: "dr. Hendra Wijaya",
    total_amount: 22500,
    payment_method: "TUNAI",
    cash_received: 25000,
    change_amount: 2500,
    status: "COMPLETED",
    created_at: "2026-12-07T04:15:00.000Z",
    items: [
      {
        id: 6,
        transaction_id: 4,
        item_type: "STANDARD",
        product_id: 3,
        item_name: "Ambroxol 30mg",
        unit_name: "STRIP",
        quantity: 3,
        unit_price: 7500,
        subtotal: 22500,
      },
    ],
  },
];

const INITIAL_MUTATIONS: StockMutationRecord[] = [
  {
    id: 1,
    product_id: 1,
    product_name: "Paracetamol 500mg",
    product_sku: "MED-001",
    batch_id: 2,
    batch_number: "B-PCT-202701-02",
    mutation_type: "PURCHASE_RECEIPT",
    quantity_delta: 180,
    stock_before: 0,
    stock_after: 180,
    reference_table: "product_batches",
    reference_id: 2,
    notes: "Penerimaan stok batch PBF Kimia Farma",
    created_at: "2026-12-05T08:00:00.000Z",
  },
  {
    id: 2,
    product_id: 1,
    product_name: "Paracetamol 500mg",
    product_sku: "MED-001",
    batch_id: 2,
    batch_number: "B-PCT-202701-02",
    mutation_type: "SALE",
    quantity_delta: -20,
    stock_before: 200,
    stock_after: 180,
    reference_table: "transactions",
    reference_id: 1,
    notes: "Invoice: INV-20261206-1024",
    created_at: "2026-12-06T09:15:00.000Z",
  },
  {
    id: 3,
    product_id: 3,
    product_name: "Ambroxol 30mg",
    product_sku: "MED-003",
    batch_id: 5,
    batch_number: "B-AMB-202612-01",
    mutation_type: "SALE_RACIKAN",
    quantity_delta: -5,
    stock_before: 95,
    stock_after: 90,
    reference_table: "transactions",
    reference_id: 2,
    notes: "Racikan: Puyer Batuk Pilek Anak",
    created_at: "2026-12-06T14:30:00.000Z",
  },
  {
    id: 4,
    product_id: 5,
    product_name: "Cetirizine 10mg",
    product_sku: "MED-005",
    batch_id: 8,
    batch_number: "B-CET-202610-15",
    mutation_type: "ADJUSTMENT_OUT",
    quantity_delta: -5,
    stock_before: 25,
    stock_after: 20,
    reference_table: "product_batches",
    reference_id: 8,
    notes: "Karantina / audit batch kedaluwarsa",
    created_at: "2026-12-07T01:00:00.000Z",
  },
  {
    id: 5,
    product_id: 2,
    product_name: "Amoxicillin 500mg",
    product_sku: "MED-002",
    batch_id: 4,
    batch_number: "B-AMX-202703-02",
    mutation_type: "PURCHASE_RECEIPT",
    quantity_delta: 250,
    stock_before: 0,
    stock_after: 250,
    reference_table: "product_batches",
    reference_id: 4,
    notes: "Restok rutin PBF Enseval",
    created_at: "2026-12-07T02:00:00.000Z",
  },
];

// ============================================================================
// UNIFIED LOCAL STORE (Synced with localStorage, SSR-safe)
// ============================================================================
const STORAGE_KEYS = {
  PRODUCTS: "sima_store_products",
  USERS: "sima_store_users",
  TRANSACTIONS: "sima_store_transactions",
  MUTATIONS: "sima_store_mutations",
  AUTH_USER: "sima_auth_user",
  SUPPLIERS: "sima_store_suppliers",
  CATEGORIES: "sima_store_categories",
  UNITS: "sima_store_units",
} as const;

let localProducts: Product[] = JSON.parse(JSON.stringify(INITIAL_PRODUCTS));
let localUsers: AppUser[] = JSON.parse(JSON.stringify(INITIAL_USERS));
let localTransactions: TransactionRecord[] = JSON.parse(JSON.stringify(INITIAL_TRANSACTIONS));
let localMutations: StockMutationRecord[] = JSON.parse(JSON.stringify(INITIAL_MUTATIONS));

function cloneData<T>(data: T): T {
  return JSON.parse(JSON.stringify(data));
}

function readLocalStore<T>(key: string, memoryFallback: T, seedData: T): T {
  if (typeof window === "undefined") {
    return cloneData(memoryFallback);
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as T;
      return parsed;
    }
    const seeded = cloneData(seedData);
    window.localStorage.setItem(key, JSON.stringify(seeded));
    return seeded;
  } catch {
    return cloneData(memoryFallback);
  }
}

function writeLocalStore<T>(key: string, data: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch (err) {
    console.warn(`Gagal menyimpan ke localStorage (${key}):`, err);
  }
}

function getLocalProducts(): Product[] {
  const list = readLocalStore<Product[]>(STORAGE_KEYS.PRODUCTS, localProducts, INITIAL_PRODUCTS);
  localProducts = list.map((p) => {
    const sortedBatches = [...(p.batches || [])].sort(
      (a, b) => new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime() || a.id - b.id
    );
    const totalStock = sortedBatches.reduce((sum, b) => sum + (b.stock_base_unit || 0), 0);
    return {
      ...p,
      batches: sortedBatches,
      total_stock_base: totalStock,
    };
  });
  return cloneData(localProducts);
}

function saveLocalProducts(products: Product[]): void {
  localProducts = products.map((p) => {
    const sortedBatches = [...(p.batches || [])].sort(
      (a, b) => new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime() || a.id - b.id
    );
    const totalStock = sortedBatches.reduce((sum, b) => sum + (b.stock_base_unit || 0), 0);
    return {
      ...p,
      batches: sortedBatches,
      total_stock_base: totalStock,
    };
  });
  writeLocalStore(STORAGE_KEYS.PRODUCTS, localProducts);
}

function getLocalUsers(): AppUser[] {
  localUsers = readLocalStore<AppUser[]>(STORAGE_KEYS.USERS, localUsers, INITIAL_USERS);
  return cloneData(localUsers);
}

function saveLocalUsers(users: AppUser[]): void {
  localUsers = cloneData(users);
  writeLocalStore(STORAGE_KEYS.USERS, localUsers);
}

function getLocalTransactions(): TransactionRecord[] {
  localTransactions = readLocalStore<TransactionRecord[]>(
    STORAGE_KEYS.TRANSACTIONS,
    localTransactions,
    INITIAL_TRANSACTIONS
  );
  return cloneData(
    [...localTransactions].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
  );
}

function saveLocalTransactions(transactions: TransactionRecord[]): void {
  localTransactions = cloneData(transactions);
  writeLocalStore(STORAGE_KEYS.TRANSACTIONS, localTransactions);
}

function getLocalMutations(): StockMutationRecord[] {
  localMutations = readLocalStore<StockMutationRecord[]>(
    STORAGE_KEYS.MUTATIONS,
    localMutations,
    INITIAL_MUTATIONS
  );
  return cloneData(
    [...localMutations].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
  );
}

function saveLocalMutations(mutations: StockMutationRecord[]): void {
  localMutations = cloneData(mutations);
  writeLocalStore(STORAGE_KEYS.MUTATIONS, localMutations);
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getActiveCashierNameFromSession(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.AUTH_USER);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppUser>;
    return parsed.full_name || null;
  } catch {
    return null;
  }
}

function isMissingTableOrColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code || "";
  const msg = (error.message || "").toLowerCase();
  return (
    code === "42P01" ||
    code === "42703" ||
    code === "PGRST205" ||
    code === "PGRST204" ||
    msg.includes("does not exist") ||
    msg.includes("schema cache") ||
    msg.includes("could not find the table")
  );
}

function nextNumericId(items: Array<{ id: number }>): number {
  return items.reduce((max, item) => (item.id > max ? item.id : max), 0) + 1;
}

/**
 * Fetch all products with their units and batches (sorted by FEFO: expiry_date ASC)
 */
export async function getProducts(): Promise<Product[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("products")
      .select(`
        id, sku, name, category, base_unit, min_stock_alert,
        units:product_units(id, product_id, unit_name, conversion_factor, price, is_base_unit),
        batches:product_batches(id, product_id, batch_number, expiry_date, stock_base_unit)
      `)
      .eq("is_active", true)
      .order("name", { ascending: true });

    if (error) {
      console.warn("Supabase fetch failed, falling back to local dataset:", error.message);
      return getLocalProducts();
    }

    return (data || []).map((p: any) => {
      const sortedBatches = (p.batches || []).sort(
        (a: any, b: any) => new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime()
      );
      const totalStock = sortedBatches.reduce((acc: number, b: any) => acc + (b.stock_base_unit || 0), 0);
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        base_unit: p.base_unit,
        min_stock_alert: p.min_stock_alert,
        units: p.units || [],
        batches: sortedBatches,
        total_stock_base: totalStock,
      };
    });
  }

  // Local unified store (produk yang diarsipkan tidak ditampilkan)
  return getLocalProducts().filter((p) => p.is_active !== false);
}

/**
 * Execute checkout: runs Supabase RPC 'checkout_sale' or atomic local FEFO deduction
 */
export async function processCheckout(payload: CheckoutPayload): Promise<{ success: boolean; invoice_number: string }> {
  if (payload.items.length === 0) {
    throw new Error("Keranjang belanja kosong.");
  }

  if (
    payload.payment_method === "TUNAI" &&
    payload.cash_received < payload.total_amount
  ) {
    throw new Error("Uang tunai diterima kurang dari total tagihan.");
  }

  const activeCashierName = getActiveCashierNameFromSession();

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc("checkout_sale", {
      payload: {
        invoice_number: payload.invoice_number,
        customer_name: payload.customer_name,
        cashier_name: activeCashierName,
        payment_method: payload.payment_method,
        cash_received: payload.cash_received,
        change_amount: payload.change_amount,
        total_amount: payload.total_amount,
        items: payload.items.map((item) => ({
          item_type: item.item_type,
          product_id: item.product_id || null,
          item_name: item.item_name,
          unit_name: item.unit_name,
          quantity: item.quantity,
          unit_price: item.unit_price,
          ingredients: (item.ingredients || []).map((ing) => ({
            product_id: ing.product_id,
            unit_name: ing.unit_name,
            quantity: ing.quantity,
          })),
        })),
      },
    });

    if (error) {
      throw new Error(error.message);
    }
    return { success: true, invoice_number: data?.invoice_number || payload.invoice_number };
  }

  // Local atomic FEFO deduction logic (strict expiry check + full rollback on failure)
  const workingProducts = getLocalProducts();
  const existingTransactions = getLocalTransactions();
  const existingMutations = getLocalMutations();
  const todayStr = getTodayDateString();
  const nowIso = new Date().toISOString();
  const newTxId = nextNumericId(existingTransactions);

  let nextItemId =
    existingTransactions.reduce((max, tx) => {
      const txMax = (tx.items || []).reduce((m, it) => (it.id > m ? it.id : m), 0);
      return txMax > max ? txMax : max;
    }, 0) + 1;
  let nextMutationId = nextNumericId(existingMutations);

  const txItems: TransactionItemRecord[] = [];
  const pendingMutations: StockMutationRecord[] = [];

  for (const item of payload.items) {
    const currentItemId = nextItemId++;
    const txItem: TransactionItemRecord = {
      id: currentItemId,
      transaction_id: newTxId,
      item_type: item.item_type,
      product_id: item.product_id ?? null,
      item_name: item.item_name,
      unit_name: item.unit_name,
      quantity: item.quantity,
      unit_price: item.unit_price,
      subtotal: item.subtotal,
    };

    if (item.item_type === "STANDARD" && item.product_id) {
      const prod = workingProducts.find((p) => p.id === item.product_id);
      if (!prod) throw new Error(`Produk ID ${item.product_id} tidak ditemukan.`);
      const unit = prod.units.find((u) => u.unit_name.toUpperCase() === item.unit_name.toUpperCase());
      const factor = unit ? unit.conversion_factor : 1;
      let remaining = item.quantity * factor;

      // Sort batches FEFO (earliest expiry first)
      prod.batches.sort(
        (a, b) => new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime() || a.id - b.id
      );

      for (const batch of prod.batches) {
        if (remaining <= 0) break;
        if (batch.stock_base_unit <= 0) continue;
        // Skip expired batches (expiry_date < today)
        if (batch.expiry_date < todayStr) continue;

        const stockBefore = batch.stock_base_unit;
        const deduct = Math.min(remaining, stockBefore);
        batch.stock_base_unit = stockBefore - deduct;
        remaining -= deduct;

        pendingMutations.push({
          id: nextMutationId++,
          product_id: prod.id,
          product_name: prod.name,
          product_sku: prod.sku,
          batch_id: batch.id,
          batch_number: batch.batch_number,
          mutation_type: "SALE",
          quantity_delta: -deduct,
          stock_before: stockBefore,
          stock_after: batch.stock_base_unit,
          reference_table: "transactions",
          reference_id: newTxId,
          notes: `Invoice: ${payload.invoice_number}`,
          created_at: nowIso,
        });
      }

      if (remaining > 0) {
        throw new Error(
          `Stok layak jual (belum kedaluwarsa) tidak mencukupi untuk ${item.item_name}`
        );
      }

      prod.total_stock_base = prod.batches.reduce((sum, b) => sum + b.stock_base_unit, 0);
    } else if (item.item_type === "RACIKAN" && item.ingredients) {
      txItem.ingredients = item.ingredients.map((ing, idx) => ({
        id: idx + 1,
        product_id: ing.product_id,
        product_name: ing.product_name,
        unit_name: ing.unit_name,
        quantity: ing.quantity,
        quantity_base_unit: ing.base_units,
      }));

      for (const ing of item.ingredients) {
        const prod = workingProducts.find((p) => p.id === ing.product_id);
        if (!prod) throw new Error(`Bahan baku ${ing.product_name} tidak ditemukan.`);
        let remaining = ing.base_units;

        prod.batches.sort(
          (a, b) => new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime() || a.id - b.id
        );

        for (const batch of prod.batches) {
          if (remaining <= 0) break;
          if (batch.stock_base_unit <= 0) continue;
          // Skip expired batches (expiry_date < today)
          if (batch.expiry_date < todayStr) continue;

          const stockBefore = batch.stock_base_unit;
          const deduct = Math.min(remaining, stockBefore);
          batch.stock_base_unit = stockBefore - deduct;
          remaining -= deduct;

          pendingMutations.push({
            id: nextMutationId++,
            product_id: prod.id,
            product_name: prod.name,
            product_sku: prod.sku,
            batch_id: batch.id,
            batch_number: batch.batch_number,
            mutation_type: "SALE_RACIKAN",
            quantity_delta: -deduct,
            stock_before: stockBefore,
            stock_after: batch.stock_base_unit,
            reference_table: "transactions",
            reference_id: newTxId,
            notes: `Racikan: ${item.item_name} (${payload.invoice_number})`,
            created_at: nowIso,
          });
        }

        if (remaining > 0) {
          throw new Error(
            `Bahan racikan '${ing.product_name}' (stok layak jual) tidak mencukupi.`
          );
        }

        prod.total_stock_base = prod.batches.reduce((sum, b) => sum + b.stock_base_unit, 0);
      }
    }

    txItems.push(txItem);
  }

  // Atomic commit: only persisted when ALL items & ingredients succeed
  const newTransaction: TransactionRecord = {
    id: newTxId,
    invoice_number: payload.invoice_number,
    customer_name: payload.customer_name || "Umum / Walk-in",
    cashier_name: activeCashierName || "Apoteker / Kasir",
    total_amount: payload.total_amount,
    payment_method: payload.payment_method,
    cash_received: payload.cash_received,
    change_amount: payload.change_amount,
    status: "COMPLETED",
    created_at: nowIso,
    items: txItems,
  };

  saveLocalProducts(workingProducts);
  saveLocalTransactions([newTransaction, ...existingTransactions]);
  saveLocalMutations([...pendingMutations, ...existingMutations]);

  return { success: true, invoice_number: payload.invoice_number };
}

// ============================================================================
// V2 EXTENSIONS: AUTH, STAFF MANAGEMENT, TRANSACTIONS, MUTATIONS & INVENTORY
// ============================================================================

export async function authenticateUser(email: string, password: string): Promise<AppUser> {
  const normalizedEmail = email.trim().toLowerCase();
  const users = await getUsers();
  const matched = users.find((u) => u.email.toLowerCase() === normalizedEmail);

  if (!matched || matched.password_hash !== password) {
    throw new Error("Email atau kata sandi tidak valid.");
  }

  if (!matched.is_active) {
    throw new Error("Akun Anda sedang dinonaktifkan. Hubungi Admin.");
  }

  return matched;
}

export async function getUsers(): Promise<AppUser[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("app_users")
      .select("id, full_name, email, password_hash, role, shift, is_active, created_at")
      .order("id", { ascending: true });

    if (error) {
      if (isMissingTableOrColumnError(error)) {
        console.warn("Tabel app_users belum dimigrasi, menggunakan data lokal:", error.message);
        return getLocalUsers();
      }
      console.warn("Gagal mengambil data pengguna Supabase, fallback lokal:", error.message);
      return getLocalUsers();
    }

    return (data || []) as AppUser[];
  }

  return getLocalUsers();
}

export async function createUser(payload: {
  full_name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  shift: string;
}): Promise<AppUser> {
  const normalizedEmail = payload.email.trim().toLowerCase();
  if (!payload.full_name.trim() || !normalizedEmail || !payload.password_hash.trim()) {
    throw new Error("Nama lengkap, email, dan kata sandi wajib diisi.");
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("app_users")
      .insert({
        full_name: payload.full_name.trim(),
        email: normalizedEmail,
        password_hash: payload.password_hash,
        role: payload.role,
        shift: payload.shift.trim() || "Shift Pagi",
        is_active: true,
      })
      .select("id, full_name, email, password_hash, role, shift, is_active, created_at")
      .single();

    if (!error && data) {
      return data as AppUser;
    }

    if (error && !isMissingTableOrColumnError(error)) {
      if (error.code === "23505" || error.message.toLowerCase().includes("duplicate")) {
        throw new Error(`Email ${normalizedEmail} sudah terdaftar.`);
      }
      throw new Error(error.message);
    }
  }

  const users = getLocalUsers();
  if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    throw new Error(`Email ${normalizedEmail} sudah terdaftar.`);
  }

  const newUser: AppUser = {
    id: nextNumericId(users),
    full_name: payload.full_name.trim(),
    email: normalizedEmail,
    password_hash: payload.password_hash,
    role: payload.role,
    shift: payload.shift.trim() || "Shift Pagi",
    is_active: true,
    created_at: new Date().toISOString(),
  };

  saveLocalUsers([...users, newUser]);
  return newUser;
}

export async function updateUser(
  id: number,
  payload: {
    full_name?: string;
    role?: UserRole;
    shift?: string;
    password_hash?: string;
  }
): Promise<AppUser> {
  const updates: Record<string, string> = {};
  if (payload.full_name !== undefined && payload.full_name.trim()) {
    updates.full_name = payload.full_name.trim();
  }
  if (payload.role !== undefined) {
    updates.role = payload.role;
  }
  if (payload.shift !== undefined && payload.shift.trim()) {
    updates.shift = payload.shift.trim();
  }
  if (payload.password_hash !== undefined && payload.password_hash.trim()) {
    updates.password_hash = payload.password_hash;
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("app_users")
      .update(updates)
      .eq("id", id)
      .select("id, full_name, email, password_hash, role, shift, is_active, created_at")
      .single();

    if (!error && data) {
      return data as AppUser;
    }

    if (error && !isMissingTableOrColumnError(error)) {
      throw new Error(error.message);
    }
  }

  const users = getLocalUsers();
  const idx = users.findIndex((u) => u.id === id);
  if (idx === -1) {
    throw new Error("Staf tidak ditemukan.");
  }

  const updated: AppUser = {
    ...users[idx],
    ...updates,
    role: (updates.role as UserRole) || users[idx].role,
  };
  users[idx] = updated;
  saveLocalUsers(users);
  return updated;
}

export async function toggleUserStatus(id: number, is_active: boolean): Promise<AppUser> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("app_users")
      .update({ is_active })
      .eq("id", id)
      .select("id, full_name, email, password_hash, role, shift, is_active, created_at")
      .single();

    if (!error && data) {
      return data as AppUser;
    }

    if (error && !isMissingTableOrColumnError(error)) {
      throw new Error(error.message);
    }
  }

  const users = getLocalUsers();
  const idx = users.findIndex((u) => u.id === id);
  if (idx === -1) {
    throw new Error("Staf tidak ditemukan.");
  }

  users[idx] = { ...users[idx], is_active };
  saveLocalUsers(users);
  return users[idx];
}

export async function getTransactions(): Promise<TransactionRecord[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("transactions")
      .select(`
        id, invoice_number, customer_name, cashier_name, total_amount, payment_method,
        cash_received, change_amount, status, notes, created_at,
        items:transaction_items(
          id, transaction_id, item_type, product_id, item_name, unit_name, quantity, unit_price, subtotal,
          ingredients:racikan_ingredients(
            id, product_id, unit_name, quantity, quantity_base_unit,
            product:products(name)
          )
        )
      `)
      .order("created_at", { ascending: false });

    if (!error && data) {
      return (data as any[]).map((tx) => ({
        id: tx.id,
        invoice_number: tx.invoice_number,
        customer_name: tx.customer_name || "Umum / Walk-in",
        cashier_name: tx.cashier_name || null,
        total_amount: Number(tx.total_amount || 0),
        payment_method: tx.payment_method,
        cash_received: Number(tx.cash_received || 0),
        change_amount: Number(tx.change_amount || 0),
        status: tx.status || "COMPLETED",
        notes: tx.notes || null,
        created_at: tx.created_at,
        items: (tx.items || []).map((item: any) => ({
          id: item.id,
          transaction_id: item.transaction_id,
          item_type: item.item_type,
          product_id: item.product_id,
          item_name: item.item_name,
          unit_name: item.unit_name,
          quantity: item.quantity,
          unit_price: Number(item.unit_price || 0),
          subtotal: Number(item.subtotal || 0),
          ingredients: (item.ingredients || []).map((ing: any) => ({
            id: ing.id,
            product_id: ing.product_id,
            product_name: ing.product?.name || `Produk #${ing.product_id}`,
            unit_name: ing.unit_name,
            quantity: ing.quantity,
            quantity_base_unit: ing.quantity_base_unit,
          })),
        })),
      }));
    }

    // Retry without cashier_name if migration_v2 hasn't been executed yet
    if (error && isMissingTableOrColumnError(error)) {
      const retry = await supabase
        .from("transactions")
        .select(`
          id, invoice_number, customer_name, total_amount, payment_method,
          cash_received, change_amount, status, notes, created_at,
          items:transaction_items(
            id, transaction_id, item_type, product_id, item_name, unit_name, quantity, unit_price, subtotal,
            ingredients:racikan_ingredients(
              id, product_id, unit_name, quantity, quantity_base_unit,
              product:products(name)
            )
          )
        `)
        .order("created_at", { ascending: false });

      if (!retry.error && retry.data) {
        return (retry.data as any[]).map((tx) => ({
          id: tx.id,
          invoice_number: tx.invoice_number,
          customer_name: tx.customer_name || "Umum / Walk-in",
          cashier_name: null,
          total_amount: Number(tx.total_amount || 0),
          payment_method: tx.payment_method,
          cash_received: Number(tx.cash_received || 0),
          change_amount: Number(tx.change_amount || 0),
          status: tx.status || "COMPLETED",
          notes: tx.notes || null,
          created_at: tx.created_at,
          items: (tx.items || []).map((item: any) => ({
            id: item.id,
            transaction_id: item.transaction_id,
            item_type: item.item_type,
            product_id: item.product_id,
            item_name: item.item_name,
            unit_name: item.unit_name,
            quantity: item.quantity,
            unit_price: Number(item.unit_price || 0),
            subtotal: Number(item.subtotal || 0),
            ingredients: (item.ingredients || []).map((ing: any) => ({
              id: ing.id,
              product_id: ing.product_id,
              product_name: ing.product?.name || `Produk #${ing.product_id}`,
              unit_name: ing.unit_name,
              quantity: ing.quantity,
              quantity_base_unit: ing.quantity_base_unit,
            })),
          })),
        }));
      }
    }

    if (error) {
      console.warn("Gagal mengambil transaksi Supabase, fallback lokal:", error.message);
      return getLocalTransactions();
    }
  }

  return getLocalTransactions();
}

export async function getStockMutations(): Promise<StockMutationRecord[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("stock_mutations")
      .select(`
        id, product_id, batch_id, mutation_type, quantity_delta,
        stock_before, stock_after, reference_table, reference_id, notes, created_at,
        product:products(name, sku),
        batch:product_batches(batch_number)
      `)
      .order("created_at", { ascending: false });

    if (!error && data) {
      return (data as any[]).map((m) => ({
        id: m.id,
        product_id: m.product_id,
        product_name: m.product?.name || `Produk #${m.product_id}`,
        product_sku: m.product?.sku || "-",
        batch_id: m.batch_id,
        batch_number: m.batch?.batch_number || `Batch #${m.batch_id}`,
        mutation_type: m.mutation_type,
        quantity_delta: m.quantity_delta,
        stock_before: m.stock_before,
        stock_after: m.stock_after,
        reference_table: m.reference_table,
        reference_id: m.reference_id,
        notes: m.notes,
        created_at: m.created_at,
      }));
    }

    if (error) {
      console.warn("Gagal mengambil mutasi stok Supabase, fallback lokal:", error.message);
      return getLocalMutations();
    }
  }

  return getLocalMutations();
}

export async function createProductWithUnits(payload: CreateProductPayload): Promise<Product> {
  const cleanSku = payload.sku.trim().toUpperCase();
  const cleanName = payload.name.trim();
  const cleanCategory = payload.category.trim() || "Obat Bebas";
  const cleanBaseUnit = payload.base_unit.trim().toUpperCase();

  if (!cleanSku || !cleanName || !cleanBaseUnit) {
    throw new Error("SKU, nama obat, dan satuan dasar wajib diisi.");
  }
  if (!payload.units || payload.units.length === 0) {
    throw new Error("Minimal satu konfigurasi satuan harga wajib diisi.");
  }

  const normalizedUnits = payload.units.map((u) => ({
    unit_name: u.unit_name.trim().toUpperCase(),
    conversion_factor: Math.max(1, Number(u.conversion_factor) || 1),
    price: Math.max(0, Number(u.price) || 0),
    is_base_unit: Boolean(u.is_base_unit),
  }));

  if (isSupabaseConfigured && supabase) {
    const { data: prodData, error: prodErr } = await supabase
      .from("products")
      .insert({
        sku: cleanSku,
        name: cleanName,
        category: cleanCategory,
        base_unit: cleanBaseUnit,
        min_stock_alert: Math.max(0, Number(payload.min_stock_alert) || 20),
        is_active: true,
      })
      .select("id, sku, name, category, base_unit, min_stock_alert")
      .single();

    if (prodErr) {
      if (prodErr.code === "23505") {
        throw new Error(`SKU ${cleanSku} sudah digunakan.`);
      }
      if (!isMissingTableOrColumnError(prodErr)) {
        throw new Error(prodErr.message);
      }
    }

    if (prodData) {
      const { data: unitsData, error: unitErr } = await supabase
        .from("product_units")
        .insert(
          normalizedUnits.map((u) => ({
            product_id: prodData.id,
            unit_name: u.unit_name,
            conversion_factor: u.conversion_factor,
            price: u.price,
            is_base_unit: u.is_base_unit,
          }))
        )
        .select("id, product_id, unit_name, conversion_factor, price, is_base_unit");

      if (unitErr) {
        throw new Error(unitErr.message);
      }

      const batches: Product["batches"] = [];
      if (
        payload.initial_batch &&
        payload.initial_batch.batch_number.trim() &&
        payload.initial_batch.expiry_date &&
        payload.initial_batch.stock_base_unit > 0
      ) {
        const initQty = Math.floor(payload.initial_batch.stock_base_unit);
        const { data: batchData, error: batchErr } = await supabase
          .from("product_batches")
          .insert({
            product_id: prodData.id,
            batch_number: payload.initial_batch.batch_number.trim().toUpperCase(),
            expiry_date: payload.initial_batch.expiry_date,
            stock_base_unit: initQty,
          })
          .select("id, product_id, batch_number, expiry_date, stock_base_unit")
          .single();

        if (batchErr) {
          throw new Error(batchErr.message);
        }

        if (batchData) {
          batches.push(batchData);
          await supabase.from("stock_mutations").insert({
            product_id: prodData.id,
            batch_id: batchData.id,
            mutation_type: "PURCHASE_RECEIPT",
            quantity_delta: initQty,
            stock_before: 0,
            stock_after: initQty,
            reference_table: "product_batches",
            reference_id: batchData.id,
            notes: `Stok awal obat baru (${cleanSku})`,
          });
        }
      }

      return {
        id: prodData.id,
        sku: prodData.sku,
        name: prodData.name,
        category: prodData.category,
        base_unit: prodData.base_unit,
        min_stock_alert: prodData.min_stock_alert,
        units: unitsData || [],
        batches,
        total_stock_base: batches.reduce((s, b) => s + b.stock_base_unit, 0),
      };
    }
  }

  // Local unified store
  const products = getLocalProducts();
  if (products.some((p) => p.sku.toUpperCase() === cleanSku)) {
    throw new Error(`SKU ${cleanSku} sudah terdaftar.`);
  }

  const newProductId = nextNumericId(products);
  let nextUnitId =
    products.reduce((max, p) => {
      const m = p.units.reduce((um, u) => (u.id > um ? u.id : um), 0);
      return m > max ? m : max;
    }, 0) + 1;
  let nextBatchId =
    products.reduce((max, p) => {
      const m = p.batches.reduce((bm, b) => (b.id > bm ? b.id : bm), 0);
      return m > max ? m : max;
    }, 0) + 1;

  const newUnits = normalizedUnits.map((u) => ({
    id: nextUnitId++,
    product_id: newProductId,
    unit_name: u.unit_name,
    conversion_factor: u.conversion_factor,
    price: u.price,
    is_base_unit: u.is_base_unit,
  }));

  const newBatches: Product["batches"] = [];
  const mutations = getLocalMutations();
  const nowIso = new Date().toISOString();

  if (
    payload.initial_batch &&
    payload.initial_batch.batch_number.trim() &&
    payload.initial_batch.expiry_date &&
    payload.initial_batch.stock_base_unit > 0
  ) {
    const initQty = Math.floor(payload.initial_batch.stock_base_unit);
    const batchNumber = payload.initial_batch.batch_number.trim().toUpperCase();
    const batchId = nextBatchId++;
    newBatches.push({
      id: batchId,
      product_id: newProductId,
      batch_number: batchNumber,
      expiry_date: payload.initial_batch.expiry_date,
      stock_base_unit: initQty,
    });

    mutations.unshift({
      id: nextNumericId(mutations),
      product_id: newProductId,
      product_name: cleanName,
      product_sku: cleanSku,
      batch_id: batchId,
      batch_number: batchNumber,
      mutation_type: "PURCHASE_RECEIPT",
      quantity_delta: initQty,
      stock_before: 0,
      stock_after: initQty,
      reference_table: "product_batches",
      reference_id: batchId,
      notes: `Stok awal obat baru (${cleanSku})`,
      created_at: nowIso,
    });
    saveLocalMutations(mutations);
  }

  const newProduct: Product = {
    id: newProductId,
    sku: cleanSku,
    name: cleanName,
    category: cleanCategory,
    base_unit: cleanBaseUnit,
    min_stock_alert: Math.max(0, Number(payload.min_stock_alert) || 20),
    units: newUnits,
    batches: newBatches,
    total_stock_base: newBatches.reduce((sum, b) => sum + b.stock_base_unit, 0),
  };

  saveLocalProducts([...products, newProduct]);
  return newProduct;
}

export async function addProductBatch(payload: AddBatchPayload): Promise<void> {
  const cleanBatchNumber = payload.batch_number.trim().toUpperCase();
  const qty = Math.floor(Number(payload.quantity_base_unit) || 0);

  if (!cleanBatchNumber || !payload.expiry_date || qty <= 0) {
    throw new Error("Nomor batch, tanggal kedaluwarsa, dan jumlah stok (> 0) wajib diisi.");
  }

  if (isSupabaseConfigured && supabase) {
    // Check if batch already exists for this product
    const { data: existingBatch, error: findErr } = await supabase
      .from("product_batches")
      .select("id, stock_base_unit")
      .eq("product_id", payload.product_id)
      .eq("batch_number", cleanBatchNumber)
      .maybeSingle();

    if (findErr && !isMissingTableOrColumnError(findErr)) {
      throw new Error(findErr.message);
    }

    if (!findErr) {
      let batchId: number;
      let stockBefore = 0;
      let stockAfter = qty;

      if (existingBatch) {
        stockBefore = existingBatch.stock_base_unit;
        stockAfter = stockBefore + qty;
        const { error: updErr } = await supabase
          .from("product_batches")
          .update({
            stock_base_unit: stockAfter,
            expiry_date: payload.expiry_date,
            ...(payload.supplier_id ? { supplier_id: payload.supplier_id } : {}),
          })
          .eq("id", existingBatch.id);

        if (updErr) throw new Error(updErr.message);
        batchId = existingBatch.id;
      } else {
        const { data: insBatch, error: insErr } = await supabase
          .from("product_batches")
          .insert({
            product_id: payload.product_id,
            batch_number: cleanBatchNumber,
            expiry_date: payload.expiry_date,
            stock_base_unit: qty,
            ...(payload.supplier_id ? { supplier_id: payload.supplier_id } : {}),
          })
          .select("id")
          .single();

        if (insErr) throw new Error(insErr.message);
        batchId = insBatch.id;
      }

      const { error: mutErr } = await supabase.from("stock_mutations").insert({
        product_id: payload.product_id,
        batch_id: batchId,
        mutation_type: "PURCHASE_RECEIPT",
        quantity_delta: qty,
        stock_before: stockBefore,
        stock_after: stockAfter,
        reference_table: "product_batches",
        reference_id: batchId,
        notes: payload.notes?.trim() || `Restok batch ${cleanBatchNumber}`,
      });

      if (mutErr) throw new Error(mutErr.message);
      return;
    }
  }

  // Local unified store
  const products = getLocalProducts();
  const prod = products.find((p) => p.id === payload.product_id);
  if (!prod) throw new Error("Obat tidak ditemukan.");

  const mutations = getLocalMutations();
  const nowIso = new Date().toISOString();
  const existing = prod.batches.find(
    (b) => b.batch_number.toUpperCase() === cleanBatchNumber
  );

  let batchId: number;
  let stockBefore = 0;
  let stockAfter = qty;

  if (existing) {
    batchId = existing.id;
    stockBefore = existing.stock_base_unit;
    stockAfter = stockBefore + qty;
    existing.stock_base_unit = stockAfter;
    existing.expiry_date = payload.expiry_date;
    if (payload.supplier_id) existing.supplier_id = payload.supplier_id;
  } else {
    batchId =
      products.reduce((max, p) => {
        const m = p.batches.reduce((bm, b) => (b.id > bm ? b.id : bm), 0);
        return m > max ? m : max;
      }, 0) + 1;
    prod.batches.push({
      id: batchId,
      product_id: prod.id,
      batch_number: cleanBatchNumber,
      expiry_date: payload.expiry_date,
      stock_base_unit: qty,
      supplier_id: payload.supplier_id ?? null,
    });
  }

  prod.batches.sort(
    (a, b) => new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime() || a.id - b.id
  );
  prod.total_stock_base = prod.batches.reduce((sum, b) => sum + b.stock_base_unit, 0);

  mutations.unshift({
    id: nextNumericId(mutations),
    product_id: prod.id,
    product_name: prod.name,
    product_sku: prod.sku,
    batch_id: batchId,
    batch_number: cleanBatchNumber,
    mutation_type: "PURCHASE_RECEIPT",
    quantity_delta: qty,
    stock_before: stockBefore,
    stock_after: stockAfter,
    reference_table: "product_batches",
    reference_id: batchId,
    notes: payload.notes?.trim() || `Restok batch ${cleanBatchNumber}`,
    created_at: nowIso,
  });

  saveLocalProducts(products);
  saveLocalMutations(mutations);
}

export async function adjustBatchStock(payload: AdjustStockPayload): Promise<void> {
  const qty = Math.floor(Number(payload.quantity) || 0);
  if (qty <= 0) {
    throw new Error("Jumlah penyesuaian harus lebih dari 0.");
  }

  if (isSupabaseConfigured && supabase) {
    const { data: batchData, error: batchErr } = await supabase
      .from("product_batches")
      .select("id, product_id, batch_number, stock_base_unit")
      .eq("id", payload.batch_id)
      .eq("product_id", payload.product_id)
      .single();

    if (batchErr && !isMissingTableOrColumnError(batchErr)) {
      throw new Error(batchErr.message);
    }

    if (batchData) {
      const stockBefore = batchData.stock_base_unit;
      const delta = payload.adjustment_type === "ADJUSTMENT_IN" ? qty : -qty;
      const stockAfter = stockBefore + delta;

      if (stockAfter < 0) {
        throw new Error(
          `Stok batch ${batchData.batch_number} hanya tersisa ${stockBefore}, tidak cukup untuk dikurangi ${qty}.`
        );
      }

      const { error: updErr } = await supabase
        .from("product_batches")
        .update({ stock_base_unit: stockAfter })
        .eq("id", batchData.id);

      if (updErr) throw new Error(updErr.message);

      const { error: mutErr } = await supabase.from("stock_mutations").insert({
        product_id: payload.product_id,
        batch_id: batchData.id,
        mutation_type: payload.adjustment_type,
        quantity_delta: delta,
        stock_before: stockBefore,
        stock_after: stockAfter,
        reference_table: "product_batches",
        reference_id: batchData.id,
        notes: payload.notes.trim() || "Penyesuaian Stock Opname",
      });

      if (mutErr) throw new Error(mutErr.message);
      return;
    }
  }

  // Local unified store
  const products = getLocalProducts();
  const prod = products.find((p) => p.id === payload.product_id);
  if (!prod) throw new Error("Obat tidak ditemukan.");

  const batch = prod.batches.find((b) => b.id === payload.batch_id);
  if (!batch) throw new Error("Batch tidak ditemukan.");

  const stockBefore = batch.stock_base_unit;
  const delta = payload.adjustment_type === "ADJUSTMENT_IN" ? qty : -qty;
  const stockAfter = stockBefore + delta;

  if (stockAfter < 0) {
    throw new Error(
      `Stok batch ${batch.batch_number} hanya tersisa ${stockBefore} ${prod.base_unit}, tidak cukup untuk dikurangi ${qty}.`
    );
  }

  batch.stock_base_unit = stockAfter;
  prod.total_stock_base = prod.batches.reduce((sum, b) => sum + b.stock_base_unit, 0);

  const mutations = getLocalMutations();
  mutations.unshift({
    id: nextNumericId(mutations),
    product_id: prod.id,
    product_name: prod.name,
    product_sku: prod.sku,
    batch_id: batch.id,
    batch_number: batch.batch_number,
    mutation_type: payload.adjustment_type,
    quantity_delta: delta,
    stock_before: stockBefore,
    stock_after: stockAfter,
    reference_table: "product_batches",
    reference_id: batch.id,
    notes: payload.notes.trim() || "Penyesuaian Stock Opname",
    created_at: new Date().toISOString(),
  });

  saveLocalProducts(products);
  saveLocalMutations(mutations);
}

// ============================================================================
// V3: EDIT & ARSIP OBAT
// ============================================================================

/**
 * Ubah data master obat: nama, kategori, batas minimum stok, dan harga per satuan.
 * SKU, satuan dasar, dan faktor konversi sengaja tidak bisa diubah karena
 * dipakai oleh batch, transaksi, dan log mutasi yang sudah tercatat.
 */
export async function updateProduct(productId: number, payload: UpdateProductPayload): Promise<void> {
  const cleanName = payload.name.trim();
  const cleanCategory = payload.category.trim() || "Obat Bebas";
  const minStock = Math.max(0, Math.floor(Number(payload.min_stock_alert) || 0));

  if (!cleanName) {
    throw new Error("Nama obat wajib diisi.");
  }
  for (const up of payload.unit_prices) {
    if (!Number.isFinite(Number(up.price)) || Number(up.price) < 0) {
      throw new Error("Harga satuan tidak boleh kosong atau negatif.");
    }
  }

  if (isSupabaseConfigured && supabase) {
    const { error: prodErr } = await supabase
      .from("products")
      .update({ name: cleanName, category: cleanCategory, min_stock_alert: minStock })
      .eq("id", productId);
    if (prodErr) throw new Error(prodErr.message);

    for (const up of payload.unit_prices) {
      const { error: unitErr } = await supabase
        .from("product_units")
        .update({ price: Number(up.price) })
        .eq("id", up.unit_id)
        .eq("product_id", productId);
      if (unitErr) throw new Error(unitErr.message);
    }
    return;
  }

  const products = getLocalProducts();
  const prod = products.find((p) => p.id === productId);
  if (!prod) throw new Error("Obat tidak ditemukan.");

  prod.name = cleanName;
  prod.category = cleanCategory;
  prod.min_stock_alert = minStock;
  for (const up of payload.unit_prices) {
    const unit = prod.units.find((u) => u.id === up.unit_id);
    if (unit) unit.price = Number(up.price);
  }
  saveLocalProducts(products);
}

/**
 * Hapus obat dari katalog (soft delete: is_active = false).
 * Data tidak dihapus permanen agar riwayat transaksi & mutasi stok tetap utuh.
 * Hanya boleh jika seluruh stok batch sudah 0 (lakukan stock opname keluar dulu).
 */
export async function archiveProduct(productId: number): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { data: batches, error: batchErr } = await supabase
      .from("product_batches")
      .select("stock_base_unit")
      .eq("product_id", productId);
    if (batchErr) throw new Error(batchErr.message);

    const remaining = (batches || []).reduce((s, b: any) => s + (b.stock_base_unit || 0), 0);
    if (remaining > 0) {
      throw new Error(
        `Obat masih memiliki stok ${remaining} satuan dasar. Kosongkan lewat Stock Opname (-) sebelum dihapus.`
      );
    }

    const { error } = await supabase.from("products").update({ is_active: false }).eq("id", productId);
    if (error) throw new Error(error.message);
    return;
  }

  const products = getLocalProducts();
  const prod = products.find((p) => p.id === productId);
  if (!prod) throw new Error("Obat tidak ditemukan.");

  const remaining = prod.batches.reduce((s, b) => s + b.stock_base_unit, 0);
  if (remaining > 0) {
    throw new Error(
      `Obat masih memiliki stok ${remaining} ${prod.base_unit}. Kosongkan lewat Stock Opname (-) sebelum dihapus.`
    );
  }

  prod.is_active = false;
  saveLocalProducts(products);
}

// ============================================================================
// V3: DATA MASTER SUPPLIER (CRUD)
// ============================================================================

const SUPPLIER_COLUMNS =
  "id, code, name, contact_person, phone, email, address, notes, is_active, created_at";

function supplierTableMissingError(): Error {
  return new Error(
    "Tabel supplier belum ada di database. Jalankan supabase/migration_v3_supplier.sql di Supabase SQL Editor."
  );
}

function getLocalSuppliers(): Supplier[] {
  return readLocalStore<Supplier[]>(STORAGE_KEYS.SUPPLIERS, INITIAL_SUPPLIERS, INITIAL_SUPPLIERS);
}

function saveLocalSuppliers(list: Supplier[]): void {
  writeLocalStore(STORAGE_KEYS.SUPPLIERS, list);
}

function normalizeSupplierInput(input: SupplierInput) {
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  const email = (input.email || "").trim().toLowerCase();

  if (!code || !name) {
    throw new Error("Kode dan nama supplier wajib diisi.");
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Format email supplier tidak valid.");
  }

  const orNull = (v?: string) => (v && v.trim() ? v.trim() : null);
  return {
    code,
    name,
    contact_person: orNull(input.contact_person),
    phone: orNull(input.phone),
    email: email || null,
    address: orNull(input.address),
    notes: orNull(input.notes),
  };
}

/** Daftar semua supplier (aktif & nonaktif), urut nama. */
export async function getSuppliers(): Promise<Supplier[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("suppliers")
      .select(SUPPLIER_COLUMNS)
      .order("name", { ascending: true });
    if (error) {
      if (isMissingTableOrColumnError(error)) throw supplierTableMissingError();
      throw new Error(error.message);
    }
    return (data || []) as Supplier[];
  }

  return getLocalSuppliers().sort((a, b) => a.name.localeCompare(b.name, "id"));
}

export async function createSupplier(input: SupplierInput): Promise<Supplier> {
  const clean = normalizeSupplierInput(input);

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("suppliers")
      .insert({ ...clean, is_active: true })
      .select(SUPPLIER_COLUMNS)
      .single();
    if (error) {
      if (error.code === "23505") throw new Error(`Kode supplier ${clean.code} sudah digunakan.`);
      if (isMissingTableOrColumnError(error)) throw supplierTableMissingError();
      throw new Error(error.message);
    }
    return data as Supplier;
  }

  const list = getLocalSuppliers();
  if (list.some((s) => s.code.toUpperCase() === clean.code)) {
    throw new Error(`Kode supplier ${clean.code} sudah digunakan.`);
  }
  const created: Supplier = {
    id: nextNumericId(list),
    ...clean,
    is_active: true,
    created_at: new Date().toISOString(),
  };
  saveLocalSuppliers([...list, created]);
  return created;
}

export async function updateSupplier(id: number, input: SupplierInput): Promise<void> {
  const clean = normalizeSupplierInput(input);

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from("suppliers").update(clean).eq("id", id);
    if (error) {
      if (error.code === "23505") throw new Error(`Kode supplier ${clean.code} sudah digunakan.`);
      if (isMissingTableOrColumnError(error)) throw supplierTableMissingError();
      throw new Error(error.message);
    }
    return;
  }

  const list = getLocalSuppliers();
  if (list.some((s) => s.id !== id && s.code.toUpperCase() === clean.code)) {
    throw new Error(`Kode supplier ${clean.code} sudah digunakan.`);
  }
  const target = list.find((s) => s.id === id);
  if (!target) throw new Error("Supplier tidak ditemukan.");
  Object.assign(target, clean);
  saveLocalSuppliers(list);
}

export async function toggleSupplierStatus(id: number, is_active: boolean): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from("suppliers").update({ is_active }).eq("id", id);
    if (error) {
      if (isMissingTableOrColumnError(error)) throw supplierTableMissingError();
      throw new Error(error.message);
    }
    return;
  }

  const list = getLocalSuppliers();
  const target = list.find((s) => s.id === id);
  if (!target) throw new Error("Supplier tidak ditemukan.");
  target.is_active = is_active;
  saveLocalSuppliers(list);
}

/**
 * Hapus permanen supplier. Ditolak jika supplier sudah pernah memasok batch obat,
 * supaya riwayat penerimaan barang tidak hilang; untuk kasus itu nonaktifkan saja.
 */
export async function deleteSupplier(id: number): Promise<void> {
  const inUseMessage =
    "Supplier ini sudah tercatat pada batch obat, jadi tidak bisa dihapus. Nonaktifkan saja agar riwayatnya tetap utuh.";

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from("suppliers").delete().eq("id", id);
    if (error) {
      if (error.code === "23503") throw new Error(inUseMessage);
      if (isMissingTableOrColumnError(error)) throw supplierTableMissingError();
      throw new Error(error.message);
    }
    return;
  }

  const inUse = getLocalProducts().some((p) => p.batches.some((b) => b.supplier_id === id));
  if (inUse) throw new Error(inUseMessage);
  saveLocalSuppliers(getLocalSuppliers().filter((s) => s.id !== id));
}

// ============================================================================
// V4: DATA MASTER KATEGORI OBAT & SATUAN KEMASAN (CRUD)
// ============================================================================

const SEED_DATE = "2026-10-01T08:00:00.000Z";

const INITIAL_CATEGORIES: MasterItem[] = [
  ["Analgesik & Antipiretik", "Pereda nyeri dan penurun demam"],
  ["Antibiotik", "Obat keras, wajib resep dokter"],
  ["Batuk & Flu", "Obat batuk, pilek, dan flu"],
  ["Antihistamin", "Obat alergi"],
  ["Vitamin & Suplemen", null],
  ["Obat Lambung", "Antasida dan obat maag"],
  ["Obat Bebas", "Obat bebas tanpa resep"],
  ["Lainnya", null],
].map(([name, description], i) => ({
  id: i + 1,
  name: name as string,
  description: description as string | null,
  is_active: true,
  created_at: SEED_DATE,
}));

const INITIAL_UNITS: MasterItem[] = [
  ["TABLET", "Satuan terkecil tablet"],
  ["KAPSUL", "Satuan terkecil kapsul"],
  ["KAPLET", null],
  ["STRIP", "Kemasan strip / blister"],
  ["BOX", "Kemasan kotak"],
  ["BOTOL", "Sirup, tetes, atau tablet dalam botol"],
  ["TUBE", "Salep / krim"],
  ["AMPUL", "Sediaan injeksi"],
  ["SACHET", null],
  ["ML", "Mililiter"],
  ["BUNGKUS", "Racikan puyer / kapsul racik"],
].map(([name, description], i) => ({
  id: i + 1,
  name: name as string,
  description: description as string | null,
  is_active: true,
  created_at: SEED_DATE,
}));

type MasterKind = "category" | "unit";

const MASTER_CONFIG: Record<
  MasterKind,
  { table: string; storageKey: string; seed: MasterItem[]; label: string; migration: string }
> = {
  category: {
    table: "categories",
    storageKey: STORAGE_KEYS.CATEGORIES,
    seed: INITIAL_CATEGORIES,
    label: "Kategori",
    migration: "supabase/migration_v4_kategori_satuan.sql",
  },
  unit: {
    table: "units",
    storageKey: STORAGE_KEYS.UNITS,
    seed: INITIAL_UNITS,
    label: "Satuan",
    migration: "supabase/migration_v4_kategori_satuan.sql",
  },
};

function masterTableMissing(kind: MasterKind): Error {
  const cfg = MASTER_CONFIG[kind];
  return new Error(
    `Tabel ${cfg.label.toLowerCase()} belum ada di database. Jalankan ${cfg.migration} di Supabase SQL Editor.`
  );
}

function normalizeMasterName(kind: MasterKind, raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  return kind === "unit" ? cleaned.toUpperCase() : cleaned;
}

function getLocalMaster(kind: MasterKind): MasterItem[] {
  const cfg = MASTER_CONFIG[kind];
  return readLocalStore<MasterItem[]>(cfg.storageKey, cfg.seed, cfg.seed);
}

function saveLocalMaster(kind: MasterKind, list: MasterItem[]): void {
  writeLocalStore(MASTER_CONFIG[kind].storageKey, list);
}

/** Berapa obat (termasuk yang diarsipkan) yang memakai nama kategori/satuan ini. */
async function countMasterUsage(kind: MasterKind, name: string): Promise<number> {
  if (isSupabaseConfigured && supabase) {
    if (kind === "category") {
      const { count, error } = await supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("category", name);
      if (error) throw new Error(error.message);
      return count || 0;
    }
    const [{ count: unitCount, error: e1 }, { count: baseCount, error: e2 }] = await Promise.all([
      supabase.from("product_units").select("id", { count: "exact", head: true }).ilike("unit_name", name),
      supabase.from("products").select("id", { count: "exact", head: true }).ilike("base_unit", name),
    ]);
    if (e1) throw new Error(e1.message);
    if (e2) throw new Error(e2.message);
    return Math.max(unitCount || 0, baseCount || 0);
  }

  const products = getLocalProducts();
  if (kind === "category") return products.filter((p) => p.category === name).length;
  const upper = name.toUpperCase();
  return products.filter(
    (p) => p.base_unit.toUpperCase() === upper || p.units.some((u) => u.unit_name.toUpperCase() === upper)
  ).length;
}

async function listMaster(kind: MasterKind): Promise<MasterItem[]> {
  const cfg = MASTER_CONFIG[kind];
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from(cfg.table)
      .select("id, name, description, is_active, created_at")
      .order("name", { ascending: true });
    if (error) {
      if (isMissingTableOrColumnError(error)) throw masterTableMissing(kind);
      throw new Error(error.message);
    }
    return (data || []) as MasterItem[];
  }
  return getLocalMaster(kind).sort((a, b) => a.name.localeCompare(b.name, "id"));
}

async function createMaster(kind: MasterKind, input: MasterItemInput): Promise<void> {
  const cfg = MASTER_CONFIG[kind];
  const name = normalizeMasterName(kind, input.name);
  const description = input.description?.trim() || null;
  if (!name) throw new Error(`Nama ${cfg.label.toLowerCase()} wajib diisi.`);

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from(cfg.table).insert({ name, description, is_active: true });
    if (error) {
      if (error.code === "23505") throw new Error(`${cfg.label} "${name}" sudah ada.`);
      if (isMissingTableOrColumnError(error)) throw masterTableMissing(kind);
      throw new Error(error.message);
    }
    return;
  }

  const list = getLocalMaster(kind);
  if (list.some((m) => m.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`${cfg.label} "${name}" sudah ada.`);
  }
  list.push({ id: nextNumericId(list), name, description, is_active: true, created_at: new Date().toISOString() });
  saveLocalMaster(kind, list);
}

async function updateMaster(kind: MasterKind, item: MasterItem, input: MasterItemInput): Promise<void> {
  const cfg = MASTER_CONFIG[kind];
  const name = normalizeMasterName(kind, input.name);
  const description = input.description?.trim() || null;
  if (!name) throw new Error(`Nama ${cfg.label.toLowerCase()} wajib diisi.`);

  const renamed = name !== item.name;
  if (renamed && kind === "unit" && (await countMasterUsage("unit", item.name)) > 0) {
    throw new Error(
      `Satuan ${item.name} sudah dipakai obat, jadi namanya tidak bisa diganti. Keterangannya tetap bisa diubah.`
    );
  }

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from(cfg.table).update({ name, description }).eq("id", item.id);
    if (error) {
      if (error.code === "23505") throw new Error(`${cfg.label} "${name}" sudah ada.`);
      if (isMissingTableOrColumnError(error)) throw masterTableMissing(kind);
      throw new Error(error.message);
    }
    if (renamed && kind === "category") {
      // Kategori disimpan sebagai teks di products: ikut ganti nama.
      const { error: prodErr } = await supabase
        .from("products")
        .update({ category: name })
        .eq("category", item.name);
      if (prodErr) throw new Error(prodErr.message);
    }
    return;
  }

  const list = getLocalMaster(kind);
  if (list.some((m) => m.id !== item.id && m.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`${cfg.label} "${name}" sudah ada.`);
  }
  const target = list.find((m) => m.id === item.id);
  if (!target) throw new Error(`${cfg.label} tidak ditemukan.`);
  target.name = name;
  target.description = description;
  saveLocalMaster(kind, list);

  if (renamed && kind === "category") {
    const products = getLocalProducts();
    products.forEach((p) => {
      if (p.category === item.name) p.category = name;
    });
    saveLocalProducts(products);
  }
}

async function toggleMaster(kind: MasterKind, id: number, is_active: boolean): Promise<void> {
  const cfg = MASTER_CONFIG[kind];
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from(cfg.table).update({ is_active }).eq("id", id);
    if (error) {
      if (isMissingTableOrColumnError(error)) throw masterTableMissing(kind);
      throw new Error(error.message);
    }
    return;
  }
  const list = getLocalMaster(kind);
  const target = list.find((m) => m.id === id);
  if (!target) throw new Error(`${cfg.label} tidak ditemukan.`);
  target.is_active = is_active;
  saveLocalMaster(kind, list);
}

async function deleteMaster(kind: MasterKind, item: MasterItem): Promise<void> {
  const cfg = MASTER_CONFIG[kind];
  const usage = await countMasterUsage(kind, item.name);
  if (usage > 0) {
    throw new Error(
      `${cfg.label} "${item.name}" masih dipakai ${usage} obat, jadi tidak bisa dihapus. Nonaktifkan saja agar tidak muncul di pilihan.`
    );
  }

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from(cfg.table).delete().eq("id", item.id);
    if (error) {
      if (isMissingTableOrColumnError(error)) throw masterTableMissing(kind);
      throw new Error(error.message);
    }
    return;
  }
  saveLocalMaster(
    kind,
    getLocalMaster(kind).filter((m) => m.id !== item.id)
  );
}

export const getCategories = () => listMaster("category");
export const createCategory = (input: MasterItemInput) => createMaster("category", input);
export const updateCategory = (item: MasterItem, input: MasterItemInput) => updateMaster("category", item, input);
export const toggleCategoryStatus = (id: number, is_active: boolean) => toggleMaster("category", id, is_active);
export const deleteCategory = (item: MasterItem) => deleteMaster("category", item);

export const getUnits = () => listMaster("unit");
export const createUnit = (input: MasterItemInput) => createMaster("unit", input);
export const updateUnit = (item: MasterItem, input: MasterItemInput) => updateMaster("unit", item, input);
export const toggleUnitStatus = (id: number, is_active: boolean) => toggleMaster("unit", id, is_active);
export const deleteUnit = (item: MasterItem) => deleteMaster("unit", item);

// ----------------------------------------------------------------------------
// Satuan kemasan per obat (tambah / hapus pada obat yang sudah ada)
// ----------------------------------------------------------------------------

export async function addProductUnit(productId: number, payload: AddProductUnitPayload): Promise<void> {
  const unitName = payload.unit_name.trim().toUpperCase();
  const factor = Math.floor(Number(payload.conversion_factor) || 0);
  const price = Number(payload.price);

  if (!unitName) throw new Error("Pilih satuan yang akan ditambahkan.");
  if (factor < 2) throw new Error("Konversi satuan kemasan minimal 2 satuan dasar.");
  if (!Number.isFinite(price) || price < 0) throw new Error("Harga satuan tidak boleh kosong atau negatif.");

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from("product_units").insert({
      product_id: productId,
      unit_name: unitName,
      conversion_factor: factor,
      price,
      is_base_unit: false,
    });
    if (error) {
      if (error.code === "23505") throw new Error(`Obat ini sudah punya satuan ${unitName}.`);
      throw new Error(error.message);
    }
    return;
  }

  const products = getLocalProducts();
  const prod = products.find((p) => p.id === productId);
  if (!prod) throw new Error("Obat tidak ditemukan.");
  if (prod.units.some((u) => u.unit_name.toUpperCase() === unitName)) {
    throw new Error(`Obat ini sudah punya satuan ${unitName}.`);
  }
  const nextUnitId =
    products.reduce((max, p) => Math.max(max, ...p.units.map((u) => u.id)), 0) + 1;
  prod.units.push({
    id: nextUnitId,
    product_id: productId,
    unit_name: unitName,
    conversion_factor: factor,
    price,
    is_base_unit: false,
  });
  prod.units.sort((a, b) => a.conversion_factor - b.conversion_factor);
  saveLocalProducts(products);
}

/** Hapus satuan kemasan dari obat. Satuan dasar tidak bisa dihapus. */
export async function deleteProductUnit(productId: number, unitId: number): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { data, error: findErr } = await supabase
      .from("product_units")
      .select("id, is_base_unit")
      .eq("id", unitId)
      .eq("product_id", productId)
      .maybeSingle();
    if (findErr) throw new Error(findErr.message);
    if (!data) throw new Error("Satuan tidak ditemukan.");
    if (data.is_base_unit) throw new Error("Satuan dasar tidak bisa dihapus.");

    const { error } = await supabase.from("product_units").delete().eq("id", unitId);
    if (error) throw new Error(error.message);
    return;
  }

  const products = getLocalProducts();
  const prod = products.find((p) => p.id === productId);
  const unit = prod?.units.find((u) => u.id === unitId);
  if (!prod || !unit) throw new Error("Satuan tidak ditemukan.");
  if (unit.is_base_unit) throw new Error("Satuan dasar tidak bisa dihapus.");
  prod.units = prod.units.filter((u) => u.id !== unitId);
  saveLocalProducts(products);
}
