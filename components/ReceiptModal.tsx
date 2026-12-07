"use client";

import { Printer, X, Receipt } from "lucide-react";
import type { TransactionRecord } from "@/lib/types";
import { formatRupiah } from "@/lib/utils";

interface ReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: TransactionRecord | null;
}

export function ReceiptModal({ isOpen, onClose, transaction }: ReceiptModalProps) {
  if (!isOpen || !transaction) return null;

  const formattedDate = new Date(transaction.created_at).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          .receipt-print-area,
          .receipt-print-area * {
            visibility: visible !important;
          }
          .receipt-print-area {
            position: fixed !important;
            left: 50% !important;
            top: 0 !important;
            transform: translateX(-50%) !important;
            width: 80mm !important;
            max-width: 80mm !important;
            background: #ffffff !important;
            color: #000000 !important;
            border: none !important;
            box-shadow: none !important;
            padding: 8mm 4mm !important;
            margin: 0 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="relative w-full max-w-sm rounded-2xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Top Toolbar (Hidden when printing) */}
        <div className="no-print flex items-center justify-between px-4 py-3 border-b border-border bg-muted/40">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-emerald-600" />
            <span className="text-xs font-bold text-foreground">Preview Struk Termal</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Thermal Receipt Paper */}
        <div className="flex-1 overflow-y-auto p-4 bg-muted/20">
          <div className="receipt-print-area mx-auto w-full bg-white text-slate-900 rounded-lg border border-slate-200 p-5 font-mono text-xs shadow-sm space-y-3">
            {/* Store Header */}
            <div className="text-center border-b border-dashed border-slate-300 pb-3 space-y-1">
              <h2 className="text-sm font-extrabold tracking-wide">SIMA APOTEK PRO</h2>
              <p className="text-[10px] text-slate-600">Sistem Informasi &amp; Layanan Farmasi</p>
              <p className="text-[10px] text-slate-500">Jl. Kesehatan Raya No. 12 &bull; FEFO Verified</p>
            </div>

            {/* Metadata */}
            <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">No. Invoice</span>
                <span className="font-bold text-right">{transaction.invoice_number}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Tanggal</span>
                <span className="text-right">{formattedDate}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Kasir</span>
                <span className="text-right">{transaction.cashier_name || "Apoteker / Kasir"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Pelanggan</span>
                <span className="text-right">{transaction.customer_name || "Umum / Walk-in"}</span>
              </div>
            </div>

            {/* Line Items */}
            <div className="space-y-2.5 border-b border-dashed border-slate-300 pb-3">
              {(transaction.items || []).length === 0 ? (
                <p className="text-[11px] text-slate-500 italic text-center">
                  Detail item tidak tersedia.
                </p>
              ) : (
                (transaction.items || []).map((item) => (
                  <div key={item.id} className="space-y-1">
                    <div className="flex justify-between items-start gap-2">
                      <span className="font-bold leading-tight">
                        {item.item_name}
                        {item.item_type === "RACIKAN" ? " [RACIK]" : ""}
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-600">
                      <span>
                        {item.quantity} {item.unit_name} x {formatRupiah(item.unit_price)}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatRupiah(item.subtotal)}
                      </span>
                    </div>
                    {item.item_type === "RACIKAN" && item.ingredients && item.ingredients.length > 0 && (
                      <div className="pl-2.5 border-l-2 border-slate-200 space-y-0.5 text-[10px] text-slate-500">
                        <p className="font-semibold text-slate-600">Komposisi Bahan:</p>
                        {item.ingredients.map((ing, idx) => (
                          <div key={ing.id || idx} className="flex justify-between">
                            <span>- {ing.product_name || `Bahan #${ing.product_id}`}</span>
                            <span>
                              {ing.quantity} {ing.unit_name}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Totals & Payment */}
            <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-3 text-[11px]">
              <div className="flex justify-between text-sm font-extrabold">
                <span>TOTAL</span>
                <span>{formatRupiah(transaction.total_amount)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Metode Bayar</span>
                <span className="font-bold text-slate-900">{transaction.payment_method}</span>
              </div>
              {transaction.payment_method === "TUNAI" ? (
                <>
                  <div className="flex justify-between text-slate-600">
                    <span>Tunai Diterima</span>
                    <span>{formatRupiah(transaction.cash_received)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Kembalian</span>
                    <span className="font-bold text-slate-900">
                      {formatRupiah(transaction.change_amount)}
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-slate-600">
                  <span>Status Bayar</span>
                  <span className="font-bold text-emerald-700">LUNAS ({transaction.payment_method})</span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="text-center text-[10px] text-slate-500 pt-1 space-y-0.5">
              <p>Terima kasih atas kepercayaan Anda.</p>
              <p>Semoga lekas sembuh &bull; Simpan di tempat sejuk.</p>
            </div>
          </div>
        </div>

        {/* Actions (Hidden when printing) */}
        <div className="no-print flex items-center justify-end gap-2 px-4 py-3 border-t border-border bg-card">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-input text-xs font-semibold text-muted-foreground hover:bg-muted"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all"
          >
            <Printer className="h-4 w-4" />
            Cetak Struk
          </button>
        </div>
      </div>
    </div>
  );
}
