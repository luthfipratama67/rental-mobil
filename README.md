# Armada Pratama: Sistem Rental Mobil dan Tiket Bus

Aplikasi web untuk menyewa mobil dan memesan kursi bus tanpa membuat akun, dilengkapi panel admin untuk mengelola armada, jadwal, pemesanan, pembayaran, dan laporan.

## Fitur

**Pelanggan**
- Melihat daftar armada dan menyaringnya (mobil atau bus)
- Menyewa mobil per hari, dengan pengecekan bentrok tanggal
- Memesan tiket bus berdasarkan rute, tanggal, jadwal, dan denah kursi
- Membayar lewat transfer (unggah bukti) atau tunai saat penjemputan
- Mengecek pesanan dengan kode booking dan nomor WhatsApp
- Membatalkan pesanan, mencetak invoice atau e-tiket (QR muncul setelah lunas)

**Admin**
- Dashboard ringkasan dan grafik pendapatan 6 bulan
- Menerima, menolak, memulai, dan menyelesaikan pesanan
- Memverifikasi pembayaran
- Mengelola kendaraan, kategori, sopir, rute, jadwal, kursi, dan pelanggan
- Membuat denah kursi bus otomatis
- Laporan per periode dengan unduhan CSV
- Template pesan WhatsApp

## Alur Aplikasi

### Alur pelanggan

```mermaid
flowchart TD
    A[Buka halaman utama] --> B[Pilih kendaraan]
    B --> C{Jenis}
    C -- Mobil --> D[Isi tanggal, lokasi jemput, dan tujuan]
    C -- Bus --> E[Pilih rute, tanggal, jadwal, dan kursi]
    D --> F[Isi data diri dan metode pembayaran]
    E --> F
    F --> G[Checkout]
    G --> H[Invoice dan kode booking]
    H --> I{Metode bayar}
    I -- Transfer --> J[Unggah bukti pembayaran]
    I -- Tunai --> K[Bayar saat penjemputan]
    J --> L[Admin memverifikasi]
    K --> L
    L --> M[E-tiket dan QR code]
```

### Status pemesanan

```mermaid
stateDiagram-v2
    [*] --> menunggu_pembayaran : checkout
    menunggu_pembayaran --> dikonfirmasi : pembayaran diverifikasi / admin menerima
    menunggu_pembayaran --> ditolak : admin menolak
    menunggu_pembayaran --> dibatalkan : pelanggan membatalkan
    dikonfirmasi --> berlangsung : admin memulai perjalanan
    dikonfirmasi --> dibatalkan : pelanggan / admin membatalkan
    berlangsung --> selesai : admin menyelesaikan
    ditolak --> [*]
    dibatalkan --> [*]
    selesai --> [*]
```

### Status pembayaran

| Status | Arti |
|---|---|
| `belum_bayar` | Pesanan baru dibuat |
| `menunggu_verifikasi` | Bukti transfer sudah diunggah |
| `terverifikasi` | Lunas |
| `ditolak` | Bukti ditolak admin |

### Alur admin

1. Login di `admin.html`.
2. Siapkan data master: kategori, sopir (opsional), lalu kendaraan.
3. Untuk bus: buat rute, jadwal, dan kursi.
4. Periksa pesanan masuk dan bukti pembayaran.
5. Verifikasi pembayaran, mulai perjalanan, lalu selesaikan.
6. Lihat laporan dan unduh CSV bila perlu.

## Tools yang Digunakan

| Bagian | Teknologi |
|---|---|
| Frontend | HTML, CSS, JavaScript, Tailwind CSS (CDN), QRCode.js, Google Fonts |
| Backend | Node.js, Express 5 |
| Database | PostgreSQL (`pg`) |
| Keamanan | JSON Web Token, bcryptjs, express-rate-limit, CORS, dotenv |
| Pengembangan | Visual Studio Code, Live Server, Nodemon, Git, GitHub |

## AI yang Digunakan

Proyek ini dikembangkan dengan bantuan asisten AI berikut:

| AI | Pengembang |
|---|---|
| Claude | Anthropic |
| GPT (ChatGPT) | OpenAI |
| Gemini | Google |

## Struktur Folder

```
rental-mobil/
├── Backend/
│   ├── server.js      # REST API
│   ├── db.js          # koneksi PostgreSQL
│   └── package.json
├── Frontend/
│   ├── index.html     # halaman pelanggan
│   ├── admin.html     # halaman admin
│   ├── user.js        # logika pelanggan
│   ├── admin.js       # logika admin
│   ├── common.js      # fungsi bersama
│   ├── config.js      # alamat API, nama usaha, rekening
│   ├── tema.js        # konfigurasi Tailwind
│   └── style.css
└── database/
    └── rental.sql     # skema database
```

## Instalasi

**Prasyarat:** Node.js, PostgreSQL, Git, dan koneksi internet (untuk pustaka dari CDN).

### 1. Clone repositori

```bash
git clone https://github.com/luthfipratama67/rental-mobil.git
cd rental-mobil
```

### 2. Siapkan database

```bash
psql -U postgres -c "CREATE DATABASE rental"
psql -U postgres -d rental -f database/rental.sql
```

### 3. Konfigurasi backend

Buat file `Backend/.env`:

```env
DB_USER=postgres
DB_HOST=localhost
DB_NAME=rental
DB_PASSWORD=password_postgres_anda
DB_PORT=5432
JWT_SECRET=ganti_dengan_teks_acak_yang_panjang
JWT_EXPIRES_IN=8h
PORT=5000
```

```bash
cd Backend
npm install
```

### 4. Buat akun admin

Masih di folder `Backend`, buat hash password:

```bash
node -e "console.log(require('bcryptjs').hashSync('password_admin_anda', 12))"
```

Masukkan hasilnya ke database:

```sql
INSERT INTO administrator (username, password_hash)
VALUES ('admin', 'tempel_hash_di_sini');
```

### 5. Jalankan

```bash
npm run dev    # atau: npm start
```

Backend berjalan di `http://localhost:5000`. Selanjutnya buka `Frontend/index.html` dengan ekstensi **Live Server** di VS Code (port 5501).

Jika port backend diubah, sesuaikan `API` di `Frontend/config.js`.

## Ringkasan API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/api/kendaraan`, `/api/kategori_kendaraan`, `/api/rute`, `/api/jadwal_bus` | Data publik |
| GET | `/api/kursi/:idKendaraan` | Daftar kursi bus |
| GET | `/api/kursi-terisi/:idJadwal` | Kursi yang sudah dipesan |
| POST | `/api/pemesanan` | Checkout |
| POST | `/api/tiket/cari` | Cek pesanan |
| POST | `/api/tiket/bukti` | Unggah bukti transfer |
| POST | `/api/tiket/batal` | Batalkan pesanan |
| POST | `/api/login` | Login admin |
| GET, POST, PUT, DELETE | `/api/admin/{tabel}` | CRUD (wajib token) |

Batas permintaan: 300 per 15 menit untuk seluruh API, dan 5 percobaan login per 15 menit.
