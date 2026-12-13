# Sistem Informasi Apotek (SIMA)
Tugas kelompok mata kuliah Manajemen Proyek Perangkat Lunak - Kelompok 4.

Aplikasi kasir (POS) dan manajemen stok apotek berbasis web, dengan pengeluaran stok
**FEFO** (*First Expired, First Out*), obat racikan, dan multi-satuan (tablet / strip / box).

## Tech Stack
- Next.js 14 (App Router) + TypeScript
- Tailwind CSS
- Supabase (PostgreSQL)

## Anggota Kelompok
- Fathan Rafif Athaya - 1247050044
- Fikri Ahmad Ramdani - 1247050003
- Hafizh Maulana Praditya - 1247050081
- Kahlil Gibran - 1247050136
- M. Ariel Davinsyah Putra - 1247050122
- M. Asad Farhan Khomeini - 1247050116
- M. Caesar Rayvha Ul Haque - 1247050130

## Fitur
| Halaman | Akses | Isi |
|---|---|---|
| `/login` | semua | Masuk dengan akun staf |
| `/` Kasir (POS) | semua role | Cari obat, keranjang multi-satuan, obat racikan, bayar Tunai / QRIS / Transfer, cetak struk |
| `/inventory` Inventaris | semua role | Stok per batch, urutan FEFO, penanda obat hampir/sudah kedaluwarsa |
| `/admin` Panel Admin | ADMIN, APOTEKER | Ringkasan KPI, kelola obat (tambah, **edit**, **hapus**, restok, stock opname), **kelola supplier**, **kategori & satuan**, **laporan penjualan per periode + ekspor Excel**, riwayat transaksi, log mutasi stok, manajemen staf (khusus ADMIN) |

Catatan:
- **Hapus obat** bersifat arsip (`is_active = false`): obat hilang dari Kasir & Inventaris, tetapi
  riwayat transaksi dan mutasi stoknya tetap ada. Obat hanya bisa dihapus jika stoknya sudah 0
  (kosongkan dulu lewat *Stock Opname (−)*).
- **Edit obat** mengubah nama, kategori, stok minimum, dan harga per satuan. SKU, satuan dasar,
  dan faktor konversi dikunci karena sudah dipakai oleh batch dan transaksi.
- **Supplier** (PBF / distributor) bisa ditambah, diedit, dinonaktifkan, dan dihapus. Saat restok
  batch, supplier bisa dipilih dan namanya tercatat di log mutasi stok. Supplier yang sudah pernah
  memasok batch tidak bisa dihapus permanen, cukup dinonaktifkan.
- **Kategori obat & satuan kemasan** dikelola di tab *Kategori & Satuan* (tambah, edit,
  nonaktifkan, hapus) dan menjadi pilihan di form obat. Kategori/satuan yang masih dipakai obat
  tidak bisa dihapus; mengganti nama kategori ikut mengganti kategori obat yang memakainya.
  Pada *Edit Obat*, satuan kemasan (mis. BOX) bisa ditambah atau dihapus; satuan dasar tetap dikunci.
- **Laporan penjualan** bisa difilter per tanggal (hari ini, 7 hari, bulan ini, bulan lalu, atau
  rentang bebas) dan diekspor ke file Excel (`.xlsx`) berisi 3 sheet: Ringkasan, Detail Transaksi,
  dan Item Terlaris.

## Cara Menjalankan

### 1. Mode demo (tanpa database)
```bash
npm install
npm run dev
```
Buka http://localhost:3000. Tanpa kredensial Supabase, aplikasi otomatis memakai data contoh
yang disimpan di `localStorage` browser. Untuk mengulang data demo dari awal, hapus
*Local Storage* situs ini lewat DevTools browser.

### 2. Mode Supabase
1. Buat project di [supabase.com](https://supabase.com).
2. Buka **SQL Editor**, lalu jalankan file berikut **berurutan**:
   1. `supabase/schema.sql` — tabel inti, fungsi checkout FEFO, dan data contoh.
      ⚠️ File ini diawali `DROP TABLE`; menjalankannya ulang akan **menghapus semua data**.
   2. `supabase/migration_v2_auth_admin.sql` — tabel akun staf, kolom kasir, fungsi checkout v2,
      dan aturan akses (RLS). Aman dijalankan ulang.
   3. `supabase/migration_v3_supplier.sql` — tabel supplier dan relasi batch ke supplier.
      Aman dijalankan ulang.
   4. `supabase/migration_v4_kategori_satuan.sql` — tabel kategori obat dan satuan kemasan.
      Aman dijalankan ulang.
3. Salin `.env.example` menjadi **`.env.local`**, lalu isi dari menu *Project Settings → API*:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
   ```
4. `npm install` lalu `npm run dev`.

### Akun demo
| Role | Email | Password |
|---|---|---|
| ADMIN | admin@sima.id | admin123 |
| APOTEKER | apoteker@sima.id | apoteker123 |
| KASIR | kasir@sima.id | kasir123 |

## Struktur Folder
```
app/            halaman Next.js (/, /login, /inventory, /admin)
components/     AuthProvider, Navbar, RacikanModal, ReceiptModal
lib/db.ts       semua akses data (Supabase, atau localStorage saat mode demo)
lib/types.ts    tipe data
lib/utils.ts    format rupiah, status kedaluwarsa, konversi satuan
supabase/       skema database dan migrasi
```

## Keterbatasan yang Diketahui
Proyek ini untuk keperluan tugas/demo, **belum siap dipakai apotek sungguhan**:
- Password staf disimpan sebagai teks biasa dan dicek di browser; belum memakai Supabase Auth.
- Aturan RLS membuka semua tabel untuk kunci `anon`.
- Sesi login disimpan di `localStorage`, sehingga pembatasan role hanya berlaku di tampilan.
- Restok dan stock opname di mode Supabase belum atomik (beberapa query terpisah).
