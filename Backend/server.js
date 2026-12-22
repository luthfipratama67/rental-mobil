
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const db = require("./db.js");

const app = express();

// ================================
// MIDDLEWARE
// ================================

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ================================
// HALAMAN UTAMA
// ================================

app.get("/", (req, res) => {
  res.json({
    pesan: "API Rental Kendaraan berhasil dijalankan",
    status: "Online",
  });
});

// ================================
// KONFIGURASI CRUD
// ================================

// Kolom yang boleh diisi atau diubah melalui API.
// Kolom ID dan timestamp otomatis tidak dimasukkan.

const tabel = {
  pelanggan: {
    id: "id_pelanggan",
    kolom: [
      "nama",
      "nomor_ktp",
      "nomor_whatsapp",
      "email",
    ],
  },

  kategori_kendaraan: {
    id: "id_kategori",
    kolom: [
      "nama_kategori",
      "deskripsi",
    ],
  },

  sopir: {
    id: "id_sopir",
    kolom: [
      "nama_sopir",
      "nomor_telepon",
      "status",
    ],
  },

  kendaraan: {
    id: "id_kendaraan",
    kolom: [
      "id_kategori",
      "id_sopir",
      "nama_kendaraan",
      "jenis",
      "nomor_polisi",
      "kapasitas",
      "harga_per_hari",
      "deskripsi",
      "fasilitas",
      "gambar",
      "status",
    ],
  },

  rute: {
    id: "id_rute",
    kolom: [
      "kota_asal",
      "kota_tujuan",
      "jarak_km",
      "tarif_dasar",
      "status",
    ],
  },

  jadwal_bus: {
    id: "id_jadwal",
    kolom: [
      "id_kendaraan",
      "id_rute",
      "tanggal_berangkat",
      "jam_berangkat",
      "harga_per_kursi",
      "status",
    ],
  },

  kursi: {
    id: "id_kursi",
    kolom: [
      "id_kendaraan",
      "nomor_kursi",
    ],
  },

  pemesanan: {
    id: "id_pemesanan",
    kolom: [
      "kode_booking",
      "id_pelanggan",
      "id_kendaraan",
      "id_jadwal",
      "jenis_pemesanan",
      "tanggal_mulai",
      "tanggal_selesai",
      "lokasi_jemput",
      "tujuan",
      "jumlah_penumpang",
      "total_harga",
      "status_pemesanan",
    ],
  },

  detail_kursi: {
    id: "id_detail_kursi",
    kolom: [
      "id_pemesanan",
      "id_jadwal",
      "id_kursi",
    ],
  },

  pembayaran: {
    id: "id_pembayaran",
    kolom: [
      "id_pemesanan",
      "metode_pembayaran",
      "jumlah_bayar",
      "bukti_pembayaran",
      "status_pembayaran",
      "tanggal_bayar",
      "diverifikasi_pada",
    ],
  },
};

// ================================
// FUNGSI GENERIC CRUD
// ================================

function buatCRUD(namaTabel, konfigurasi) {
  const { id, kolom } = konfigurasi;

  // ----------------------------
  // READ: Mengambil semua data
  // ----------------------------

  app.get(`/api/${namaTabel}`, async (req, res) => {
    try {
      const hasil = await db.query(
        `SELECT * FROM ${namaTabel} ORDER BY ${id} DESC`
      );

      res.json({
        pesan: `Data ${namaTabel} berhasil diambil`,
        jumlah: hasil.rowCount,
        data: hasil.rows,
      });
    } catch (error) {
      console.error(error);

      res.status(500).json({
        pesan: "Gagal mengambil data",
      });
    }
  });

  // ----------------------------
  // READ: Mengambil data berdasarkan ID
  // ----------------------------

  app.get(`/api/${namaTabel}/:id`, async (req, res) => {
    try {
      const { id: nilaiId } = req.params;

      if (!/^\d+$/.test(nilaiId)) {
        return res.status(400).json({
          pesan: "ID harus berupa angka",
        });
      }

      const hasil = await db.query(
        `SELECT * FROM ${namaTabel} WHERE ${id} = $1`,
        [nilaiId]
      );

      if (hasil.rowCount === 0) {
        return res.status(404).json({
          pesan: "Data tidak ditemukan",
        });
      }

      res.json({
        pesan: "Detail data berhasil diambil",
        data: hasil.rows[0],
      });
    } catch (error) {
      console.error(error);

      res.status(500).json({
        pesan: "Gagal mengambil detail data",
      });
    }
  });

  // ----------------------------
  // CREATE: Menambahkan data
  // ----------------------------

  app.post(`/api/${namaTabel}`, async (req, res) => {
    try {
      const data = req.body;

      const kolomMasuk = kolom.filter(
        (namaKolom) =>
          Object.prototype.hasOwnProperty.call(data, namaKolom)
      );

      if (kolomMasuk.length === 0) {
        return res.status(400).json({
          pesan: "Data yang dikirim tidak valid atau kosong",
        });
      }

      const nilai = kolomMasuk.map(
        (namaKolom) => data[namaKolom]
      );

      const placeholder = kolomMasuk.map(
        (_, index) => `$${index + 1}`
      );

      const query = `
        INSERT INTO ${namaTabel}
        (${kolomMasuk.join(", ")})
        VALUES (${placeholder.join(", ")})
        RETURNING *
      `;

      const hasil = await db.query(query, nilai);

      res.status(201).json({
        pesan: "Data berhasil ditambahkan",
        data: hasil.rows[0],
      });
    } catch (error) {
      console.error(error);

      res.status(400).json({
        pesan: "Gagal menambahkan data",
        error: error.message,
      });
    }
  });

  // ----------------------------
  // UPDATE: Mengubah data
  // ----------------------------

  app.put(`/api/${namaTabel}/:id`, async (req, res) => {
    try {
      const { id: nilaiId } = req.params;
      const data = req.body;

      if (!/^\d+$/.test(nilaiId)) {
        return res.status(400).json({
          pesan: "ID harus berupa angka",
        });
      }

      const kolomMasuk = kolom.filter(
        (namaKolom) =>
          Object.prototype.hasOwnProperty.call(data, namaKolom)
      );

      if (kolomMasuk.length === 0) {
        return res.status(400).json({
          pesan: "Tidak ada data yang akan diperbarui",
        });
      }

      const nilai = kolomMasuk.map(
        (namaKolom) => data[namaKolom]
      );

      const setQuery = kolomMasuk.map(
        (namaKolom, index) =>
          `${namaKolom} = $${index + 1}`
      );

      nilai.push(nilaiId);

      const query = `
        UPDATE ${namaTabel}
        SET ${setQuery.join(", ")}
        WHERE ${id} = $${nilai.length}
        RETURNING *
      `;

      const hasil = await db.query(query, nilai);

      if (hasil.rowCount === 0) {
        return res.status(404).json({
          pesan: "Data tidak ditemukan",
        });
      }

      res.json({
        pesan: "Data berhasil diperbarui",
        data: hasil.rows[0],
      });
    } catch (error) {
      console.error(error);

      res.status(400).json({
        pesan: "Gagal memperbarui data",
        error: error.message,
      });
    }
  });

  // ----------------------------
  // DELETE: Menghapus data
  // ----------------------------

  app.delete(`/api/${namaTabel}/:id`, async (req, res) => {
    try {
      const { id: nilaiId } = req.params;

      if (!/^\d+$/.test(nilaiId)) {
        return res.status(400).json({
          pesan: "ID harus berupa angka",
        });
      }

      const hasil = await db.query(
        `DELETE FROM ${namaTabel}
         WHERE ${id} = $1
         RETURNING *`,
        [nilaiId]
      );

      if (hasil.rowCount === 0) {
        return res.status(404).json({
          pesan: "Data tidak ditemukan",
        });
      }

      res.json({
        pesan: "Data berhasil dihapus",
        data: hasil.rows[0],
      });
    } catch (error) {
      console.error(error);

      res.status(400).json({
        pesan: "Gagal menghapus data. Periksa relasi database.",
        error: error.message,
      });
    }
  });
}

// ================================
// MENGAKTIFKAN CRUD SEMUA TABEL
// ================================

Object.entries(tabel).forEach(([namaTabel, konfigurasi]) => {
  buatCRUD(namaTabel, konfigurasi);
});

// ================================
// MENJALANKAN SERVER
// ================================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});
