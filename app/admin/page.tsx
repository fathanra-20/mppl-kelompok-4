"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ShieldCheck,
  LayoutDashboard,
  Pill,
  Receipt,
  History,
  Users,
  TrendingUp,
  ShoppingBag,
  Package,
  AlertTriangle,
  Plus,
  PackagePlus,
  SlidersHorizontal,
  Search,
  Eye,
  UserPlus,
  Pencil,
  Power,
  X,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Trash2,
  Calendar,
  BarChart3,
  Download,
  Archive,
  Truck,
  Tags,
  Ruler,
} from "lucide-react";
import {
  getProducts,
  getTransactions,
  getStockMutations,
  getUsers,
  createProductWithUnits,
  addProductBatch,
  adjustBatchStock,
  createUser,
  updateUser,
  toggleUserStatus,
  updateProduct,
  archiveProduct,
  getSuppliers,
  createSupplier,
  updateSupplier,
  toggleSupplierStatus,
  deleteSupplier,
  getCategories,
  createCategory,
  updateCategory,
  toggleCategoryStatus,
  deleteCategory,
  getUnits,
  createUnit,
  updateUnit,
  toggleUnitStatus,
  deleteUnit,
  addProductUnit,
  deleteProductUnit,
} from "@/lib/db";
import type {
  Product,
  TransactionRecord,
  StockMutationRecord,
  StockMutationType,
  AppUser,
  UserRole,
  CreateProductUnitInput,
  Supplier,
  SupplierInput,
  MasterItem,
} from "@/lib/types";
import { formatRupiah, formatStockHierarchy, getExpiryStatus, getSaleableStockBase } from "@/lib/utils";
import { useAuth } from "@/components/AuthProvider";
import { ReceiptModal } from "@/components/ReceiptModal";

type AdminTab =
  | "overview"
  | "products"
  | "suppliers"
  | "masters"
  | "reports"
  | "transactions"
  | "mutations"
  | "staff";

const EMPTY_SUPPLIER_FORM: SupplierInput = {
  code: "",
  name: "",
  contact_person: "",
  phone: "",
  email: "",
  address: "",
  notes: "",
};

type MasterKind = "category" | "unit";

const MASTER_LABEL: Record<MasterKind, string> = { category: "Kategori", unit: "Satuan" };

/** Cadangan bila data master belum bisa dimuat (mis. migrasi v4 belum dijalankan). */
const CATEGORIES = [
  "Analgesik & Antipiretik",
  "Antibiotik",
  "Batuk & Flu",
  "Antihistamin",
  "Vitamin & Suplemen",
  "Obat Lambung",
  "Obat Bebas",
  "Lainnya",
];

const FALLBACK_UNITS = ["TABLET", "KAPSUL", "STRIP", "BOX", "BOTOL", "TUBE", "AMPUL", "SACHET", "ML", "BUNGKUS"];

/** Tanggal lokal (zona waktu browser) dalam format YYYY-MM-DD */
function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateID(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("id-ID", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function formatDateTimeID(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getMutationBadge(type: StockMutationType): { label: string; className: string } {
  switch (type) {
    case "PURCHASE_RECEIPT":
      return {
        label: "RESTOK MASUK",
        className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
      };
    case "SALE":
      return {
        label: "PENJUALAN",
        className: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/30",
      };
    case "SALE_RACIKAN":
      return {
        label: "RACIKAN (BOM)",
        className: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/30",
      };
    case "ADJUSTMENT_IN":
      return {
        label: "OPNAME (+)",
        className: "bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-500/30",
      };
    case "ADJUSTMENT_OUT":
      return {
        label: "OPNAME (-)",
        className: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30",
      };
  }
}

function getRoleBadge(role: UserRole): string {
  switch (role) {
    case "ADMIN":
      return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
    case "APOTEKER":
      return "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30";
    case "KASIR":
      return "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30";
  }
}

export default function AdminDashboardPage() {
  const { user: currentUser } = useAuth();
  const canManageStaff = currentUser?.role === "ADMIN";
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [mutations, setMutations] = useState<StockMutationRecord[]>([]);
  const [staffList, setStaffList] = useState<AppUser[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierLoadError, setSupplierLoadError] = useState<string | null>(null);
  const [supplierSearch, setSupplierSearch] = useState("");
  const [isSupplierFormOpen, setIsSupplierFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [supplierForm, setSupplierForm] = useState<SupplierInput>(EMPTY_SUPPLIER_FORM);
  const [deletingSupplier, setDeletingSupplier] = useState<Supplier | null>(null);

  // Data master kategori & satuan
  const [categories, setCategories] = useState<MasterItem[]>([]);
  const [units, setUnits] = useState<MasterItem[]>([]);
  const [masterLoadError, setMasterLoadError] = useState<string | null>(null);
  const [masterForm, setMasterForm] = useState<{
    kind: MasterKind;
    item: MasterItem | null;
    name: string;
    description: string;
  } | null>(null);
  const [masterDeleting, setMasterDeleting] = useState<{ kind: MasterKind; item: MasterItem } | null>(null);

  // Tambah satuan kemasan pada obat yang sedang diedit
  const [newProdUnitName, setNewProdUnitName] = useState("");
  const [newProdUnitFactor, setNewProdUnitFactor] = useState(10);
  const [newProdUnitPrice, setNewProdUnitPrice] = useState(0);

  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Filters
  const [productSearch, setProductSearch] = useState("");
  const [txSearch, setTxSearch] = useState("");
  const [txPaymentFilter, setTxPaymentFilter] = useState<"ALL" | "TUNAI" | "QRIS" | "TRANSFER">("ALL");
  const [mutSearch, setMutSearch] = useState("");
  const [mutTypeFilter, setMutTypeFilter] = useState<"ALL" | StockMutationType>("ALL");

  // Modals state
  const [receiptTx, setReceiptTx] = useState<TransactionRecord | null>(null);
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [isRestockOpen, setIsRestockOpen] = useState(false);
  const [isOpnameOpen, setIsOpnameOpen] = useState(false);
  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<AppUser | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [archivingProduct, setArchivingProduct] = useState<Product | null>(null);

  // Form: Edit Product
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState(CATEGORIES[0]);
  const [editMinStock, setEditMinStock] = useState(0);
  const [editPrices, setEditPrices] = useState<Record<number, number>>({});

  // Laporan Penjualan (default: awal bulan ini s.d. hari ini)
  const [reportFrom, setReportFrom] = useState(() => {
    const now = new Date();
    return toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [reportTo, setReportTo] = useState(() => toLocalDateKey(new Date()));

  // Form: New Product
  const [newSku, setNewSku] = useState("");
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState(CATEGORIES[0]);
  const [newBaseUnit, setNewBaseUnit] = useState("TABLET");
  const [newMinStock, setNewMinStock] = useState(50);
  const [newUnits, setNewUnits] = useState<CreateProductUnitInput[]>([
    { unit_name: "TABLET", conversion_factor: 1, price: 1000, is_base_unit: true },
    { unit_name: "STRIP", conversion_factor: 10, price: 9500, is_base_unit: false },
  ]);
  const [includeInitBatch, setIncludeInitBatch] = useState(true);
  const [initBatchNumber, setInitBatchNumber] = useState("");
  const [initExpiryDate, setInitExpiryDate] = useState("2027-06-30");
  const [initStockQty, setInitStockQty] = useState(100);

  // Form: Restock Batch FEFO
  const [restockProductId, setRestockProductId] = useState<number>(0);
  const [restockBatchNumber, setRestockBatchNumber] = useState("");
  const [restockExpiry, setRestockExpiry] = useState("2027-09-30");
  const [restockQty, setRestockQty] = useState(100);
  const [restockNotes, setRestockNotes] = useState("");
  const [restockSupplierId, setRestockSupplierId] = useState<number>(0);

  // Form: Stock Opname
  const [opnameProductId, setOpnameProductId] = useState<number>(0);
  const [opnameBatchId, setOpnameBatchId] = useState<number>(0);
  const [opnameType, setOpnameType] = useState<"ADJUSTMENT_IN" | "ADJUSTMENT_OUT">("ADJUSTMENT_OUT");
  const [opnameQty, setOpnameQty] = useState(1);
  const [opnameNotes, setOpnameNotes] = useState("");

  // Form: Staff Create / Edit
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [staffRole, setStaffRole] = useState<UserRole>("KASIR");
  const [staffShift, setStaffShift] = useState("Shift Pagi");

  const [submitting, setSubmitting] = useState(false);

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const loadAllData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const [prodData, txData, mutData, userData] = await Promise.all([
        getProducts(),
        getTransactions(),
        getStockMutations(),
        getUsers(),
      ]);
      setProducts(prodData);
      setTransactions(txData);
      setMutations(mutData);
      setStaffList(userData);
      try {
        setSuppliers(await getSuppliers());
        setSupplierLoadError(null);
      } catch (supErr) {
        setSuppliers([]);
        setSupplierLoadError(supErr instanceof Error ? supErr.message : "Gagal memuat data supplier.");
      }
      try {
        const [catData, unitData] = await Promise.all([getCategories(), getUnits()]);
        setCategories(catData);
        setUnits(unitData);
        setMasterLoadError(null);
      } catch (masterErr) {
        setCategories([]);
        setUnits([]);
        setMasterLoadError(
          masterErr instanceof Error ? masterErr.message : "Gagal memuat data kategori & satuan."
        );
      }
    } catch (err) {
      console.error("Failed loading admin dashboard data:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  // ============================================================================
  // DERIVED KPI & OVERVIEW ANALYTICS
  // ============================================================================
  const overviewStats = useMemo(() => {
    const completedTransactions = transactions.filter(
      (transaction) => transaction.status.toUpperCase() === "COMPLETED"
    );
    const totalRevenue = completedTransactions.reduce((sum, tx) => sum + tx.total_amount, 0);
    const totalTransactions = completedTransactions.length;
    const totalSku = products.length;
    const totalBaseUnits = products.reduce((sum, p) => sum + p.total_stock_base, 0);
    const activeStaff = staffList.filter((staff) => staff.is_active).length;

    let criticalOrExpiredBatches = 0;
    let warningBatches = 0;
    let lowStockProducts = 0;

    const priorityAlerts: Array<{
      product: Product;
      reason: string;
      severity: "EXPIRED" | "CRITICAL" | "WARNING" | "LOW";
      batchNumber?: string;
      expiryDate?: string;
      stock?: number;
    }> = [];

    for (const p of products) {
      const saleableStock = getSaleableStockBase(p.batches);
      if (saleableStock <= p.min_stock_alert) {
        lowStockProducts += 1;
        priorityAlerts.push({
          product: p,
          reason: `Stok layak jual di bawah buffer min (${saleableStock}/${p.min_stock_alert} ${p.base_unit})`,
          severity: "LOW",
        });
      }
      for (const b of p.batches) {
        if (b.stock_base_unit <= 0) continue;
        const exp = getExpiryStatus(b.expiry_date);
        if (exp.status === "EXPIRED") {
          criticalOrExpiredBatches += 1;
          priorityAlerts.push({
            product: p,
            reason: `Batch ${b.batch_number} sudah kedaluwarsa (${b.expiry_date})`,
            severity: "EXPIRED",
            batchNumber: b.batch_number,
            expiryDate: b.expiry_date,
            stock: b.stock_base_unit,
          });
        } else if (exp.status === "CRITICAL") {
          criticalOrExpiredBatches += 1;
          priorityAlerts.push({
            product: p,
            reason: `Batch ${b.batch_number} kritis (${exp.label})`,
            severity: "CRITICAL",
            batchNumber: b.batch_number,
            expiryDate: b.expiry_date,
            stock: b.stock_base_unit,
          });
        } else if (exp.status === "WARNING") {
          warningBatches += 1;
        }
      }
    }

    const paymentBreakdown = (["TUNAI", "QRIS", "TRANSFER"] as const).map((method) => {
      const matching = completedTransactions.filter((tx) => tx.payment_method === method);
      const amount = matching.reduce((s, tx) => s + tx.total_amount, 0);
      const pct = totalRevenue > 0 ? Math.round((amount / totalRevenue) * 100) : 0;
      return {
        method,
        count: matching.length,
        amount,
        pct,
      };
    });

    return {
      totalRevenue,
      totalTransactions,
      totalSku,
      totalBaseUnits,
      activeStaff,
      criticalOrExpiredBatches,
      warningBatches,
      lowStockProducts,
      totalAlertCount: criticalOrExpiredBatches + lowStockProducts,
      priorityAlerts,
      paymentBreakdown,
    };
  }, [products, staffList, transactions]);

  // ============================================================================
  // LAPORAN PENJUALAN PER PERIODE
  // ============================================================================
  const salesReport = useMemo(() => {
    const from = reportFrom <= reportTo ? reportFrom : reportTo;
    const to = reportFrom <= reportTo ? reportTo : reportFrom;

    const inRange = transactions
      .filter((tx) => tx.status.toUpperCase() === "COMPLETED")
      .filter((tx) => {
        const key = toLocalDateKey(new Date(tx.created_at));
        return key >= from && key <= to;
      })
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

    const revenue = inRange.reduce((s, tx) => s + tx.total_amount, 0);
    const count = inRange.length;

    const dailyMap = new Map<string, { count: number; revenue: number }>();
    const productMap = new Map<
      string,
      { name: string; type: "STANDARD" | "RACIKAN"; revenue: number; qtyByUnit: Record<string, number> }
    >();
    let racikanCount = 0;

    for (const tx of inRange) {
      const key = toLocalDateKey(new Date(tx.created_at));
      const day = dailyMap.get(key) || { count: 0, revenue: 0 };
      day.count += 1;
      day.revenue += tx.total_amount;
      dailyMap.set(key, day);

      for (const item of tx.items || []) {
        if (item.item_type === "RACIKAN") racikanCount += item.quantity;
        const pKey = item.item_type === "RACIKAN" ? `RACIKAN::${item.item_name}` : `STD::${item.product_id ?? item.item_name}`;
        const entry = productMap.get(pKey) || {
          name: item.item_name,
          type: item.item_type,
          revenue: 0,
          qtyByUnit: {},
        };
        entry.revenue += item.subtotal;
        entry.qtyByUnit[item.unit_name] = (entry.qtyByUnit[item.unit_name] || 0) + item.quantity;
        productMap.set(pKey, entry);
      }
    }

    const daily = Array.from(dailyMap.entries())
      .map(([date, v]) => ({ date, ...v }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const maxDailyRevenue = daily.reduce((m, d) => Math.max(m, d.revenue), 0);

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    const payments = (["TUNAI", "QRIS", "TRANSFER"] as const).map((method) => {
      const matching = inRange.filter((tx) => tx.payment_method === method);
      const amount = matching.reduce((s, tx) => s + tx.total_amount, 0);
      return {
        method,
        count: matching.length,
        amount,
        pct: revenue > 0 ? Math.round((amount / revenue) * 100) : 0,
      };
    });

    return {
      from,
      to,
      transactions: inRange,
      revenue,
      count,
      average: count > 0 ? Math.round(revenue / count) : 0,
      racikanCount,
      daily,
      maxDailyRevenue,
      topProducts,
      payments,
    };
  }, [transactions, reportFrom, reportTo]);

  const setReportPreset = (preset: "today" | "7d" | "month" | "lastMonth") => {
    const now = new Date();
    if (preset === "today") {
      setReportFrom(toLocalDateKey(now));
      setReportTo(toLocalDateKey(now));
    } else if (preset === "7d") {
      setReportFrom(toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)));
      setReportTo(toLocalDateKey(now));
    } else if (preset === "month") {
      setReportFrom(toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), 1)));
      setReportTo(toLocalDateKey(now));
    } else {
      setReportFrom(toLocalDateKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
      setReportTo(toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), 0)));
    }
  };

  const [exporting, setExporting] = useState(false);

  const handleExportReportExcel = async () => {
    setExporting(true);
    try {
      // Dimuat saat dibutuhkan saja agar tidak membebani halaman admin
      const ExcelJS = (await import("exceljs")).default;
      const r = salesReport;
      const wb = new ExcelJS.Workbook();
      wb.creator = "SIMA Apotek";
      wb.created = new Date();

      const RUPIAH = '"Rp" #,##0';
      const headerFill = {
        type: "pattern" as const,
        pattern: "solid" as const,
        fgColor: { argb: "FF059669" },
      };
      const styleHeader = (row: { eachCell: (cb: (cell: any) => void) => void }) => {
        row.eachCell((cell) => {
          cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
          cell.fill = headerFill;
          cell.alignment = { vertical: "middle" };
        });
      };

      // Sheet 1: Ringkasan
      const ws1 = wb.addWorksheet("Ringkasan");
      ws1.columns = [{ width: 28 }, { width: 18 }, { width: 20 }, { width: 10 }];
      ws1.addRow(["Laporan Penjualan SIMA Apotek"]).font = { bold: true, size: 14 };
      ws1.addRow(["Periode", `${formatDateID(r.from)} s.d. ${formatDateID(r.to)}`]);
      ws1.addRow(["Dicetak oleh", currentUser?.full_name || "-"]);
      ws1.addRow([]);
      ws1.addRow(["Total omzet", r.revenue]).getCell(2).numFmt = RUPIAH;
      ws1.addRow(["Jumlah transaksi", r.count]);
      ws1.addRow(["Rata-rata per transaksi", r.average]).getCell(2).numFmt = RUPIAH;
      ws1.addRow(["Racikan terjual", r.racikanCount]);
      ws1.addRow([]);

      styleHeader(ws1.addRow(["Tanggal", "Transaksi", "Omzet"]));
      for (const d of r.daily) {
        ws1.addRow([formatDateID(d.date), d.count, d.revenue]).getCell(3).numFmt = RUPIAH;
      }
      ws1.addRow([]);

      styleHeader(ws1.addRow(["Metode pembayaran", "Transaksi", "Nominal", "Porsi"]));
      for (const pm of r.payments) {
        const row = ws1.addRow([pm.method, pm.count, pm.amount, pm.pct / 100]);
        row.getCell(3).numFmt = RUPIAH;
        row.getCell(4).numFmt = "0%";
      }

      // Sheet 2: Detail transaksi (satu baris per item)
      const ws2 = wb.addWorksheet("Detail Transaksi");
      ws2.columns = [
        { header: "Tanggal", key: "date", width: 12 },
        { header: "Jam", key: "time", width: 8 },
        { header: "No. Invoice", key: "invoice", width: 22 },
        { header: "Pelanggan", key: "customer", width: 22 },
        { header: "Kasir", key: "cashier", width: 20 },
        { header: "Metode Bayar", key: "method", width: 13 },
        { header: "Jenis Item", key: "type", width: 11 },
        { header: "Nama Item", key: "item", width: 28 },
        { header: "Qty", key: "qty", width: 6 },
        { header: "Satuan", key: "unit", width: 10 },
        { header: "Harga Satuan", key: "price", width: 14, style: { numFmt: RUPIAH } },
        { header: "Subtotal", key: "subtotal", width: 14, style: { numFmt: RUPIAH } },
        { header: "Total Transaksi", key: "total", width: 15, style: { numFmt: RUPIAH } },
      ];
      styleHeader(ws2.getRow(1));
      ws2.views = [{ state: "frozen", ySplit: 1 }];
      for (const tx of r.transactions) {
        const d = new Date(tx.created_at);
        const items = tx.items && tx.items.length > 0 ? tx.items : [null];
        items.forEach((item, idx) => {
          ws2.addRow({
            date: d,
            time: d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
            invoice: tx.invoice_number,
            customer: tx.customer_name,
            cashier: tx.cashier_name || "-",
            method: tx.payment_method,
            type: item?.item_type || "-",
            item: item?.item_name || "-",
            qty: item?.quantity ?? null,
            unit: item?.unit_name || "",
            price: item?.unit_price ?? null,
            subtotal: item?.subtotal ?? null,
            total: idx === 0 ? tx.total_amount : null,
          }).getCell("date").numFmt = "dd/mm/yyyy";
        });
      }
      const totalRow = ws2.addRow({ item: "TOTAL", total: r.revenue });
      totalRow.font = { bold: true };
      ws2.autoFilter = { from: "A1", to: "M1" };

      // Sheet 3: Item terlaris
      const ws3 = wb.addWorksheet("Item Terlaris");
      ws3.columns = [
        { header: "No", key: "no", width: 5 },
        { header: "Nama Item", key: "name", width: 30 },
        { header: "Jenis", key: "type", width: 11 },
        { header: "Jumlah Terjual", key: "qty", width: 24 },
        { header: "Omzet", key: "revenue", width: 15, style: { numFmt: RUPIAH } },
      ];
      styleHeader(ws3.getRow(1));
      r.topProducts.forEach((tp, idx) => {
        ws3.addRow({
          no: idx + 1,
          name: tp.name,
          type: tp.type === "RACIKAN" ? "Racikan" : "Standar",
          qty: Object.entries(tp.qtyByUnit)
            .map(([unit, qty]) => `${qty} ${unit}`)
            .join(", "),
          revenue: tp.revenue,
        });
      });

      const buffer = await wb.xlsx.writeBuffer();
      downloadBlob(
        `laporan-penjualan_${r.from}_${r.to}.xlsx`,
        new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
      );
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal membuat file Excel.");
    } finally {
      setExporting(false);
    }
  };

  // ============================================================================
  // FILTERED TABLES
  // ============================================================================
  const categoryOptions = useMemo(() => {
    const active = categories.filter((c) => c.is_active).map((c) => c.name);
    return active.length > 0 ? active : CATEGORIES;
  }, [categories]);

  const unitOptions = useMemo(() => {
    const active = units.filter((u) => u.is_active).map((u) => u.name);
    return active.length > 0 ? active : FALLBACK_UNITS;
  }, [units]);

  /** Jumlah obat aktif yang memakai tiap kategori / satuan (untuk kolom "Dipakai"). */
  const masterUsage = useMemo(() => {
    const cat: Record<string, number> = {};
    const unit: Record<string, number> = {};
    for (const p of products) {
      cat[p.category] = (cat[p.category] || 0) + 1;
      const names = new Set([p.base_unit.toUpperCase(), ...p.units.map((u) => u.unit_name.toUpperCase())]);
      names.forEach((n) => {
        unit[n] = (unit[n] || 0) + 1;
      });
    }
    return { category: cat, unit };
  }, [products]);

  const filteredSuppliers = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter((sp) =>
      [sp.code, sp.name, sp.contact_person, sp.phone, sp.email, sp.address]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [suppliers, supplierSearch]);

  const activeSuppliers = useMemo(() => suppliers.filter((sp) => sp.is_active), [suppliers]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.batches.some((b) => b.batch_number.toLowerCase().includes(q))
    );
  }, [products, productSearch]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (txPaymentFilter !== "ALL" && tx.payment_method !== txPaymentFilter) return false;
      if (!q) return true;
      return (
        tx.invoice_number.toLowerCase().includes(q) ||
        tx.customer_name.toLowerCase().includes(q) ||
        (tx.cashier_name || "").toLowerCase().includes(q)
      );
    });
  }, [transactions, txSearch, txPaymentFilter]);

  const filteredMutations = useMemo(() => {
    const q = mutSearch.trim().toLowerCase();
    return mutations.filter((m) => {
      if (mutTypeFilter !== "ALL" && m.mutation_type !== mutTypeFilter) return false;
      if (!q) return true;
      return (
        (m.product_name || "").toLowerCase().includes(q) ||
        (m.product_sku || "").toLowerCase().includes(q) ||
        (m.batch_number || "").toLowerCase().includes(q) ||
        (m.notes || "").toLowerCase().includes(q)
      );
    });
  }, [mutations, mutSearch, mutTypeFilter]);

  // ============================================================================
  // MODAL OPEN HELPERS
  // ============================================================================
  const openAddProductModal = () => {
    setNewSku(`MED-${String(products.length + 1).padStart(3, "0")}`);
    setNewName("");
    setNewCategory(categoryOptions[0] || CATEGORIES[0]);
    setNewBaseUnit("TABLET");
    setNewMinStock(50);
    setNewUnits([
      { unit_name: "TABLET", conversion_factor: 1, price: 1000, is_base_unit: true },
      { unit_name: "STRIP", conversion_factor: 10, price: 9500, is_base_unit: false },
    ]);
    setIncludeInitBatch(true);
    setInitBatchNumber(`B-NEW-${new Date().toISOString().slice(0, 7).replace("-", "")}-01`);
    setInitExpiryDate("2027-08-31");
    setInitStockQty(100);
    setIsAddProductOpen(true);
  };

  const openRestockModal = (productId?: number) => {
    const targetId = productId || products[0]?.id || 0;
    const prod = products.find((p) => p.id === targetId);
    setRestockProductId(targetId);
    setRestockBatchNumber(
      `B-${(prod?.sku || "MED").replace(/[^A-Z0-9]/gi, "").slice(-3)}-${new Date()
        .toISOString()
        .slice(2, 7)
        .replace("-", "")}-01`
    );
    setRestockExpiry("2027-09-30");
    setRestockQty(100);
    setRestockNotes("Penerimaan barang dari PBF");
    setRestockSupplierId(0);
    setIsRestockOpen(true);
  };

  const openOpnameModal = (productId?: number, batchId?: number) => {
    const targetProd = products.find((p) => p.id === (productId || products[0]?.id)) || products[0];
    const targetBatch =
      targetProd?.batches.find((b) => b.id === batchId) || targetProd?.batches[0];
    setOpnameProductId(targetProd?.id || 0);
    setOpnameBatchId(targetBatch?.id || 0);
    setOpnameType("ADJUSTMENT_OUT");
    setOpnameQty(1);
    setOpnameNotes("Stock Opname / Audit fisik");
    setIsOpnameOpen(true);
  };

  const openEditProductModal = (product: Product) => {
    setEditingProduct(product);
    setEditName(product.name);
    setEditCategory(product.category);
    setEditMinStock(product.min_stock_alert);
    setEditPrices(Object.fromEntries(product.units.map((u) => [u.id, u.price])));
    setNewProdUnitName("");
    setNewProdUnitFactor(10);
    setNewProdUnitPrice(0);
  };

  /** Muat ulang produk setelah satuan diubah, dan segarkan modal edit. */
  const refreshEditingProduct = async (productId: number) => {
    const fresh = await getProducts();
    setProducts(fresh);
    const updated = fresh.find((p) => p.id === productId) || null;
    setEditingProduct(updated);
    if (updated) {
      setEditPrices((prev) => {
        const next: Record<number, number> = {};
        updated.units.forEach((u) => {
          next[u.id] = prev[u.id] ?? u.price;
        });
        return next;
      });
    }
  };

  const handleAddProductUnit = async () => {
    if (!editingProduct) return;
    setSubmitting(true);
    try {
      await addProductUnit(editingProduct.id, {
        unit_name: newProdUnitName,
        conversion_factor: newProdUnitFactor,
        price: newProdUnitPrice,
      });
      await refreshEditingProduct(editingProduct.id);
      showToast("success", `Satuan ${newProdUnitName} ditambahkan ke ${editingProduct.name}.`);
      setNewProdUnitName("");
      setNewProdUnitPrice(0);
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal menambah satuan.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteProductUnit = async (unitId: number, unitName: string) => {
    if (!editingProduct) return;
    setSubmitting(true);
    try {
      await deleteProductUnit(editingProduct.id, unitId);
      await refreshEditingProduct(editingProduct.id);
      showToast("success", `Satuan ${unitName} dihapus dari ${editingProduct.name}.`);
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal menghapus satuan.");
    } finally {
      setSubmitting(false);
    }
  };

  // ----- Kategori & Satuan (data master) -----
  const openMasterForm = (kind: MasterKind, item?: MasterItem) => {
    setMasterForm({ kind, item: item || null, name: item?.name || "", description: item?.description || "" });
  };

  const handleSaveMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!masterForm) return;
    const { kind, item, name, description } = masterForm;
    setSubmitting(true);
    try {
      const input = { name, description };
      if (kind === "category") {
        if (item) await updateCategory(item, input);
        else await createCategory(input);
      } else {
        if (item) await updateUnit(item, input);
        else await createUnit(input);
      }
      setMasterForm(null);
      await loadAllData();
      showToast("success", `${MASTER_LABEL[kind]} "${name.trim()}" berhasil ${item ? "diperbarui" : "ditambahkan"}.`);
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal menyimpan data.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleMaster = async (kind: MasterKind, item: MasterItem) => {
    try {
      if (kind === "category") await toggleCategoryStatus(item.id, !item.is_active);
      else await toggleUnitStatus(item.id, !item.is_active);
      await loadAllData();
      showToast(
        "success",
        `${MASTER_LABEL[kind]} ${item.name} ${item.is_active ? "dinonaktifkan" : "diaktifkan kembali"}.`
      );
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal mengubah status.");
    }
  };

  const handleDeleteMaster = async () => {
    if (!masterDeleting) return;
    const { kind, item } = masterDeleting;
    setSubmitting(true);
    try {
      if (kind === "category") await deleteCategory(item);
      else await deleteUnit(item);
      setMasterDeleting(null);
      await loadAllData();
      showToast("success", `${MASTER_LABEL[kind]} "${item.name}" berhasil dihapus.`);
    } catch (err: unknown) {
      setMasterDeleting(null);
      showToast("error", err instanceof Error ? err.message : "Gagal menghapus data.");
    } finally {
      setSubmitting(false);
    }
  };

  const openSupplierForm = (supplier?: Supplier) => {
    if (supplier) {
      setEditingSupplier(supplier);
      setSupplierForm({
        code: supplier.code,
        name: supplier.name,
        contact_person: supplier.contact_person || "",
        phone: supplier.phone || "",
        email: supplier.email || "",
        address: supplier.address || "",
        notes: supplier.notes || "",
      });
    } else {
      const nextNo =
        suppliers.reduce((max, sp) => {
          const n = parseInt(sp.code.replace(/\D/g, ""), 10);
          return Number.isFinite(n) && n > max ? n : max;
        }, 0) + 1;
      setEditingSupplier(null);
      setSupplierForm({ ...EMPTY_SUPPLIER_FORM, code: `SUP-${String(nextNo).padStart(3, "0")}` });
    }
    setIsSupplierFormOpen(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingSupplier) {
        await updateSupplier(editingSupplier.id, supplierForm);
      } else {
        await createSupplier(supplierForm);
      }
      setIsSupplierFormOpen(false);
      await loadAllData();
      showToast(
        "success",
        `Supplier "${supplierForm.name.trim()}" berhasil ${editingSupplier ? "diperbarui" : "ditambahkan"}.`
      );
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal menyimpan supplier.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleSupplier = async (supplier: Supplier) => {
    try {
      await toggleSupplierStatus(supplier.id, !supplier.is_active);
      await loadAllData();
      showToast(
        "success",
        `Supplier ${supplier.name} ${supplier.is_active ? "dinonaktifkan" : "diaktifkan kembali"}.`
      );
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal mengubah status supplier.");
    }
  };

  const handleDeleteSupplier = async () => {
    if (!deletingSupplier) return;
    setSubmitting(true);
    try {
      await deleteSupplier(deletingSupplier.id);
      const name = deletingSupplier.name;
      setDeletingSupplier(null);
      await loadAllData();
      showToast("success", `Supplier "${name}" berhasil dihapus.`);
    } catch (err: unknown) {
      setDeletingSupplier(null);
      showToast("error", err instanceof Error ? err.message : "Gagal menghapus supplier.");
    } finally {
      setSubmitting(false);
    }
  };

  const openAddStaffModal = () => {
    if (!canManageStaff) return;
    setStaffName("");
    setStaffEmail("");
    setStaffPassword("");
    setStaffRole("KASIR");
    setStaffShift("Shift Pagi");
    setIsAddStaffOpen(true);
  };

  const openEditStaffModal = (staff: AppUser) => {
    if (!canManageStaff) return;
    setEditingStaff(staff);
    setStaffName(staff.full_name);
    setStaffEmail(staff.email);
    setStaffPassword("");
    setStaffRole(staff.role);
    setStaffShift(staff.shift);
  };

  // ============================================================================
  // SUBMIT HANDLERS
  // ============================================================================
  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createProductWithUnits({
        sku: newSku,
        name: newName,
        category: newCategory,
        base_unit: newBaseUnit,
        min_stock_alert: newMinStock,
        units: newUnits,
        initial_batch: includeInitBatch
          ? {
              batch_number: initBatchNumber,
              expiry_date: initExpiryDate,
              stock_base_unit: initStockQty,
            }
          : undefined,
      });
      setIsAddProductOpen(false);
      await loadAllData();
      showToast("success", `Obat "${newName}" berhasil ditambahkan dan tersinkron ke Kasir & Inventaris.`);
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal menambah obat.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestockBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await addProductBatch({
        product_id: restockProductId,
        batch_number: restockBatchNumber,
        expiry_date: restockExpiry,
        quantity_base_unit: restockQty,
        notes: (() => {
          const sup = suppliers.find((sp) => sp.id === restockSupplierId);
          const base = restockNotes.trim();
          if (!sup) return base;
          return base ? `${base} (Supplier: ${sup.name})` : `Penerimaan dari ${sup.name}`;
        })(),
        supplier_id: restockSupplierId || null,
      });
      setIsRestockOpen(false);
      await loadAllData();
      showToast("success", `Batch ${restockBatchNumber.toUpperCase()} berhasil direstok (+${restockQty}).`);
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal melakukan restok batch.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpnameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await adjustBatchStock({
        product_id: opnameProductId,
        batch_id: opnameBatchId,
        adjustment_type: opnameType,
        quantity: opnameQty,
        notes: opnameNotes,
      });
      setIsOpnameOpen(false);
      await loadAllData();
      showToast("success", "Penyesuaian stok (Stock Opname) berhasil dicatat ke audit mutasi.");
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal melakukan stock opname.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSubmitting(true);
    try {
      await updateProduct(editingProduct.id, {
        name: editName,
        category: editCategory,
        min_stock_alert: editMinStock,
        unit_prices: editingProduct.units.map((u) => ({
          unit_id: u.id,
          price: editPrices[u.id] ?? u.price,
        })),
      });
      setEditingProduct(null);
      await loadAllData();
      showToast("success", `Data obat "${editName.trim()}" berhasil diperbarui.`);
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal memperbarui data obat.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchiveProduct = async () => {
    if (!archivingProduct) return;
    setSubmitting(true);
    try {
      await archiveProduct(archivingProduct.id);
      const name = archivingProduct.name;
      setArchivingProduct(null);
      await loadAllData();
      showToast("success", `Obat "${name}" dihapus dari katalog. Riwayat transaksinya tetap tersimpan.`);
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal menghapus obat.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageStaff) {
      showToast("error", "Hanya ADMIN yang dapat mengubah akun staf.");
      return;
    }
    setSubmitting(true);
    try {
      await createUser({
        full_name: staffName,
        email: staffEmail,
        password_hash: staffPassword,
        role: staffRole,
        shift: staffShift,
      });
      setIsAddStaffOpen(false);
      await loadAllData();
      showToast("success", `Akun staf "${staffName}" berhasil ditambahkan.`);
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal menambah staf.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageStaff) {
      showToast("error", "Hanya ADMIN yang dapat mengubah akun staf.");
      return;
    }
    if (!editingStaff) return;
    setSubmitting(true);
    try {
      await updateUser(editingStaff.id, {
        full_name: staffName,
        role: staffRole,
        shift: staffShift,
        password_hash: staffPassword || undefined,
      });
      setEditingStaff(null);
      await loadAllData();
      showToast("success", `Data staf "${staffName}" berhasil diperbarui.`);
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal memperbarui data staf.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStaffStatus = async (staff: AppUser) => {
    if (!canManageStaff) {
      showToast("error", "Hanya ADMIN yang dapat mengubah akun staf.");
      return;
    }
    if (currentUser && currentUser.id === staff.id) {
      showToast("error", "Anda tidak dapat menonaktifkan akun yang sedang login.");
      return;
    }
    try {
      await toggleUserStatus(staff.id, !staff.is_active);
      await loadAllData();
      showToast(
        "success",
        `Akun ${staff.full_name} berhasil ${!staff.is_active ? "diaktifkan" : "dinonaktifkan"}.`
      );
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Gagal mengubah status staf.");
    }
  };

  const opnameSelectedProduct = products.find((p) => p.id === opnameProductId);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background p-6 space-y-6">
      {/* Toast Feedback */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold shadow-xl backdrop-blur ${
            toast.type === "success"
              ? "border-emerald-500/30 bg-emerald-600 text-white"
              : "border-rose-500/30 bg-rose-600 text-white"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            Panel Admin &amp; Manajemen Apotek
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Kontrol terpusat katalog obat FEFO, riwayat struk transaksi, audit mutasi stok, dan hak akses staf.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadAllData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-emerald-600 ${refreshing ? "animate-spin" : ""}`} />
            Sinkronkan Data
          </button>
          <button
            type="button"
            onClick={() => openRestockModal()}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors"
          >
            <PackagePlus className="h-3.5 w-3.5" />
            Restok Batch FEFO
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto p-1.5 rounded-xl border border-border bg-card shadow-sm">
        {[
          { id: "overview", label: "Ringkasan KPI", icon: LayoutDashboard },
          { id: "products", label: "Kelola Obat & Restok", icon: Pill },
          { id: "suppliers", label: "Supplier", icon: Truck },
          { id: "masters", label: "Kategori & Satuan", icon: Tags },
          { id: "reports", label: "Laporan Penjualan", icon: BarChart3 },
          { id: "transactions", label: "Riwayat Transaksi", icon: Receipt },
          { id: "mutations", label: "Log Mutasi Stok", icon: History },
          { id: "staff", label: "Manajemen Staf", icon: Users },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as AdminTab)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                isActive
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-xl border border-border bg-card p-12 text-center text-xs text-muted-foreground">
          Memuat data sistem manajemen apotek...
        </div>
      ) : (
        <>
          {/* =================================================================
              TAB 1: RINGKASAN (OVERVIEW)
              ================================================================= */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* 4 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground">Total Omzet</span>
                    <TrendingUp className="h-4 w-4 text-emerald-600" />
                  </div>
                  <p className="text-2xl font-extrabold font-mono text-emerald-600">
                    {formatRupiah(overviewStats.totalRevenue)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Akumulasi dari {overviewStats.totalTransactions} transaksi selesai
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground">Jumlah Transaksi</span>
                    <ShoppingBag className="h-4 w-4 text-sky-600" />
                  </div>
                  <p className="text-2xl font-extrabold font-mono text-foreground">
                    {overviewStats.totalTransactions}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Rata-rata{" "}
                    <span className="font-mono font-semibold text-foreground">
                      {formatRupiah(
                        overviewStats.totalTransactions > 0
                          ? Math.round(overviewStats.totalRevenue / overviewStats.totalTransactions)
                          : 0
                      )}
                    </span>{" "}
                    / struk
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Total Obat (SKU) &amp; Unit
                    </span>
                    <Package className="h-4 w-4 text-emerald-600" />
                  </div>
                  <p className="text-2xl font-extrabold font-mono text-foreground">
                    {overviewStats.totalSku}{" "}
                    <span className="text-xs font-semibold text-muted-foreground">SKU</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    <span className="font-mono font-semibold text-foreground">
                      {overviewStats.totalBaseUnits.toLocaleString("id-ID")}
                    </span>{" "}
                    total unit dasar tercatat
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-rose-500/20 bg-rose-500/5 shadow-sm space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                      Alert Batch &amp; Stok
                    </span>
                    <AlertTriangle className="h-4 w-4 text-rose-600" />
                  </div>
                  <p className="text-2xl font-extrabold font-mono text-rose-600">
                    {overviewStats.totalAlertCount}
                  </p>
                  <p className="text-[11px] text-rose-600/80 font-medium">
                    {overviewStats.criticalOrExpiredBatches} batch kritis/ED &bull;{" "}
                    {overviewStats.lowStockProducts} stok menipis
                  </p>
                </div>
              </div>

              {/* Payment Method Distribution + Priority FEFO */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Payment Distribution */}
                <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
                  <div>
                    <h2 className="text-sm font-bold text-foreground">Distribusi Metode Pembayaran</h2>
                    <p className="text-[11px] text-muted-foreground">
                      Proporsi omzet berdasarkan kanal pembayaran kasir
                    </p>
                  </div>

                  <div className="space-y-4 pt-1">
                    {overviewStats.paymentBreakdown.map((item) => {
                      const barColor =
                        item.method === "TUNAI"
                          ? "bg-emerald-600"
                          : item.method === "QRIS"
                          ? "bg-sky-600"
                          : "bg-indigo-600";
                      return (
                        <div key={item.method} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-foreground">
                              {item.method}{" "}
                              <span className="text-[11px] font-normal text-muted-foreground">
                                ({item.count} trx)
                              </span>
                            </span>
                            <span className="font-mono font-bold text-foreground">
                              {formatRupiah(item.amount)}{" "}
                              <span className="text-muted-foreground font-normal">({item.pct}%)</span>
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                              style={{ width: `${item.pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Priority FEFO / Low Stock */}
                <div className="lg:col-span-2 rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-foreground">
                        Obat Prioritas FEFO &amp; Stok Menipis
                      </h2>
                      <p className="text-[11px] text-muted-foreground">
                        Batch kedaluwarsa/kritis tidak boleh dijual dan perlu opname pemusnahan atau restok.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("products")}
                      className="text-xs font-semibold text-emerald-600 hover:underline"
                    >
                      Kelola Semua &rarr;
                    </button>
                  </div>

                  {overviewStats.priorityAlerts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-muted-foreground border border-dashed border-border rounded-lg">
                      Semua batch obat dalam kondisi aman dan di atas batas buffer minimum.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-muted/50 text-[10px] uppercase font-bold text-muted-foreground">
                          <tr>
                            <th className="px-3 py-2 rounded-l-md">Obat</th>
                            <th className="px-3 py-2">Status / Peringatan</th>
                            <th className="px-3 py-2 text-right rounded-r-md">Aksi Cepat</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {overviewStats.priorityAlerts.slice(0, 5).map((alert, idx) => (
                            <tr key={`${alert.product.id}-${alert.batchNumber || "low"}-${idx}`}>
                              <td className="px-3 py-2.5">
                                <div className="font-bold text-foreground">{alert.product.name}</div>
                                <div className="text-[10px] font-mono text-muted-foreground">
                                  {alert.product.sku}
                                </div>
                              </td>
                              <td className="px-3 py-2.5">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold ${
                                    alert.severity === "EXPIRED" || alert.severity === "CRITICAL"
                                      ? "bg-rose-500/10 text-rose-600 border-rose-500/30"
                                      : "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30"
                                  }`}
                                >
                                  {alert.reason}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                {alert.severity === "LOW" ? (
                                  <button
                                    type="button"
                                    onClick={() => openRestockModal(alert.product.id)}
                                    className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                                  >
                                    + Restok
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const matchedBatch = alert.product.batches.find(
                                        (b) => b.batch_number === alert.batchNumber
                                      );
                                      openOpnameModal(alert.product.id, matchedBatch?.id);
                                    }}
                                    className="px-2.5 py-1 rounded-md border border-border bg-background hover:bg-muted text-foreground text-[11px] font-semibold"
                                  >
                                    Opname
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* 5 Latest Transactions */}
              <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-foreground">5 Transaksi Terakhir</h2>
                    <p className="text-[11px] text-muted-foreground">
                      Klik &ldquo;Struk&rdquo; untuk melihat rincian &amp; mencetak ulang struk termal.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("transactions")}
                    className="text-xs font-semibold text-emerald-600 hover:underline"
                  >
                    Lihat Semua Riwayat &rarr;
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 border-b border-border text-[10px] uppercase font-bold text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2.5">Invoice</th>
                        <th className="px-3 py-2.5">Waktu</th>
                        <th className="px-3 py-2.5">Pelanggan</th>
                        <th className="px-3 py-2.5">Kasir</th>
                        <th className="px-3 py-2.5">Metode</th>
                        <th className="px-3 py-2.5 text-right">Total</th>
                        <th className="px-3 py-2.5 text-right">Struk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {transactions.slice(0, 5).map((tx) => (
                        <tr key={tx.id} className="hover:bg-muted/30">
                          <td className="px-3 py-2.5 font-mono font-bold text-foreground">
                            {tx.invoice_number}
                          </td>
                          <td className="px-3 py-2.5 text-muted-foreground">
                            {formatDateTimeID(tx.created_at)}
                          </td>
                          <td className="px-3 py-2.5 text-foreground">{tx.customer_name}</td>
                          <td className="px-3 py-2.5 text-muted-foreground">
                            {tx.cashier_name || "-"}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="px-2 py-0.5 rounded bg-muted font-mono text-[10px] font-bold">
                              {tx.payment_method}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-600">
                            {formatRupiah(tx.total_amount)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setReceiptTx(tx)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border bg-background hover:bg-muted text-[11px] font-semibold"
                            >
                              <Eye className="h-3 w-3 text-emerald-600" />
                              Struk
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 2: KELOLA OBAT & RESTOK BATCH FEFO
              ================================================================= */}
          {activeTab === "products" && (
            <div className="space-y-4">
              {/* Action Toolbar */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-3.5 rounded-xl border border-border bg-card shadow-sm">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Cari nama obat, SKU, kategori, atau nomor batch..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-input bg-background text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={openAddProductModal}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
                  >
                    <Plus className="h-4 w-4" />
                    Tambah Obat Baru
                  </button>
                  <button
                    type="button"
                    onClick={() => openRestockModal()}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-emerald-600/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold"
                  >
                    <PackagePlus className="h-4 w-4" />
                    Restok Batch FEFO
                  </button>
                  <button
                    type="button"
                    onClick={() => openOpnameModal()}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-border bg-background hover:bg-muted text-foreground text-xs font-semibold"
                  >
                    <SlidersHorizontal className="h-4 w-4 text-amber-600" />
                    Stock Opname
                  </button>
                </div>
              </div>

              {/* Products Table */}
              <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[10px] font-bold tracking-wider">
                      <tr>
                        <th className="px-4 py-3">Obat &amp; SKU</th>
                        <th className="px-4 py-3">Total Stok</th>
                        <th className="px-4 py-3">Multi-Satuan &amp; Harga</th>
                        <th className="px-4 py-3">Batch FEFO</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredProducts.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                            Tidak ada obat yang cocok dengan pencarian.
                          </td>
                        </tr>
                      ) : (
                        filteredProducts.map((p) => {
                          const saleableStock = getSaleableStockBase(p.batches);
                          const isLow = saleableStock <= p.min_stock_alert;
                          return (
                            <tr key={p.id} className="hover:bg-muted/20">
                              <td className="px-4 py-3.5 align-top">
                                <div className="font-bold text-foreground text-sm">{p.name}</div>
                                <div className="flex items-center gap-1.5 mt-1">
                                  <span className="font-mono text-[10px] bg-muted px-1.5 py-0.5 rounded text-muted-foreground">
                                    {p.sku}
                                  </span>
                                  <span className="text-[11px] text-muted-foreground">{p.category}</span>
                                </div>
                              </td>
                              <td className="px-4 py-3.5 align-top">
                                <div
                                  className={`font-mono font-bold text-sm ${
                                    isLow ? "text-rose-600" : "text-foreground"
                                  }`}
                                >
                                  {p.total_stock_base.toLocaleString("id-ID")} {p.base_unit}
                                </div>
                                <div className="text-[11px] text-muted-foreground mt-0.5">
                                  &asymp; {formatStockHierarchy(p.total_stock_base, p.units)}
                                </div>
                                {saleableStock !== p.total_stock_base && (
                                  <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400 mt-0.5">
                                    Layak jual: {saleableStock.toLocaleString("id-ID")} {p.base_unit}
                                  </div>
                                )}
                                {isLow && (
                                  <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 text-[10px] font-semibold">
                                    Min Buffer: {p.min_stock_alert}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 align-top">
                                <div className="space-y-1 min-w-[160px]">
                                  {p.units.map((u) => (
                                    <div key={u.id} className="flex items-center justify-between gap-3">
                                      <span className="text-muted-foreground">
                                        {u.unit_name} ({u.conversion_factor})
                                      </span>
                                      <span className="font-mono font-semibold text-foreground">
                                        {formatRupiah(u.price)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </td>
                              <td className="px-4 py-3.5 align-top">
                                <div className="space-y-1.5 min-w-[240px]">
                                  {p.batches.length === 0 ? (
                                    <span className="text-muted-foreground italic">Belum ada batch</span>
                                  ) : (
                                    p.batches.map((b) => {
                                      const exp = getExpiryStatus(b.expiry_date);
                                      return (
                                        <div
                                          key={b.id}
                                          className="flex items-center justify-between gap-2 p-2 rounded-lg border border-border bg-background"
                                        >
                                          <div>
                                            <div className="font-mono font-semibold text-[11px] text-foreground">
                                              {b.batch_number}
                                            </div>
                                            <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                              <Calendar className="h-3 w-3" />
                                              {b.expiry_date}
                                            </div>
                                          </div>
                                          <div className="text-right">
                                            <span
                                              className={`inline-block px-1.5 py-0.5 rounded text-[10px] border ${exp.badgeClass}`}
                                            >
                                              {exp.label}
                                            </span>
                                            <div className="font-mono font-bold text-[11px] text-foreground mt-0.5">
                                              {b.stock_base_unit} {p.base_unit}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-3.5 align-top text-right">
                                <div className="flex flex-col items-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openRestockModal(p.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                                  >
                                    <PackagePlus className="h-3.5 w-3.5" />
                                    Restok
                                  </button>
                                  <button
                                    type="button"
                                    disabled={p.batches.length === 0}
                                    onClick={() => openOpnameModal(p.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border bg-background hover:bg-muted disabled:opacity-40 text-foreground text-[11px] font-semibold"
                                  >
                                    <SlidersHorizontal className="h-3.5 w-3.5 text-amber-600" />
                                    Opname
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditProductModal(p)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border bg-background hover:bg-muted text-foreground text-[11px] font-semibold"
                                  >
                                    <Pencil className="h-3.5 w-3.5 text-sky-600" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setArchivingProduct(p)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-rose-500/30 bg-rose-500/5 hover:bg-rose-500/10 text-rose-600 text-[11px] font-semibold"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Hapus
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              TAB: KATEGORI & SATUAN (DATA MASTER)
              ================================================================= */}
          {activeTab === "masters" && (
            <div className="space-y-4">
              {masterLoadError && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{masterLoadError}</span>
                </div>
              )}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border">
                    <div>
                      <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <Tags className="h-4 w-4 text-emerald-600" />
                        Kategori Obat
                      </h2>
                      <p className="text-[11px] text-muted-foreground">Pilihan kategori pada form obat dan filter di halaman Kasir.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openMasterForm("category")}
                      disabled={Boolean(masterLoadError)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold shadow-sm whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah Kategori
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[10px] font-bold tracking-wider">
                        <tr>
                          <th className="px-4 py-2.5">Nama</th>
                          <th className="px-4 py-2.5 text-right">Dipakai</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {categories.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                              Belum ada data.
                            </td>
                          </tr>
                        ) : (
                          categories.map((m) => {
                            const used = masterUsage.category[m.name] || 0;
                            return (
                              <tr key={m.id} className={`hover:bg-muted/20 ${m.is_active ? "" : "opacity-60"}`}>
                                <td className="px-4 py-2.5 align-top">
                                  <div className="font-semibold text-foreground">{m.name}</div>
                                  {m.description && (
                                    <div className="text-[11px] text-muted-foreground">{m.description}</div>
                                  )}
                                </td>
                                <td className="px-4 py-2.5 align-top text-right font-mono text-muted-foreground whitespace-nowrap">
                                  {used} obat
                                </td>
                                <td className="px-4 py-2.5 align-top">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      m.is_active
                                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                        : "bg-rose-500/10 text-rose-600"
                                    }`}
                                  >
                                    {m.is_active ? "Aktif" : "Nonaktif"}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 align-top text-right">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      aria-label={`Edit ${m.name}`}
                                      title="Edit"
                                      onClick={() => openMasterForm("category", m)}
                                      className="p-1.5 rounded-md border border-border bg-background hover:bg-muted"
                                    >
                                      <Pencil className="h-3.5 w-3.5 text-sky-600" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`${m.is_active ? "Nonaktifkan" : "Aktifkan"} ${m.name}`}
                                      title={m.is_active ? "Nonaktifkan" : "Aktifkan"}
                                      onClick={() => handleToggleMaster("category", m)}
                                      className={`p-1.5 rounded-md border ${
                                        m.is_active
                                          ? "border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10"
                                          : "border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10"
                                      }`}
                                    >
                                      <Power className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Hapus ${m.name}`}
                                      title="Hapus"
                                      onClick={() => setMasterDeleting({ kind: "category", item: m })}
                                      className="p-1.5 rounded-md border border-rose-500/30 bg-rose-500/5 hover:bg-rose-500/10 text-rose-600"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border">
                    <div>
                      <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <Ruler className="h-4 w-4 text-emerald-600" />
                        Satuan Kemasan
                      </h2>
                      <p className="text-[11px] text-muted-foreground">Pilihan satuan dasar & kemasan (tablet, strip, box, dst).</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openMasterForm("unit")}
                      disabled={Boolean(masterLoadError)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold shadow-sm whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah Satuan
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[10px] font-bold tracking-wider">
                        <tr>
                          <th className="px-4 py-2.5">Nama</th>
                          <th className="px-4 py-2.5 text-right">Dipakai</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {units.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                              Belum ada data.
                            </td>
                          </tr>
                        ) : (
                          units.map((m) => {
                            const used = masterUsage.unit[m.name.toUpperCase()] || 0;
                            return (
                              <tr key={m.id} className={`hover:bg-muted/20 ${m.is_active ? "" : "opacity-60"}`}>
                                <td className="px-4 py-2.5 align-top">
                                  <div className="font-semibold text-foreground font-mono">{m.name}</div>
                                  {m.description && (
                                    <div className="text-[11px] text-muted-foreground">{m.description}</div>
                                  )}
                                </td>
                                <td className="px-4 py-2.5 align-top text-right font-mono text-muted-foreground whitespace-nowrap">
                                  {used} obat
                                </td>
                                <td className="px-4 py-2.5 align-top">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      m.is_active
                                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                        : "bg-rose-500/10 text-rose-600"
                                    }`}
                                  >
                                    {m.is_active ? "Aktif" : "Nonaktif"}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 align-top text-right">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      aria-label={`Edit ${m.name}`}
                                      title="Edit"
                                      onClick={() => openMasterForm("unit", m)}
                                      className="p-1.5 rounded-md border border-border bg-background hover:bg-muted"
                                    >
                                      <Pencil className="h-3.5 w-3.5 text-sky-600" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`${m.is_active ? "Nonaktifkan" : "Aktifkan"} ${m.name}`}
                                      title={m.is_active ? "Nonaktifkan" : "Aktifkan"}
                                      onClick={() => handleToggleMaster("unit", m)}
                                      className={`p-1.5 rounded-md border ${
                                        m.is_active
                                          ? "border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10"
                                          : "border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10"
                                      }`}
                                    >
                                      <Power className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Hapus ${m.name}`}
                                      title="Hapus"
                                      onClick={() => setMasterDeleting({ kind: "unit", item: m })}
                                      className="p-1.5 rounded-md border border-rose-500/30 bg-rose-500/5 hover:bg-rose-500/10 text-rose-600"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Kategori atau satuan yang masih dipakai obat tidak bisa dihapus, cukup dinonaktifkan agar tidak muncul
                di pilihan. Mengganti nama kategori otomatis ikut mengganti kategori pada obat yang memakainya.
              </p>
            </div>
          )}

          {/* =================================================================
              TAB: SUPPLIER (DATA MASTER PBF / DISTRIBUTOR)
              ================================================================= */}
          {activeTab === "suppliers" && (
            <div className="space-y-4">
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-3.5 rounded-xl border border-border bg-card shadow-sm">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    value={supplierSearch}
                    onChange={(e) => setSupplierSearch(e.target.value)}
                    placeholder="Cari kode, nama supplier, kontak, telepon, atau alamat..."
                    aria-label="Cari supplier"
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-input bg-background text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                    {activeSuppliers.length}/{suppliers.length} supplier aktif
                  </span>
                  <button
                    type="button"
                    onClick={() => openSupplierForm()}
                    disabled={Boolean(supplierLoadError)}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold shadow-sm"
                  >
                    <Plus className="h-4 w-4" />
                    Tambah Supplier
                  </button>
                </div>
              </div>

              {supplierLoadError && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{supplierLoadError}</span>
                </div>
              )}

              <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[10px] font-bold tracking-wider">
                      <tr>
                        <th className="px-4 py-3">Supplier</th>
                        <th className="px-4 py-3">Kontak</th>
                        <th className="px-4 py-3">Alamat &amp; Catatan</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredSuppliers.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                            {suppliers.length === 0
                              ? "Belum ada data supplier. Klik \"Tambah Supplier\" untuk menambahkan PBF / distributor."
                              : "Tidak ada supplier yang cocok dengan pencarian."}
                          </td>
                        </tr>
                      ) : (
                        filteredSuppliers.map((sp) => (
                          <tr key={sp.id} className={`hover:bg-muted/20 ${sp.is_active ? "" : "opacity-60"}`}>
                            <td className="px-4 py-3.5 align-top">
                              <div className="font-bold text-foreground text-sm">{sp.name}</div>
                              <span className="inline-block mt-1 font-mono text-[10px] bg-muted px-1.5 py-0.5 rounded text-muted-foreground">
                                {sp.code}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 align-top space-y-0.5">
                              <div className="text-foreground">{sp.contact_person || "-"}</div>
                              {sp.phone && <div className="font-mono text-muted-foreground">{sp.phone}</div>}
                              {sp.email && <div className="font-mono text-muted-foreground">{sp.email}</div>}
                            </td>
                            <td className="px-4 py-3.5 align-top max-w-[320px]">
                              <div className="text-foreground">{sp.address || "-"}</div>
                              {sp.notes && <div className="text-[11px] text-muted-foreground mt-0.5">{sp.notes}</div>}
                            </td>
                            <td className="px-4 py-3.5 align-top">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  sp.is_active
                                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                    : "bg-rose-500/10 text-rose-600"
                                }`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${sp.is_active ? "bg-emerald-500" : "bg-rose-500"}`} />
                                {sp.is_active ? "Aktif" : "Nonaktif"}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 align-top text-right">
                              <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openSupplierForm(sp)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border bg-background hover:bg-muted text-[11px] font-semibold"
                                >
                                  <Pencil className="h-3 w-3 text-sky-600" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleSupplier(sp)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-[11px] font-semibold ${
                                    sp.is_active
                                      ? "border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10"
                                      : "border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10"
                                  }`}
                                >
                                  <Power className="h-3 w-3" />
                                  {sp.is_active ? "Nonaktifkan" : "Aktifkan"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingSupplier(sp)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-rose-500/30 bg-rose-500/5 hover:bg-rose-500/10 text-rose-600 text-[11px] font-semibold"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Hapus
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              TAB: LAPORAN PENJUALAN
              ================================================================= */}
          {activeTab === "reports" && (
            <div className="space-y-4">
              {/* Filter periode */}
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 p-3.5 rounded-xl border border-border bg-card shadow-sm">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1">
                    <label htmlFor="report-from" className="text-[11px] font-semibold text-muted-foreground">
                      Dari tanggal
                    </label>
                    <input
                      id="report-from"
                      type="date"
                      value={reportFrom}
                      onChange={(e) => setReportFrom(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-input bg-background text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="report-to" className="text-[11px] font-semibold text-muted-foreground">
                      Sampai tanggal
                    </label>
                    <input
                      id="report-to"
                      type="date"
                      value={reportTo}
                      onChange={(e) => setReportTo(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-input bg-background text-xs font-mono"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: "today", label: "Hari ini" },
                      { id: "7d", label: "7 hari" },
                      { id: "month", label: "Bulan ini" },
                      { id: "lastMonth", label: "Bulan lalu" },
                    ].map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setReportPreset(preset.id as "today" | "7d" | "month" | "lastMonth")}
                        className="h-9 px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExportReportExcel}
                  disabled={salesReport.count === 0 || exporting}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold shadow-sm"
                >
                  <Download className="h-4 w-4" />
                  {exporting ? "Menyiapkan file..." : "Ekspor Excel (.xlsx)"}
                </button>
              </div>

              {/* Ringkasan angka */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: "Total omzet", value: formatRupiah(salesReport.revenue) },
                  { label: "Jumlah transaksi", value: salesReport.count.toLocaleString("id-ID") },
                  { label: "Rata-rata per transaksi", value: formatRupiah(salesReport.average) },
                  { label: "Racikan terjual", value: `${salesReport.racikanCount.toLocaleString("id-ID")} item` },
                ].map((card) => (
                  <div key={card.label} className="rounded-xl border border-border bg-card p-4 shadow-sm">
                    <div className="text-[11px] font-semibold text-muted-foreground">{card.label}</div>
                    <div className="mt-1 text-lg font-bold font-mono text-foreground">{card.value}</div>
                  </div>
                ))}
              </div>

              {salesReport.count === 0 ? (
                <div className="rounded-xl border border-border bg-card p-10 text-center text-xs text-muted-foreground">
                  Belum ada transaksi pada periode {formatDateID(salesReport.from)} &ndash; {formatDateID(salesReport.to)}.
                  Coba pilih rentang tanggal lain.
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
                  {/* Penjualan harian */}
                  <div className="xl:col-span-3 rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                    <div className="px-4 py-3 border-b border-border">
                      <h3 className="text-sm font-bold text-foreground">Penjualan harian</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[10px] font-bold tracking-wider">
                          <tr>
                            <th className="px-4 py-2.5">Tanggal</th>
                            <th className="px-4 py-2.5 text-right">Transaksi</th>
                            <th className="px-4 py-2.5 text-right">Omzet</th>
                            <th className="px-4 py-2.5 w-[35%]"><span className="sr-only">Proporsi</span></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {salesReport.daily.map((d) => (
                            <tr key={d.date}>
                              <td className="px-4 py-2.5 text-foreground">{formatDateID(d.date)}</td>
                              <td className="px-4 py-2.5 text-right font-mono">{d.count}</td>
                              <td className="px-4 py-2.5 text-right font-mono font-semibold text-foreground">
                                {formatRupiah(d.revenue)}
                              </td>
                              <td className="px-4 py-2.5">
                                <div className="h-2 rounded-full bg-muted overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-emerald-600"
                                    style={{
                                      width: `${salesReport.maxDailyRevenue > 0 ? Math.max(2, (d.revenue / salesReport.maxDailyRevenue) * 100) : 0}%`,
                                    }}
                                  />
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="xl:col-span-2 space-y-4">
                    {/* Metode pembayaran */}
                    <div className="rounded-xl border border-border bg-card shadow-sm p-4 space-y-3">
                      <h3 className="text-sm font-bold text-foreground">Metode pembayaran</h3>
                      {salesReport.payments.map((pm) => (
                        <div key={pm.method} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-foreground">
                              {pm.method} <span className="text-muted-foreground font-normal">({pm.count} trx)</span>
                            </span>
                            <span className="font-mono text-foreground">
                              {formatRupiah(pm.amount)} &middot; {pm.pct}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pm.pct}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Obat terlaris */}
                    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                      <div className="px-4 py-3 border-b border-border">
                        <h3 className="text-sm font-bold text-foreground">10 item terlaris (berdasarkan omzet)</h3>
                      </div>
                      <ol className="divide-y divide-border">
                        {salesReport.topProducts.map((tp, idx) => (
                          <li key={`${tp.type}-${tp.name}`} className="flex items-start justify-between gap-3 px-4 py-2.5 text-xs">
                            <div className="flex items-start gap-2 min-w-0">
                              <span className="w-5 shrink-0 font-mono text-muted-foreground">{idx + 1}.</span>
                              <div className="min-w-0">
                                <div className="font-semibold text-foreground truncate">
                                  {tp.name}
                                  {tp.type === "RACIKAN" && (
                                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[10px] font-semibold">
                                      Racikan
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  {Object.entries(tp.qtyByUnit)
                                    .map(([unit, qty]) => `${qty} ${unit}`)
                                    .join(", ")}
                                </div>
                              </div>
                            </div>
                            <span className="font-mono font-semibold text-foreground whitespace-nowrap">
                              {formatRupiah(tp.revenue)}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =================================================================
              TAB 3: RIWAYAT TRANSAKSI
              ================================================================= */}
          {activeTab === "transactions" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-border bg-card shadow-sm">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Cari nomor invoice, nama pasien/pelanggan, atau kasir..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-input bg-background text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  {(["ALL", "TUNAI", "QRIS", "TRANSFER"] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setTxPaymentFilter(method)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        txPaymentFilter === method
                          ? "bg-emerald-600 text-white"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {method === "ALL" ? "Semua" : method}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[10px] font-bold tracking-wider">
                      <tr>
                        <th className="px-4 py-3">Invoice</th>
                        <th className="px-4 py-3">Waktu</th>
                        <th className="px-4 py-3">Pelanggan</th>
                        <th className="px-4 py-3">Kasir</th>
                        <th className="px-4 py-3">Metode Bayar</th>
                        <th className="px-4 py-3 text-right">Total</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredTransactions.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                            Belum ada transaksi yang sesuai filter.
                          </td>
                        </tr>
                      ) : (
                        filteredTransactions.map((tx) => (
                          <tr key={tx.id} className="hover:bg-muted/30">
                            <td className="px-4 py-3 font-mono font-bold text-foreground">
                              {tx.invoice_number}
                            </td>
                            <td className="px-4 py-3 text-muted-foreground">
                              {formatDateTimeID(tx.created_at)}
                            </td>
                            <td className="px-4 py-3 font-medium text-foreground">
                              {tx.customer_name}
                            </td>
                            <td className="px-4 py-3 text-muted-foreground">
                              {tx.cashier_name || "Apoteker / Kasir"}
                            </td>
                            <td className="px-4 py-3">
                              <span className="px-2 py-0.5 rounded bg-muted font-mono text-[10px] font-bold text-foreground">
                                {tx.payment_method}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-emerald-600">
                              {formatRupiah(tx.total_amount)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => setReceiptTx(tx)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs"
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                Detail / Struk
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 4: LOG MUTASI STOK
              ================================================================= */}
          {activeTab === "mutations" && (
            <div className="space-y-4">
              <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 p-3.5 rounded-xl border border-border bg-card shadow-sm">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    value={mutSearch}
                    onChange={(e) => setMutSearch(e.target.value)}
                    placeholder="Cari nama obat, no. batch, atau catatan mutasi..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-input bg-background text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                  {(
                    [
                      { id: "ALL", label: "Semua" },
                      { id: "SALE", label: "Penjualan" },
                      { id: "SALE_RACIKAN", label: "Racikan" },
                      { id: "PURCHASE_RECEIPT", label: "Restok" },
                      { id: "ADJUSTMENT_IN", label: "Opname (+)" },
                      { id: "ADJUSTMENT_OUT", label: "Opname (-)" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setMutTypeFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        mutTypeFilter === f.id
                          ? "bg-emerald-600 text-white"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[10px] font-bold tracking-wider">
                      <tr>
                        <th className="px-4 py-3">Waktu</th>
                        <th className="px-4 py-3">Obat</th>
                        <th className="px-4 py-3">No. Batch</th>
                        <th className="px-4 py-3">Tipe Mutasi</th>
                        <th className="px-4 py-3 text-right">Sebelum &rarr; Delta &rarr; Sesudah</th>
                        <th className="px-4 py-3">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredMutations.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                            Belum ada log mutasi stok yang sesuai.
                          </td>
                        </tr>
                      ) : (
                        filteredMutations.map((m) => {
                          const badge = getMutationBadge(m.mutation_type);
                          const isPositive = m.quantity_delta >= 0;
                          return (
                            <tr key={m.id} className="hover:bg-muted/30">
                              <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                                {formatDateTimeID(m.created_at)}
                              </td>
                              <td className="px-4 py-3">
                                <div className="font-bold text-foreground">{m.product_name}</div>
                                <div className="text-[10px] font-mono text-muted-foreground">
                                  {m.product_sku}
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono font-semibold text-foreground">
                                {m.batch_number}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-foreground whitespace-nowrap">
                                {m.stock_before} &rarr;{" "}
                                <span className={`font-extrabold ${isPositive ? "text-emerald-600" : "text-rose-600"}`}>
                                  {isPositive ? `+${m.quantity_delta}` : m.quantity_delta}
                                </span>{" "}
                                &rarr; <span className="font-bold">{m.stock_after}</span>
                              </td>
                              <td className="px-4 py-3 text-muted-foreground max-w-xs truncate">
                                {m.notes || "-"}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 5: MANAJEMEN STAF
              ================================================================= */}
          {activeTab === "staff" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-border bg-card shadow-sm">
                <div>
                  <h2 className="text-sm font-bold text-foreground">Daftar Pengguna &amp; Hak Akses</h2>
                  <p className="text-[11px] text-muted-foreground">
                    {canManageStaff
                      ? "Kelola akun Admin, Apoteker, dan Kasir beserta pembagian shift kerja."
                      : "Mode hanya baca. Hanya ADMIN yang dapat mengubah akun staf."}{" "}
                    <span className="font-semibold text-foreground">
                      {overviewStats.activeStaff}/{staffList.length} akun aktif.
                    </span>
                  </p>
                </div>
                {canManageStaff && (
                  <button
                    type="button"
                    onClick={openAddStaffModal}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
                  >
                    <UserPlus className="h-4 w-4" />
                    Tambah Staf
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[10px] font-bold tracking-wider">
                      <tr>
                        <th className="px-4 py-3">Nama Lengkap</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Shift</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {staffList.map((staff) => {
                        const isSelf = currentUser?.id === staff.id;
                        return (
                          <tr key={staff.id} className="hover:bg-muted/30">
                            <td className="px-4 py-3 font-bold text-foreground">
                              {staff.full_name}
                              {isSelf && (
                                <span className="ml-2 text-[10px] font-semibold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                                  Anda
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono text-muted-foreground">{staff.email}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-block px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${getRoleBadge(
                                  staff.role
                                )}`}
                              >
                                {staff.role}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-foreground">{staff.shift}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  staff.is_active
                                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                    : "bg-rose-500/10 text-rose-600"
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    staff.is_active ? "bg-emerald-500" : "bg-rose-500"
                                  }`}
                                />
                                {staff.is_active ? "Aktif" : "Nonaktif"}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              {canManageStaff ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openEditStaffModal(staff)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border bg-background hover:bg-muted text-[11px] font-semibold"
                                  >
                                    <Pencil className="h-3 w-3 text-sky-600" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSelf}
                                    onClick={() => handleToggleStaffStatus(staff)}
                                    title={
                                      isSelf
                                        ? "Tidak dapat menonaktifkan akun Anda sendiri"
                                        : staff.is_active
                                        ? "Nonaktifkan Staf"
                                        : "Aktifkan Staf"
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-[11px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed ${
                                      staff.is_active
                                        ? "border-rose-500/30 text-rose-600 hover:bg-rose-500/10"
                                        : "border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10"
                                    }`}
                                  >
                                    <Power className="h-3 w-3" />
                                    {staff.is_active ? "Nonaktifkan" : "Aktifkan"}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[11px] text-muted-foreground">Hanya baca</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* =====================================================================
          MODAL: RECEIPT PREVIEW
          ===================================================================== */}
      <ReceiptModal
        isOpen={Boolean(receiptTx)}
        onClose={() => setReceiptTx(null)}
        transaction={receiptTx}
      />

      {/* =====================================================================
          MODAL: TAMBAH OBAT BARU
          ===================================================================== */}
      {isAddProductOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/30">
              <div>
                <h3 className="text-base font-bold text-foreground">Tambah Obat Baru (Multi-Satuan)</h3>
                <p className="text-xs text-muted-foreground">
                  Otomatis tersinkron ke halaman Kasir (POS) dan Inventaris FEFO.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddProductOpen(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Kode SKU</label>
                  <input
                    type="text"
                    required
                    value={newSku}
                    onChange={(e) => setNewSku(e.target.value)}
                    placeholder="MED-007"
                    className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs font-mono uppercase"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-foreground">Nama Obat</label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Contoh: Omeprazole 20mg"
                    className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Kategori</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-input bg-background text-xs"
                  >
                    {categoryOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Satuan Dasar</label>
                  <select
                    required
                    value={newBaseUnit}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewBaseUnit(val);
                      setNewUnits((prev) =>
                        prev.map((u) => (u.is_base_unit ? { ...u, unit_name: val } : u))
                      );
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-input bg-background text-xs font-mono"
                  >
                    {(unitOptions.includes(newBaseUnit) ? unitOptions : [newBaseUnit, ...unitOptions]).map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Min Buffer Alert</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={newMinStock}
                    onChange={(e) => setNewMinStock(parseInt(e.target.value) || 0)}
                    className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs font-mono"
                  />
                </div>
              </div>

              {/* Multi-unit config */}
              <div className="space-y-2 pt-2 border-t border-border">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-foreground">
                    Konfigurasi Multi-Satuan &amp; Harga Jual
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setNewUnits((prev) => [
                        ...prev,
                        { unit_name: "BOX", conversion_factor: 100, price: 85000, is_base_unit: false },
                      ])
                    }
                    className="text-xs font-semibold text-emerald-600 hover:underline flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Satuan
                  </button>
                </div>

                <div className="space-y-2">
                  {newUnits.map((unit, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-lg border border-border bg-muted/20"
                    >
                      <div className="col-span-4">
                        <label className="text-[10px] text-muted-foreground block">Nama Satuan</label>
                        <select
                          required
                          disabled={unit.is_base_unit}
                          value={unit.unit_name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNewUnits((prev) =>
                              prev.map((u, i) => (i === idx ? { ...u, unit_name: val } : u))
                            );
                          }}
                          className="w-full h-8 px-1.5 rounded border border-input bg-background text-xs font-mono disabled:opacity-60"
                        >
                          {(unitOptions.includes(unit.unit_name) ? unitOptions : [unit.unit_name, ...unitOptions]).map(
                            (u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            )
                          )}
                        </select>
                      </div>
                      <div className="col-span-3">
                        <label className="text-[10px] text-muted-foreground block">
                          Konversi ({newBaseUnit || "DASAR"})
                        </label>
                        <input
                          type="number"
                          min="1"
                          required
                          disabled={unit.is_base_unit}
                          value={unit.conversion_factor}
                          onChange={(e) => {
                            const val = Math.max(1, parseInt(e.target.value) || 1);
                            setNewUnits((prev) =>
                              prev.map((u, i) => (i === idx ? { ...u, conversion_factor: val } : u))
                            );
                          }}
                          className="w-full h-8 px-2 rounded border border-input bg-background text-xs font-mono disabled:opacity-60"
                        />
                      </div>
                      <div className="col-span-4">
                        <label className="text-[10px] text-muted-foreground block">Harga (Rp)</label>
                        <input
                          type="number"
                          min="0"
                          step="100"
                          required
                          value={unit.price}
                          onChange={(e) => {
                            const val = Math.max(0, parseInt(e.target.value) || 0);
                            setNewUnits((prev) =>
                              prev.map((u, i) => (i === idx ? { ...u, price: val } : u))
                            );
                          }}
                          className="w-full h-8 px-2 rounded border border-input bg-background text-xs font-mono"
                        />
                      </div>
                      <div className="col-span-1 flex justify-end pt-3">
                        <button
                          type="button"
                          disabled={unit.is_base_unit || newUnits.length <= 1}
                          onClick={() =>
                            setNewUnits((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1 text-muted-foreground hover:text-rose-600 disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Optional Initial Batch */}
              <div className="space-y-2.5 pt-2 border-t border-border">
                <label className="flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeInitBatch}
                    onChange={(e) => setIncludeInitBatch(e.target.checked)}
                    className="rounded border-input accent-emerald-600"
                  />
                  Sertakan Batch Stok Awal (FEFO)
                </label>

                {includeInitBatch && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg border border-border bg-muted/20">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-foreground">No. Batch</label>
                      <input
                        type="text"
                        required={includeInitBatch}
                        value={initBatchNumber}
                        onChange={(e) => setInitBatchNumber(e.target.value)}
                        className="w-full h-8 px-2.5 rounded border border-input bg-background text-xs font-mono uppercase"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-foreground">Expiry Date</label>
                      <input
                        type="date"
                        required={includeInitBatch}
                        value={initExpiryDate}
                        onChange={(e) => setInitExpiryDate(e.target.value)}
                        className="w-full h-8 px-2.5 rounded border border-input bg-background text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-foreground">
                        Jumlah ({newBaseUnit || "DASAR"})
                      </label>
                      <input
                        type="number"
                        min="1"
                        required={includeInitBatch}
                        value={initStockQty}
                        onChange={(e) => setInitStockQty(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full h-8 px-2.5 rounded border border-input bg-background text-xs font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsAddProductOpen(false)}
                  className="h-9 px-4 rounded-lg border border-input text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {submitting ? "Menyimpan..." : "Simpan Obat Baru"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: EDIT OBAT
          ===================================================================== */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/30">
              <div>
                <h3 className="text-sm font-bold text-foreground">Edit Data Obat</h3>
                <p className="text-[11px] text-muted-foreground">
                  SKU <span className="font-mono">{editingProduct.sku}</span> &middot; satuan dasar{" "}
                  {editingProduct.base_unit}. SKU, satuan, dan konversi tidak dapat diubah.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setEditingProduct(null)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateProduct} className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="edit-name" className="text-xs font-semibold text-foreground">Nama obat</label>
                <input
                  id="edit-name"
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="edit-category" className="text-xs font-semibold text-foreground">Kategori</label>
                  <select
                    id="edit-category"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                  >
                    {(categoryOptions.includes(editCategory) ? categoryOptions : [editCategory, ...categoryOptions]).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="edit-min" className="text-xs font-semibold text-foreground">
                    Stok minimum ({editingProduct.base_unit})
                  </label>
                  <input
                    id="edit-min"
                    type="number"
                    min="0"
                    value={editMinStock}
                    onChange={(e) => setEditMinStock(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-border">
                <div className="text-xs font-bold text-foreground">Satuan &amp; harga jual</div>
                {editingProduct.units.map((u) => (
                  <div key={u.id} className="flex items-center gap-3">
                    <label htmlFor={`edit-price-${u.id}`} className="w-32 text-xs text-muted-foreground">
                      {u.unit_name} <span className="font-mono">(&times;{u.conversion_factor})</span>
                      {u.is_base_unit && <span className="block text-[10px] text-emerald-600">satuan dasar</span>}
                    </label>
                    <div className="relative flex-1">
                      <span className="absolute left-2.5 top-2 text-[11px] text-muted-foreground">Rp</span>
                      <input
                        id={`edit-price-${u.id}`}
                        type="number"
                        min="0"
                        required
                        value={editPrices[u.id] ?? 0}
                        onChange={(e) =>
                          setEditPrices((prev) => ({ ...prev, [u.id]: Math.max(0, Number(e.target.value) || 0) }))
                        }
                        className="w-full h-8 pl-8 pr-2.5 rounded border border-input bg-background text-xs font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={`Hapus satuan ${u.unit_name}`}
                      title={u.is_base_unit ? "Satuan dasar tidak bisa dihapus" : `Hapus satuan ${u.unit_name}`}
                      disabled={u.is_base_unit || submitting}
                      onClick={() => handleDeleteProductUnit(u.id, u.unit_name)}
                      className="p-1.5 rounded-md text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                {/* Tambah satuan kemasan baru */}
                <div className="grid grid-cols-12 gap-2 items-end p-2.5 rounded-lg border border-dashed border-border bg-muted/20">
                  <div className="col-span-4 space-y-1">
                    <label htmlFor="new-prod-unit" className="text-[10px] text-muted-foreground block">
                      Satuan baru
                    </label>
                    <select
                      id="new-prod-unit"
                      value={newProdUnitName}
                      onChange={(e) => setNewProdUnitName(e.target.value)}
                      className="w-full h-8 px-1.5 rounded border border-input bg-background text-xs font-mono"
                    >
                      <option value="">Pilih...</option>
                      {unitOptions
                        .filter((name) => !editingProduct.units.some((u) => u.unit_name.toUpperCase() === name))
                        .map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="col-span-3 space-y-1">
                    <label htmlFor="new-prod-factor" className="text-[10px] text-muted-foreground block">
                      Isi ({editingProduct.base_unit})
                    </label>
                    <input
                      id="new-prod-factor"
                      type="number"
                      min="2"
                      value={newProdUnitFactor}
                      onChange={(e) => setNewProdUnitFactor(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-full h-8 px-2 rounded border border-input bg-background text-xs font-mono"
                    />
                  </div>
                  <div className="col-span-3 space-y-1">
                    <label htmlFor="new-prod-price" className="text-[10px] text-muted-foreground block">
                      Harga (Rp)
                    </label>
                    <input
                      id="new-prod-price"
                      type="number"
                      min="0"
                      value={newProdUnitPrice}
                      onChange={(e) => setNewProdUnitPrice(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full h-8 px-2 rounded border border-input bg-background text-xs font-mono"
                    />
                  </div>
                  <div className="col-span-2">
                    <button
                      type="button"
                      onClick={handleAddProductUnit}
                      disabled={!newProdUnitName || submitting}
                      className="w-full h-8 inline-flex items-center justify-center gap-1 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[11px] font-bold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah
                    </button>
                  </div>
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Tambah/hapus satuan langsung tersimpan. Perubahan nama, kategori, dan harga tersimpan saat menekan
                  &ldquo;Simpan Perubahan&rdquo;.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="h-9 px-4 rounded-lg border border-input text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {submitting ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: KONFIRMASI HAPUS OBAT (ARSIP)
          ===================================================================== */}
      {archivingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div role="alertdialog" aria-labelledby="archive-title" className="w-full max-w-sm rounded-2xl border border-border bg-card shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 shrink-0 rounded-full bg-rose-500/10 text-rose-600 flex items-center justify-center">
                <Archive className="h-5 w-5" />
              </div>
              <div className="space-y-1.5">
                <h3 id="archive-title" className="text-sm font-bold text-foreground">
                  Hapus {archivingProduct.name} dari katalog?
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Obat tidak akan muncul lagi di Kasir dan Inventaris. Riwayat transaksi dan log mutasi stoknya tetap tersimpan.
                </p>
                {archivingProduct.total_stock_base > 0 && (
                  <p className="text-xs font-semibold text-rose-600 leading-relaxed">
                    Masih ada stok {archivingProduct.total_stock_base.toLocaleString("id-ID")} {archivingProduct.base_unit}.
                    Kosongkan dulu lewat Stock Opname (&minus;).
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArchivingProduct(null)}
                className="h-9 px-4 rounded-lg border border-input text-xs font-semibold text-muted-foreground hover:bg-muted"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleArchiveProduct}
                disabled={submitting || archivingProduct.total_stock_base > 0}
                className="h-9 px-5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-bold"
              >
                {submitting ? "Menghapus..." : "Hapus Obat"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: TAMBAH / EDIT KATEGORI ATAU SATUAN
          ===================================================================== */}
      {masterForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/30">
              <h3 className="text-sm font-bold text-foreground">
                {masterForm.item ? "Edit" : "Tambah"} {MASTER_LABEL[masterForm.kind]}
              </h3>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setMasterForm(null)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveMaster} className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="master-name" className="text-xs font-semibold text-foreground">
                  Nama {MASTER_LABEL[masterForm.kind].toLowerCase()}
                </label>
                <input
                  id="master-name"
                  type="text"
                  required
                  value={masterForm.name}
                  onChange={(e) => setMasterForm((f) => (f ? { ...f, name: e.target.value } : f))}
                  placeholder={masterForm.kind === "unit" ? "Contoh: TABLET" : "Contoh: Obat Lambung"}
                  className={`w-full h-9 px-3 rounded-lg border border-input bg-background text-xs ${
                    masterForm.kind === "unit" ? "font-mono uppercase" : ""
                  }`}
                />
                {masterForm.kind === "unit" &&
                  masterForm.item &&
                  (masterUsage.unit[masterForm.item.name.toUpperCase()] || 0) > 0 && (
                    <p className="text-[10px] text-amber-700 dark:text-amber-400">
                      Satuan ini dipakai obat, jadi namanya tidak bisa diganti. Keterangan tetap bisa diubah.
                    </p>
                  )}
                {masterForm.kind === "category" &&
                  masterForm.item &&
                  (masterUsage.category[masterForm.item.name] || 0) > 0 && (
                    <p className="text-[10px] text-muted-foreground">
                      Mengganti nama juga mengganti kategori pada {masterUsage.category[masterForm.item.name]} obat
                      yang memakainya.
                    </p>
                  )}
              </div>
              <div className="space-y-1">
                <label htmlFor="master-desc" className="text-xs font-semibold text-foreground">
                  Keterangan <span className="font-normal text-muted-foreground">(opsional)</span>
                </label>
                <input
                  id="master-desc"
                  type="text"
                  value={masterForm.description}
                  onChange={(e) => setMasterForm((f) => (f ? { ...f, description: e.target.value } : f))}
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setMasterForm(null)}
                  className="h-9 px-4 rounded-lg border border-input text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {submitting ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {masterDeleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div
            role="alertdialog"
            aria-labelledby="del-master-title"
            className="w-full max-w-sm rounded-2xl border border-border bg-card shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 shrink-0 rounded-full bg-rose-500/10 text-rose-600 flex items-center justify-center">
                <Trash2 className="h-5 w-5" />
              </div>
              <div className="space-y-1.5">
                <h3 id="del-master-title" className="text-sm font-bold text-foreground">
                  Hapus {MASTER_LABEL[masterDeleting.kind].toLowerCase()} {masterDeleting.item.name}?
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Data dihapus permanen. Jika masih dipakai obat, penghapusan akan ditolak; nonaktifkan saja.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMasterDeleting(null)}
                className="h-9 px-4 rounded-lg border border-input text-xs font-semibold text-muted-foreground hover:bg-muted"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteMaster}
                disabled={submitting}
                className="h-9 px-5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-bold"
              >
                {submitting ? "Menghapus..." : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: TAMBAH / EDIT SUPPLIER
          ===================================================================== */}
      {isSupplierFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/30">
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  {editingSupplier ? "Edit Supplier" : "Tambah Supplier Baru"}
                </h3>
                <p className="text-[11px] text-muted-foreground">Data PBF / distributor tempat apotek membeli obat.</p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setIsSupplierFormOpen(false)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="p-5 space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label htmlFor="sup-code" className="text-xs font-semibold text-foreground">Kode</label>
                  <input
                    id="sup-code"
                    type="text"
                    required
                    value={supplierForm.code}
                    onChange={(e) => setSupplierForm((f) => ({ ...f, code: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs font-mono uppercase"
                  />
                </div>
                <div className="col-span-2 space-y-1">
                  <label htmlFor="sup-name" className="text-xs font-semibold text-foreground">Nama supplier</label>
                  <input
                    id="sup-name"
                    type="text"
                    required
                    value={supplierForm.name}
                    onChange={(e) => setSupplierForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Contoh: PT Sehat Sentosa Farma"
                    className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="sup-contact" className="text-xs font-semibold text-foreground">Nama kontak</label>
                  <input
                    id="sup-contact"
                    type="text"
                    value={supplierForm.contact_person}
                    onChange={(e) => setSupplierForm((f) => ({ ...f, contact_person: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sup-phone" className="text-xs font-semibold text-foreground">Telepon</label>
                  <input
                    id="sup-phone"
                    type="tel"
                    value={supplierForm.phone}
                    onChange={(e) => setSupplierForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="022-xxxxxxx"
                    className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs font-mono"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label htmlFor="sup-email" className="text-xs font-semibold text-foreground">Email</label>
                <input
                  id="sup-email"
                  type="email"
                  value={supplierForm.email}
                  onChange={(e) => setSupplierForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="order@supplier.co.id"
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sup-address" className="text-xs font-semibold text-foreground">Alamat</label>
                <textarea
                  id="sup-address"
                  rows={2}
                  value={supplierForm.address}
                  onChange={(e) => setSupplierForm((f) => ({ ...f, address: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-input bg-background text-xs resize-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sup-notes" className="text-xs font-semibold text-foreground">Catatan</label>
                <input
                  id="sup-notes"
                  type="text"
                  value={supplierForm.notes}
                  onChange={(e) => setSupplierForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Contoh: jadwal kirim, termin pembayaran"
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsSupplierFormOpen(false)}
                  className="h-9 px-4 rounded-lg border border-input text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {submitting ? "Menyimpan..." : editingSupplier ? "Simpan Perubahan" : "Simpan Supplier"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: KONFIRMASI HAPUS SUPPLIER
          ===================================================================== */}
      {deletingSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div role="alertdialog" aria-labelledby="del-sup-title" className="w-full max-w-sm rounded-2xl border border-border bg-card shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 shrink-0 rounded-full bg-rose-500/10 text-rose-600 flex items-center justify-center">
                <Trash2 className="h-5 w-5" />
              </div>
              <div className="space-y-1.5">
                <h3 id="del-sup-title" className="text-sm font-bold text-foreground">
                  Hapus supplier {deletingSupplier.name}?
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Data supplier dihapus permanen. Jika supplier ini sudah pernah memasok batch obat, penghapusan
                  akan ditolak; nonaktifkan saja agar riwayatnya tetap tersimpan.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingSupplier(null)}
                className="h-9 px-4 rounded-lg border border-input text-xs font-semibold text-muted-foreground hover:bg-muted"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteSupplier}
                disabled={submitting}
                className="h-9 px-5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-bold"
              >
                {submitting ? "Menghapus..." : "Hapus Supplier"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: RESTOK BATCH FEFO
          ===================================================================== */}
      {isRestockOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/30">
              <div>
                <h3 className="text-sm font-bold text-foreground">Restok Batch FEFO</h3>
                <p className="text-[11px] text-muted-foreground">
                  Menambah stok batch dan mencatat PURCHASE_RECEIPT otomatis.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRestockOpen(false)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRestockBatch} className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Pilih Obat</label>
                <select
                  value={restockProductId}
                  onChange={(e) => setRestockProductId(parseInt(e.target.value))}
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku}) - Stok: {p.total_stock_base} {p.base_unit}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Nomor Batch</label>
                  <input
                    type="text"
                    required
                    value={restockBatchNumber}
                    onChange={(e) => setRestockBatchNumber(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs font-mono uppercase"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Tanggal Kedaluwarsa</label>
                  <input
                    type="date"
                    required
                    value={restockExpiry}
                    onChange={(e) => setRestockExpiry(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Jumlah Masuk (
                  {products.find((p) => p.id === restockProductId)?.base_unit || "UNIT DASAR"})
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={restockQty}
                  onChange={(e) => setRestockQty(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="restock-supplier" className="text-xs font-semibold text-foreground">
                  Supplier (opsional)
                </label>
                <select
                  id="restock-supplier"
                  value={restockSupplierId}
                  onChange={(e) => setRestockSupplierId(parseInt(e.target.value) || 0)}
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                >
                  <option value={0}>Tanpa supplier</option>
                  {activeSuppliers.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name} ({sp.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Catatan Penerimaan</label>
                <input
                  type="text"
                  value={restockNotes}
                  onChange={(e) => setRestockNotes(e.target.value)}
                  placeholder="Contoh: Faktur PBF Kimia Farma"
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsRestockOpen(false)}
                  className="h-9 px-4 rounded-lg border border-input text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {submitting ? "Menyimpan..." : "Simpan Restok"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: STOCK OPNAME / PENYESUAIAN STOK
          ===================================================================== */}
      {isOpnameOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/30">
              <div>
                <h3 className="text-sm font-bold text-foreground">Penyesuaian Stok / Stock Opname</h3>
                <p className="text-[11px] text-muted-foreground">
                  Koreksi selisih stok fisik atau pemusnahan batch kedaluwarsa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpnameOpen(false)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleOpnameSubmit} className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Pilih Obat</label>
                <select
                  value={opnameProductId}
                  onChange={(e) => {
                    const pid = parseInt(e.target.value);
                    setOpnameProductId(pid);
                    const prod = products.find((p) => p.id === pid);
                    setOpnameBatchId(prod?.batches[0]?.id || 0);
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Pilih Batch</label>
                <select
                  value={opnameBatchId}
                  onChange={(e) => setOpnameBatchId(parseInt(e.target.value))}
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs font-mono"
                >
                  {(opnameSelectedProduct?.batches || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batch_number} (ED: {b.expiry_date}) &bull; Sisa: {b.stock_base_unit}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Tipe Penyesuaian</label>
                  <select
                    value={opnameType}
                    onChange={(e) =>
                      setOpnameType(e.target.value as "ADJUSTMENT_IN" | "ADJUSTMENT_OUT")
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-input bg-background text-xs"
                  >
                    <option value="ADJUSTMENT_OUT">Pengurangan (OUT)</option>
                    <option value="ADJUSTMENT_IN">Penambahan (IN)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">
                    Jumlah ({opnameSelectedProduct?.base_unit || "UNIT"})
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={opnameQty}
                    onChange={(e) => setOpnameQty(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Catatan Audit</label>
                <input
                  type="text"
                  required
                  value={opnameNotes}
                  onChange={(e) => setOpnameNotes(e.target.value)}
                  placeholder="Alasan penyesuaian stok..."
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsOpnameOpen(false)}
                  className="h-9 px-4 rounded-lg border border-input text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || !opnameBatchId}
                  className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {submitting ? "Memproses..." : "Simpan Penyesuaian"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: TAMBAH STAF
          ===================================================================== */}
      {isAddStaffOpen && canManageStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/30">
              <h3 className="text-sm font-bold text-foreground">Tambah Akun Staf Baru</h3>
              <button
                type="button"
                onClick={() => setIsAddStaffOpen(false)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="Contoh: apt. Sinta Marlina"
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Email</label>
                <input
                  type="email"
                  required
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="sinta@sima.id"
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Kata Sandi</label>
                <input
                  type="password"
                  required
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Role</label>
                  <select
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value as UserRole)}
                    className="w-full h-9 px-2.5 rounded-lg border border-input bg-background text-xs"
                  >
                    <option value="ADMIN">ADMIN</option>
                    <option value="APOTEKER">APOTEKER</option>
                    <option value="KASIR">KASIR</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Shift</label>
                  <select
                    value={staffShift}
                    onChange={(e) => setStaffShift(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-input bg-background text-xs"
                  >
                    <option value="Full Day">Full Day</option>
                    <option value="Shift Pagi">Shift Pagi</option>
                    <option value="Shift Siang">Shift Siang</option>
                    <option value="Shift Malam">Shift Malam</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsAddStaffOpen(false)}
                  className="h-9 px-4 rounded-lg border border-input text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {submitting ? "Menyimpan..." : "Buat Akun Staf"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: EDIT STAF
          ===================================================================== */}
      {editingStaff && canManageStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/30">
              <h3 className="text-sm font-bold text-foreground">Edit Role &amp; Shift Staf</h3>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateStaff} className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Email</label>
                <input
                  type="email"
                  disabled
                  value={staffEmail}
                  className="w-full h-9 px-3 rounded-lg border border-input bg-muted text-xs font-mono text-muted-foreground"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Role</label>
                  <select
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value as UserRole)}
                    className="w-full h-9 px-2.5 rounded-lg border border-input bg-background text-xs"
                  >
                    <option value="ADMIN">ADMIN</option>
                    <option value="APOTEKER">APOTEKER</option>
                    <option value="KASIR">KASIR</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Shift</label>
                  <select
                    value={staffShift}
                    onChange={(e) => setStaffShift(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-input bg-background text-xs"
                  >
                    <option value="Full Day">Full Day</option>
                    <option value="Shift Pagi">Shift Pagi</option>
                    <option value="Shift Siang">Shift Siang</option>
                    <option value="Shift Malam">Shift Malam</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Kata Sandi Baru (Opsional)
                </label>
                <input
                  type="password"
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  placeholder="Kosongkan jika tidak ingin mengubah"
                  className="w-full h-9 px-3 rounded-lg border border-input bg-background text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="h-9 px-4 rounded-lg border border-input text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {submitting ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
