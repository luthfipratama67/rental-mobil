
CREATE TABLE administrator (
  id_admin SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  dibuat_pada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE pelanggan (
  id_pelanggan SERIAL PRIMARY KEY,
  nama VARCHAR(120) NOT NULL,
  nomor_ktp VARCHAR(30) NOT NULL,
  nomor_whatsapp VARCHAR(20) NOT NULL,
  email VARCHAR(120),
  dibuat_pada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE kategori_kendaraan (
  id_kategori SERIAL PRIMARY KEY,
  nama_kategori VARCHAR(80) UNIQUE NOT NULL,
  deskripsi TEXT
);

CREATE TABLE sopir (
  id_sopir SERIAL PRIMARY KEY,
  nama_sopir VARCHAR(120) NOT NULL,
  nomor_telepon VARCHAR(20),
  status VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif','nonaktif'))
);

CREATE TABLE kendaraan (
  id_kendaraan SERIAL PRIMARY KEY,
  id_kategori INTEGER REFERENCES kategori_kendaraan(id_kategori) ON DELETE RESTRICT,
  id_sopir INTEGER REFERENCES sopir(id_sopir) ON DELETE SET NULL,
  nama_kendaraan VARCHAR(120) NOT NULL,
  jenis VARCHAR(20) NOT NULL CHECK (jenis IN ('mobil','bus')),
  nomor_polisi VARCHAR(20) UNIQUE NOT NULL,
  kapasitas INTEGER NOT NULL CHECK (kapasitas > 0),
  harga_per_hari NUMERIC(14,2) NOT NULL CHECK (harga_per_hari >= 0),
  deskripsi TEXT,
  fasilitas TEXT,
  gambar VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif','nonaktif','perawatan'))
);

CREATE TABLE rute (
  id_rute SERIAL PRIMARY KEY,
  kota_asal VARCHAR(100) NOT NULL,
  kota_tujuan VARCHAR(100) NOT NULL,
  jarak_km NUMERIC(10,2),
  tarif_dasar NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (tarif_dasar >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif','nonaktif'))
);

CREATE TABLE jadwal_bus (
  id_jadwal SERIAL PRIMARY KEY,
  id_kendaraan INTEGER NOT NULL REFERENCES kendaraan(id_kendaraan) ON DELETE RESTRICT,
  id_rute INTEGER NOT NULL REFERENCES rute(id_rute) ON DELETE RESTRICT,
  tanggal_berangkat DATE NOT NULL,
  jam_berangkat TIME NOT NULL,
  harga_per_kursi NUMERIC(14,2) NOT NULL CHECK (harga_per_kursi >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif','nonaktif'))
);

CREATE TABLE kursi (
  id_kursi SERIAL PRIMARY KEY,
  id_kendaraan INTEGER NOT NULL REFERENCES kendaraan(id_kendaraan) ON DELETE CASCADE,
  nomor_kursi VARCHAR(10) NOT NULL,
  UNIQUE(id_kendaraan, nomor_kursi)
);

CREATE TABLE pemesanan (
  id_pemesanan SERIAL PRIMARY KEY,
  kode_booking VARCHAR(30) UNIQUE NOT NULL,
  id_pelanggan INTEGER NOT NULL REFERENCES pelanggan(id_pelanggan) ON DELETE RESTRICT,
  id_kendaraan INTEGER NOT NULL REFERENCES kendaraan(id_kendaraan) ON DELETE RESTRICT,
  id_jadwal INTEGER REFERENCES jadwal_bus(id_jadwal) ON DELETE RESTRICT,
  jenis_pemesanan VARCHAR(20) NOT NULL CHECK (jenis_pemesanan IN ('mobil','bus')),
  tanggal_mulai DATE NOT NULL,
  tanggal_selesai DATE NOT NULL,
  lokasi_jemput TEXT NOT NULL,
  tujuan TEXT NOT NULL,
  jumlah_penumpang INTEGER NOT NULL DEFAULT 1 CHECK (jumlah_penumpang > 0),
  total_harga NUMERIC(14,2) NOT NULL CHECK (total_harga >= 0),
  status_pemesanan VARCHAR(25) NOT NULL DEFAULT 'menunggu_pembayaran'
    CHECK (status_pemesanan IN ('menunggu_pembayaran','menunggu_verifikasi','dikonfirmasi','ditolak','berlangsung','selesai','dibatalkan')),
  dibuat_pada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (tanggal_selesai >= tanggal_mulai),
  CHECK ((jenis_pemesanan='bus' AND id_jadwal IS NOT NULL) OR (jenis_pemesanan='mobil' AND id_jadwal IS NULL))
);

CREATE TABLE detail_kursi (
  id_detail_kursi SERIAL PRIMARY KEY,
  id_pemesanan INTEGER NOT NULL REFERENCES pemesanan(id_pemesanan) ON DELETE CASCADE,
  id_jadwal INTEGER NOT NULL REFERENCES jadwal_bus(id_jadwal) ON DELETE RESTRICT,
  id_kursi INTEGER NOT NULL REFERENCES kursi(id_kursi) ON DELETE RESTRICT,
  UNIQUE(id_jadwal, id_kursi)
);

CREATE TABLE pembayaran (
  id_pembayaran SERIAL PRIMARY KEY,
  id_pemesanan INTEGER NOT NULL UNIQUE REFERENCES pemesanan(id_pemesanan) ON DELETE CASCADE,
  metode_pembayaran VARCHAR(30) NOT NULL,
  jumlah_bayar NUMERIC(14,2) NOT NULL CHECK (jumlah_bayar >= 0),
  bukti_pembayaran VARCHAR(255),
  status_pembayaran VARCHAR(20) NOT NULL DEFAULT 'menunggu_verifikasi'
    CHECK (status_pembayaran IN ('menunggu_verifikasi','terverifikasi','ditolak')),
  tanggal_bayar TIMESTAMP,
  diverifikasi_pada TIMESTAMP
);

INSERT INTO kategori_kendaraan(nama_kategori,deskripsi) VALUES
('Mobil','Kendaraan pribadi dan keluarga'),('Minibus','Kendaraan rombongan kecil'),('Bus','Kendaraan rombongan besar');

