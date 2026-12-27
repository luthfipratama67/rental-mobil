const express = require("express");
const crypto = require("node:crypto");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit");
require("dotenv").config();

const db = require("./db.js");

const app = express();
// ================================
// KONFIGURASI JWT
// ================================

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET belum diatur di file .env");
}

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "8h";
// ================================
// MIDDLEWARE
// ================================

app.use(cors());
app.use(express.json({ limit: "7mb" }));
app.use(express.urlencoded({ extended: true, limit: "7mb" }));
app.use(express.static("Frontend"));
// ================================
// PERLINDUNGAN ANTI-BOT
// ================================

// Pembatasan seluruh API
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 300,

  standardHeaders: "draft-8",
  legacyHeaders: false,

  message: {
    pesan:
      "Terlalu banyak permintaan. Silakan coba kembali beberapa saat lagi.",
  },
});

// Pembatasan percobaan login
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 5,

  standardHeaders: "draft-8",
  legacyHeaders: false,

  message: {
    pesan: "Terlalu banyak percobaan login. Silakan coba lagi dalam 15 menit.",
  },
});

// Terapkan pembatasan ke seluruh API
app.use("/api", apiLimiter);
// ================================
// HALAMAN UTAMA
// ================================

app.get("/", (req, res) => {
  res.json({
    pesan: "API Rental Kendaraan berhasil dijalankan",
    status: "Online",
  });
});
// =====================================
// CAPTCHA (dicek di server, sekali pakai)
// =====================================
const captchaAktif = new Map();

app.get("/api/captcha", (req, res) => {
  // Buang soal yang sudah kedaluwarsa
  for (const [id, c] of captchaAktif) {
    if (c.kedaluwarsa < Date.now()) captchaAktif.delete(id);
  }

  const a = crypto.randomInt(1, 10);
  const b = crypto.randomInt(1, 10);
  const id = crypto.randomUUID();

  captchaAktif.set(id, {
    jawaban: a + b,
    kedaluwarsa: Date.now() + 10 * 60 * 1000,
  });

  res.json({ data: { id, soal: `${a} + ${b}` } });
});

function captchaBenar(id, jawaban) {
  const c = captchaAktif.get(id);
  captchaAktif.delete(id);

  return Boolean(
    c && c.kedaluwarsa > Date.now() && Number(jawaban) === c.jawaban,
  );
}

// =====================================
// VALIDASI DATA PEMESAN
// =====================================
function periksaPemesan({ pelanggan, lokasi_jemput, tujuan }) {
  const teks = (v) => String(v ?? "").trim();
  const nama = teks(pelanggan?.nama);
  const email = teks(pelanggan?.email);
  const wa = teks(pelanggan?.nomor_whatsapp)
    .replace(/\D/g, "")
    .replace(/^0/, "62");

  if (nama.length < 3 || nama.length > 100) return "Nama harus 3-100 karakter.";
  if (!/^\d{16}$/.test(teks(pelanggan?.nomor_ktp)))
    return "Nomor KTP harus 16 digit angka.";
  if (!/^628\d{7,12}$/.test(wa)) return "Nomor WhatsApp tidak valid.";
  if (email && (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
    return "Format email tidak valid.";
  if (teks(lokasi_jemput).length > 100 || teks(tujuan).length > 100)
    return "Lokasi maksimal 100 karakter.";

  return null;
}

// =====================================
// API PUBLIK CHECKOUT PEMESANAN
// =====================================
app.post("/api/pemesanan", async (req, res) => {
  let client;
  let transaksi = false;

  try {
    client = await db.connect();
    const {
      pelanggan,
      id_kendaraan,
      id_jadwal,
      jenis_pemesanan,
      tanggal_mulai,
      tanggal_selesai,
      lokasi_jemput,
      tujuan,
      jumlah_penumpang,
      kursi = [],
      metode_pembayaran,
    } = req.body;

    // Validasi dasar
    if (
      !pelanggan?.nama?.trim() ||
      !pelanggan?.nomor_ktp?.trim() ||
      !pelanggan?.nomor_whatsapp?.trim() ||
      !id_kendaraan ||
      !["mobil", "bus"].includes(jenis_pemesanan) ||
      !lokasi_jemput?.trim() ||
      !tujuan?.trim() ||
      !["transfer", "tunai"].includes(metode_pembayaran)
    ) {
      return res.status(400).json({
        pesan: "Data pemesanan belum lengkap atau tidak valid.",
      });
    }

    if (
      !Number.isInteger(Number(jumlah_penumpang)) ||
      Number(jumlah_penumpang) < 1
    ) {
      return res.status(400).json({
        pesan: "Jumlah penumpang tidak valid.",
      });
    }

    const salah = periksaPemesan(req.body);

    if (salah) {
      return res.status(400).json({ pesan: salah });
    }

    if (
      req.body.website ||
      !captchaBenar(req.body.captcha_id, req.body.captcha)
    ) {
      return res.status(400).json({
        pesan: "Verifikasi anti-bot salah atau kedaluwarsa.",
      });
    }

    await client.query("BEGIN");
    transaksi = true;

    // Kunci kendaraan agar pemesanan bersamaan tidak bertabrakan
    const kendaraan = await client.query(
      `SELECT *
       FROM kendaraan
       WHERE id_kendaraan = $1
         AND status = 'aktif'
       FOR UPDATE`,
      [id_kendaraan],
    );

    if (!kendaraan.rowCount) {
      throw new Error("Kendaraan tidak tersedia.");
    }

    const v = kendaraan.rows[0];
    const jenisDB = String(v.jenis).toLowerCase();

    if (!jenisDB.includes(jenis_pemesanan)) {
      throw new Error("Jenis kendaraan tidak sesuai.");
    }

    let totalHarga = 0;
    let tanggalPesanan = tanggal_mulai;
    let tanggalSelesai = tanggal_selesai;
    let idJadwal = null;
    let kursiDipilih = [];

    // =================================
    // PEMESANAN MOBIL
    // =================================
    if (jenis_pemesanan === "mobil") {
      if (
        !tanggal_mulai ||
        !tanggal_selesai ||
        tanggal_selesai < tanggal_mulai ||
        tanggal_mulai < new Date().toISOString().slice(0, 10)
      ) {
        throw new Error("Tanggal pemesanan tidak valid.");
      }

      const bentrok = await client.query(
        `SELECT 1
         FROM pemesanan
         WHERE id_kendaraan = $1
           AND jenis_pemesanan = 'mobil'
           AND status_pemesanan NOT IN (
             'ditolak', 'dibatalkan', 'selesai'
           )
           AND daterange(tanggal_mulai, tanggal_selesai, '[]')
               && daterange($2::date, $3::date, '[]')
         LIMIT 1`,
        [id_kendaraan, tanggal_mulai, tanggal_selesai],
      );

      if (bentrok.rowCount) {
        throw new Error("Mobil sudah dipesan pada tanggal tersebut.");
      }

      const hasilHarga = await client.query(
        `SELECT
           ($2::date - $1::date + 1) * $3::numeric AS total`,
        [tanggal_mulai, tanggal_selesai, v.harga_per_hari],
      );

      totalHarga = Number(hasilHarga.rows[0].total);
      kursiDipilih = [];
    }

    // =================================
    // PEMESANAN BUS
    // =================================
    if (jenis_pemesanan === "bus") {
      if (
        !id_jadwal ||
        !Number.isInteger(Number(id_jadwal)) ||
        Number(id_jadwal) < 1 ||
        !Array.isArray(kursi) ||
        kursi.length !== Number(jumlah_penumpang) ||
        Number(jumlah_penumpang) > Number(v.kapasitas) ||
        new Set(kursi.map(Number)).size !== kursi.length ||
        kursi.some((id) => !Number.isInteger(Number(id)) || Number(id) < 1)
      ) {
        throw new Error("Jadwal atau pilihan kursi tidak valid.");
      }

      const jadwal = await client.query(
        `SELECT jb.*,TO_CHAR(jb.tanggal_berangkat, 'YYYY-MM-DD') AS tanggal_berangkat_format,r.kota_tujuan FROM jadwal_bus jb
         JOIN rute r ON r.id_rute = jb.id_rute
         WHERE jb.id_jadwal = $1
           AND jb.id_kendaraan = $2
           AND jb.status = 'aktif'
           AND jb.tanggal_berangkat >= CURRENT_DATE
           AND r.status = 'aktif'
         FOR UPDATE OF jb`,
        [id_jadwal, id_kendaraan],
      );

      if (!jadwal.rowCount) {
        throw new Error("Jadwal bus tidak tersedia.");
      }

      const j = jadwal.rows[0];

      tanggalPesanan = j.tanggal_berangkat_format;
      tanggalSelesai = tanggalPesanan;

      const idsKursi = kursi.map(Number).sort((a, b) => a - b);

      const kursiValid = await client.query(
        `SELECT id_kursi
         FROM kursi
         WHERE id_kendaraan = $1
           AND id_kursi = ANY($2::int[])
         ORDER BY id_kursi
         FOR UPDATE`,
        [id_kendaraan, idsKursi],
      );

      if (kursiValid.rowCount !== idsKursi.length) {
        throw new Error("Ada kursi yang tidak valid.");
      }

      const kursiTerpakai = await client.query(
        `SELECT dk.id_kursi
         FROM detail_kursi dk
         JOIN pemesanan p ON p.id_pemesanan = dk.id_pemesanan
         WHERE dk.id_jadwal = $1
           AND dk.id_kursi = ANY($2::int[])
           AND p.status_pemesanan NOT IN ('ditolak', 'dibatalkan')`,
        [id_jadwal, idsKursi],
      );

      if (kursiTerpakai.rowCount) {
        throw new Error("Ada kursi yang sudah dipesan.");
      }

      // Lepas catatan kursi milik pesanan yang batal/ditolak
      await client.query(
        `DELETE FROM detail_kursi dk
         USING pemesanan p
         WHERE p.id_pemesanan = dk.id_pemesanan
           AND dk.id_jadwal = $1
           AND dk.id_kursi = ANY($2::int[])
           AND p.status_pemesanan IN ('ditolak', 'dibatalkan')`,
        [id_jadwal, idsKursi],
      );

      kursiDipilih = idsKursi;
      idJadwal = Number(id_jadwal);
      totalHarga = idsKursi.length * Number(j.harga_per_kursi);
    }

    if (!Number.isFinite(totalHarga) || totalHarga <= 0) {
      throw new Error("Harga pemesanan tidak valid.");
    }

    // =================================
    // SIMPAN DATA PELANGGAN
    // =================================
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      pelanggan.nomor_ktp.trim(),
    ]);

    let dataPelanggan = await client.query(
      `SELECT id_pelanggan
       FROM pelanggan
       WHERE nomor_ktp = $1
       LIMIT 1`,
      [pelanggan.nomor_ktp.trim()],
    );

    let idPelanggan;

    if (dataPelanggan.rowCount) {
      idPelanggan = dataPelanggan.rows[0].id_pelanggan;

      await client.query(
        `UPDATE pelanggan
         SET nama = $1,
             nomor_whatsapp = $2,
             email = $3
         WHERE id_pelanggan = $4`,
        [
          pelanggan.nama.trim(),
          pelanggan.nomor_whatsapp.trim(),
          pelanggan.email || null,
          idPelanggan,
        ],
      );
    } else {
      const baru = await client.query(
        `INSERT INTO pelanggan
         (nama, nomor_ktp, nomor_whatsapp, email)
         VALUES ($1, $2, $3, $4)
         RETURNING id_pelanggan`,
        [
          pelanggan.nama.trim(),
          pelanggan.nomor_ktp.trim(),
          pelanggan.nomor_whatsapp.trim(),
          pelanggan.email || null,
        ],
      );

      idPelanggan = baru.rows[0].id_pelanggan;
    }

    // =================================
    // BUAT KODE BOOKING
    // =================================
    const kodeBooking =
      "AP-" + crypto.randomBytes(5).toString("hex").toUpperCase();

    // =================================
    // SIMPAN PEMESANAN
    // =================================
    const pesanan = await client.query(
      `INSERT INTO pemesanan (
         kode_booking,
         id_pelanggan,
         id_kendaraan,
         id_jadwal,
         jenis_pemesanan,
         tanggal_mulai,
         tanggal_selesai,
         lokasi_jemput,
         tujuan,
         jumlah_penumpang,
         total_harga,
         status_pemesanan
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'menunggu_pembayaran')
       RETURNING id_pemesanan, kode_booking, total_harga`,
      [
        kodeBooking,
        idPelanggan,
        id_kendaraan,
        idJadwal,
        jenis_pemesanan,
        tanggalPesanan,
        tanggalSelesai,
        lokasi_jemput.trim(),
        tujuan.trim(),
        Number(jumlah_penumpang),
        totalHarga,
      ],
    );

    const p = pesanan.rows[0];

    // =================================
    // SIMPAN DETAIL KURSI BUS
    // =================================
    for (const idKursi of kursiDipilih) {
      await client.query(
        `INSERT INTO detail_kursi
         (id_pemesanan, id_jadwal, id_kursi)
         VALUES ($1, $2, $3)`,
        [p.id_pemesanan, idJadwal, idKursi],
      );
    }

    // =================================
    // SIMPAN PEMBAYARAN
    // =================================
    await client.query(
      `INSERT INTO pembayaran (
         id_pemesanan,
         metode_pembayaran,
         jumlah_bayar,
         status_pembayaran
       )
       VALUES ($1, $2, $3, 'belum_bayar')`,
      [p.id_pemesanan, metode_pembayaran, totalHarga],
    );

    await client.query("COMMIT");
    transaksi = false;

    return res.status(201).json({
      pesan: "Pemesanan berhasil dibuat.",
      data: {
        id_pemesanan: p.id_pemesanan,
        kode_booking: p.kode_booking,
        total_harga: p.total_harga,
      },
    });
  } catch (err) {
    if (transaksi) await client.query("ROLLBACK");

    console.error("Checkout:", err);

    return res.status(400).json({
      pesan: err.message || "Gagal membuat pemesanan.",
    });
  } finally {
    if (client) client.release();
  }
});
// ================================
// VERIFIKASI TOKEN ADMIN
// ================================

function verifikasiAdmin(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      pesan: "Akses ditolak. Silakan login terlebih dahulu.",
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    req.admin = decoded;

    next();
  } catch (error) {
    return res.status(401).json({
      pesan: "Token tidak valid atau sudah kedaluwarsa. Silakan login kembali.",
    });
  }
}
// ================================
// KONFIGURASI CRUD
// ================================

const tabel = {
  pelanggan: {
    id: "id_pelanggan",
    kolom: ["nama", "nomor_ktp", "nomor_whatsapp", "email"],
  },

  kategori_kendaraan: {
    id: "id_kategori",
    kolom: ["nama_kategori", "deskripsi"],
  },

  kendaraan: {
    id: "id_kendaraan",
    kolom: [
      "id_kategori",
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
    kolom: ["kota_asal", "kota_tujuan", "jarak_km", "tarif_dasar", "status"],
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
    kolom: ["id_kendaraan", "nomor_kursi"],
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
    kolom: ["id_pemesanan", "id_jadwal", "id_kursi"],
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
// VALIDASI STATUS PEMBAYARAN
// ================================

const STATUS_PEMBAYARAN = [
  "belum_bayar",
  "menunggu_verifikasi",
  "terverifikasi",
  "ditolak",
];

// ================================
// FUNGSI VALIDASI ID
// ================================

function validasiID(nilaiId) {
  return /^\d+$/.test(nilaiId);
}

// ================================
// FUNGSI GENERIC CRUD
// ================================

function buatCRUD(namaTabel, konfigurasi) {
  const { id, kolom } = konfigurasi;

  // ================================
  // READ: SEMUA DATA
  // ================================

  app.get(`/api/admin/${namaTabel}`, async (req, res) => {
    try {
      const hasil = await db.query(
        `SELECT * FROM ${namaTabel} ORDER BY ${id} DESC`,
      );

      return res.json({
        pesan: `Data ${namaTabel} berhasil diambil`,
        jumlah: hasil.rowCount,
        data: hasil.rows,
      });
    } catch (error) {
      console.error("ERROR READ:", error);

      return res.status(500).json({
        pesan: "Gagal mengambil data.",
      });
    }
  });

  // ================================
  // READ: BERDASARKAN ID
  // ================================

  app.get(`/api/admin/${namaTabel}/:id`, async (req, res) => {
    try {
      const { id: nilaiId } = req.params;

      if (!validasiID(nilaiId)) {
        return res.status(400).json({
          pesan: "ID harus berupa angka.",
        });
      }

      const hasil = await db.query(
        `SELECT * FROM ${namaTabel} WHERE ${id} = $1`,
        [nilaiId],
      );

      if (hasil.rowCount === 0) {
        return res.status(404).json({
          pesan: "Data tidak ditemukan.",
        });
      }

      return res.json({
        pesan: "Detail data berhasil diambil.",
        data: hasil.rows[0],
      });
    } catch (error) {
      console.error("ERROR DETAIL:", error);

      return res.status(500).json({
        pesan: "Gagal mengambil detail data.",
      });
    }
  });

  // ================================
  // CREATE: MENAMBAHKAN DATA
  // ================================

  app.post(`/api/admin/${namaTabel}`, async (req, res) => {
    try {
      const data = req.body;

      // ----------------------------
      // VALIDASI JADWAL BUS
      // ----------------------------

      if (namaTabel === "jadwal_bus") {
        const idKendaraan = data.id_kendaraan;

        if (!idKendaraan) {
          return res.status(400).json({
            pesan: "Kendaraan bus harus dipilih.",
          });
        }

        const cekKendaraan = await db.query(
          `SELECT jenis, status
     FROM kendaraan
     WHERE id_kendaraan = $1`,
          [idKendaraan],
        );

        if (cekKendaraan.rowCount === 0) {
          return res.status(404).json({
            pesan: "Kendaraan tidak ditemukan.",
          });
        }

        const kendaraan = cekKendaraan.rows[0];

        if (String(kendaraan.jenis).toLowerCase() !== "bus") {
          return res.status(400).json({
            pesan: "Jadwal bus hanya boleh menggunakan kendaraan jenis bus.",
          });
        }

        if (kendaraan.status !== "aktif") {
          return res.status(400).json({
            pesan: "Kendaraan bus sedang tidak aktif.",
          });
        }
      }

      // ----------------------------
      // VALIDASI KENDARAAN
      // ----------------------------

      if (namaTabel === "pemesanan") {
        const idKendaraan = data.id_kendaraan;

        if (!idKendaraan) {
          return res.status(400).json({
            pesan: "Kendaraan harus dipilih.",
          });
        }

        const cekKendaraan = await db.query(
          `SELECT status FROM kendaraan WHERE id_kendaraan = $1`,
          [idKendaraan],
        );

        if (cekKendaraan.rowCount === 0) {
          return res.status(404).json({
            pesan: "Kendaraan tidak ditemukan.",
          });
        }

        if (cekKendaraan.rows[0].status !== "aktif") {
          return res.status(400).json({
            pesan: "Kendaraan sedang tidak tersedia untuk dipesan.",
          });
        }
      }

      // ----------------------------
      // VALIDASI STATUS PEMBAYARAN
      // ----------------------------

      if (
        namaTabel === "pembayaran" &&
        data.status_pembayaran !== undefined &&
        !STATUS_PEMBAYARAN.includes(data.status_pembayaran)
      ) {
        return res.status(400).json({
          pesan: "Status pembayaran tidak valid.",
          status_diizinkan: STATUS_PEMBAYARAN,
        });
      }

      // ----------------------------
      // FILTER KOLOM
      // ----------------------------

      const kolomMasuk = kolom.filter((namaKolom) =>
        Object.prototype.hasOwnProperty.call(data, namaKolom),
      );

      if (kolomMasuk.length === 0) {
        return res.status(400).json({
          pesan: "Data yang dikirim tidak valid atau kosong.",
        });
      }

      const nilai = kolomMasuk.map((namaKolom) => data[namaKolom]);

      const placeholder = kolomMasuk.map((_, index) => `$${index + 1}`);

      const query = `
        INSERT INTO ${namaTabel}
        (${kolomMasuk.join(", ")})
        VALUES (${placeholder.join(", ")})
        RETURNING *
      `;

      const hasil = await db.query(query, nilai);

      return res.status(201).json({
        pesan: "Data berhasil ditambahkan.",
        data: hasil.rows[0],
      });
    } catch (error) {
      console.error("ERROR CREATE:", {
        tabel: namaTabel,
        pesan: error.message,
        kode: error.code,
        detail: error.detail,
        constraint: error.constraint,
      });

      if (error.code === "23505") {
        return res.status(409).json({
          pesan: "Data sudah terdaftar atau memiliki nilai yang sama.",
        });
      }

      if (error.code === "23503") {
        return res.status(409).json({
          pesan:
            "Data tidak dapat ditambahkan karena referensi tidak ditemukan atau masih digunakan.",
        });
      }

      if (error.code === "23514" || error.code === "22P02") {
        return res.status(400).json({
          pesan: "Data tidak sesuai dengan ketentuan database.",
        });
      }

      return res.status(500).json({
        pesan: "Gagal menambahkan data.",
      });
    }
  });

  // ================================
  // UPDATE: MENGUBAH DATA
  // ================================

  app.put(`/api/admin/${namaTabel}/:id`, async (req, res) => {
    try {
      const { id: nilaiId } = req.params;
      const data = req.body;

      if (!validasiID(nilaiId)) {
        return res.status(400).json({
          pesan: "ID harus berupa angka.",
        });
      }

      // ----------------------------
      // VALIDASI EDIT JADWAL BUS
      // ----------------------------

      if (namaTabel === "jadwal_bus") {
        const jadwalLama = await db.query(
          `SELECT id_kendaraan
           FROM jadwal_bus
           WHERE id_jadwal = $1`,
          [nilaiId],
        );

        if (jadwalLama.rowCount === 0) {
          return res.status(404).json({
            pesan: "Jadwal bus tidak ditemukan.",
          });
        }

        const idKendaraan =
          data.id_kendaraan ?? jadwalLama.rows[0].id_kendaraan;

        const cekKendaraan = await db.query(
          `SELECT jenis, status
           FROM kendaraan
           WHERE id_kendaraan = $1`,
          [idKendaraan],
        );

        if (cekKendaraan.rowCount === 0) {
          return res.status(404).json({
            pesan: "Kendaraan tidak ditemukan.",
          });
        }

        const kendaraan = cekKendaraan.rows[0];

        if (String(kendaraan.jenis).toLowerCase() !== "bus") {
          return res.status(400).json({
            pesan: "Jadwal bus hanya boleh menggunakan kendaraan jenis bus.",
          });
        }

        if (kendaraan.status !== "aktif") {
          return res.status(400).json({
            pesan: "Kendaraan bus sedang tidak aktif.",
          });
        }
      }

      // ----------------------------
      // VALIDASI STATUS PEMBAYARAN
      // ----------------------------

      if (
        namaTabel === "pembayaran" &&
        data.status_pembayaran !== undefined &&
        !STATUS_PEMBAYARAN.includes(data.status_pembayaran)
      ) {
        return res.status(400).json({
          pesan: "Status pembayaran tidak valid.",
          status_diizinkan: STATUS_PEMBAYARAN,
        });
      }

      // ----------------------------
      // FILTER KOLOM
      // ----------------------------

      const kolomMasuk = kolom.filter((namaKolom) =>
        Object.prototype.hasOwnProperty.call(data, namaKolom),
      );

      if (kolomMasuk.length === 0) {
        return res.status(400).json({
          pesan: "Tidak ada data yang akan diperbarui.",
        });
      }

      const nilai = kolomMasuk.map((namaKolom) => data[namaKolom]);

      const setQuery = kolomMasuk.map(
        (namaKolom, index) => `${namaKolom} = $${index + 1}`,
      );

      nilai.push(nilaiId);

      const query = `
        UPDATE ${namaTabel}
        SET ${setQuery.join(", ")}
        WHERE ${id} = $${nilai.length}
        RETURNING *
      `;

      const hasil = await db.query(query, nilai);

      // Sinkronisasi status pemesanan setelah pembayaran diverifikasi
      if (
        namaTabel === "pembayaran" &&
        data.status_pembayaran === "terverifikasi"
      ) {
        await db.query(
          `UPDATE pemesanan
     SET status_pemesanan = 'dikonfirmasi'
     WHERE id_pemesanan = (
       SELECT id_pemesanan
       FROM pembayaran
       WHERE id_pembayaran = $1
     )`,
          [nilaiId],
        );
      }

      if (hasil.rowCount === 0) {
        return res.status(404).json({
          pesan: "Data tidak ditemukan.",
        });
      }

      return res.json({
        pesan: "Data berhasil diperbarui.",
        data: hasil.rows[0],
      });
    } catch (error) {
      console.error("ERROR UPDATE:", {
        tabel: namaTabel,
        id: req.params.id,
        pesan: error.message,
        kode: error.code,
        detail: error.detail,
        constraint: error.constraint,
      });

      if (error.code === "23505") {
        return res.status(409).json({
          pesan: "Data sudah terdaftar atau memiliki nilai yang sama.",
        });
      }

      if (error.code === "23503") {
        return res.status(409).json({
          pesan:
            "Data tidak dapat diperbarui karena referensi tidak ditemukan atau masih digunakan.",
        });
      }

      if (error.code === "23514" || error.code === "22P02") {
        return res.status(400).json({
          pesan: "Data tidak sesuai dengan ketentuan database.",
        });
      }

      return res.status(500).json({
        pesan: "Gagal memperbarui data.",
      });
    }
  });

  // ================================
  // DELETE: MENGHAPUS DATA
  // ================================

  app.delete(`/api/admin/${namaTabel}/:id`, async (req, res) => {
    try {
      const { id: nilaiId } = req.params;

      if (!validasiID(nilaiId)) {
        return res.status(400).json({
          pesan: "ID harus berupa angka.",
        });
      }

      const hasil = await db.query(
        `DELETE FROM ${namaTabel}
         WHERE ${id} = $1
         RETURNING *`,
        [nilaiId],
      );

      if (hasil.rowCount === 0) {
        return res.status(404).json({
          pesan: "Data tidak ditemukan.",
        });
      }

      return res.json({
        pesan: "Data berhasil dihapus.",
        data: hasil.rows[0],
      });
    } catch (error) {
      console.error("ERROR DELETE:", {
        tabel: namaTabel,
        id: req.params.id,
        pesan: error.message,
        kode: error.code,
        detail: error.detail,
        constraint: error.constraint,
      });

      // KENDARAAN MASIH DIGUNAKAN DATA LAIN

      if (error.code === "23503" && namaTabel === "kendaraan") {
        return res.status(409).json({
          pesan:
            "Kendaraan tidak dapat dihapus karena masih memiliki riwayat pemesanan atau digunakan oleh data lain.",
        });
      }

      // FOREIGN KEY TABEL LAIN

      if (error.code === "23503") {
        return res.status(409).json({
          pesan: `Data ${namaTabel} tidak dapat dihapus karena masih digunakan oleh data lain.`,
        });
      }

      return res.status(500).json({
        pesan: "Terjadi kesalahan saat menghapus data.",
      });
    }
  });
}

// ================================
// LOGIN ADMINISTRATOR
// ================================

app.post("/api/login", loginLimiter, async (req, res) => {
  const { username, password } = req.body;

  try {
    if (!username || !password) {
      return res.status(400).json({
        pesan: "Username dan password wajib diisi.",
      });
    }

    const result = await db.query(
      `SELECT id_admin, username, password_hash
       FROM administrator
       WHERE username = $1`,
      [username],
    );

    if (result.rowCount === 0) {
      return res.status(401).json({
        pesan: "Username atau password salah.",
      });
    }

    const admin = result.rows[0];

    let cocok = false;

    // Memeriksa password bcrypt atau password lama.
    if (/^\$2[aby]\$/.test(admin.password_hash)) {
      cocok = await bcrypt.compare(String(password), admin.password_hash);
    } else {
      cocok = String(password) === admin.password_hash;

      // Migrasi password lama menjadi bcrypt.
      if (cocok) {
        const passwordBaru = await bcrypt.hash(String(password), 12);

        await db.query(
          `UPDATE administrator
           SET password_hash = $1
           WHERE id_admin = $2`,
          [passwordBaru, admin.id_admin],
        );
      }
    }

    if (!cocok) {
      return res.status(401).json({
        pesan: "Username atau password salah.",
      });
    }

    // Membuat JWT.
    const token = jwt.sign(
      {
        id_admin: admin.id_admin,
        username: admin.username,
      },
      JWT_SECRET,
      {
        expiresIn: JWT_EXPIRES_IN,
      },
    );

    return res.json({
      pesan: "Login berhasil.",
      data: {
        id_admin: admin.id_admin,
        username: admin.username,
        token,
      },
    });
  } catch (error) {
    console.error("ERROR LOGIN:", error);

    return res.status(500).json({
      pesan: "Terjadi kesalahan pada server.",
    });
  }
});

// =====================================
// API PUBLIK PENCARIAN TIKET
// =====================================
app.post("/api/tiket/cari", async (req, res) => {
  try {
    const { kode_booking, nomor_whatsapp } = req.body;

    if (!kode_booking || !nomor_whatsapp) {
      return res.status(400).json({
        pesan: "Kode booking dan nomor WhatsApp wajib diisi.",
      });
    }

    const hasil = await db.query(
      `SELECT
        p.id_pemesanan,
        p.kode_booking,
        p.id_kendaraan,
        p.id_jadwal,
        p.jenis_pemesanan,
        p.tanggal_mulai,
        p.tanggal_selesai,
        p.lokasi_jemput,
        p.tujuan,
        p.jumlah_penumpang,
        p.total_harga,
        p.status_pemesanan,

        pl.nama,
        pl.nomor_whatsapp,

        v.nama_kendaraan,

        jb.jam_berangkat,

        b.metode_pembayaran,
        b.status_pembayaran,
        b.bukti_pembayaran,
        b.id_pembayaran

      FROM pemesanan p
      JOIN pelanggan pl
        ON pl.id_pelanggan = p.id_pelanggan
      JOIN kendaraan v
        ON v.id_kendaraan = p.id_kendaraan
      LEFT JOIN jadwal_bus jb
        ON jb.id_jadwal = p.id_jadwal
      LEFT JOIN pembayaran b
        ON b.id_pemesanan = p.id_pemesanan

      WHERE UPPER(p.kode_booking) = UPPER($1)
        AND regexp_replace(pl.nomor_whatsapp, '\\D', '', 'g')
            = regexp_replace($2, '\\D', '', 'g')

      LIMIT 1`,
      [kode_booking.trim(), nomor_whatsapp.trim()],
    );

    if (!hasil.rowCount) {
      return res.status(404).json({
        pesan: "Data pesanan tidak cocok.",
      });
    }

    const p = hasil.rows[0];

    const detail = await db.query(
      `SELECT k.nomor_kursi
       FROM detail_kursi dk
       JOIN kursi k ON k.id_kursi = dk.id_kursi
       WHERE dk.id_pemesanan = $1
       ORDER BY k.nomor_kursi`,
      [p.id_pemesanan],
    );

    return res.json({
      pesan: "Tiket berhasil ditemukan.",
      data: {
        pesanan: {
          id_pemesanan: p.id_pemesanan,
          kode_booking: p.kode_booking,
          id_kendaraan: p.id_kendaraan,
          id_jadwal: p.id_jadwal,
          jenis_pemesanan: p.jenis_pemesanan,
          tanggal_mulai: p.tanggal_mulai,
          tanggal_selesai: p.tanggal_selesai,
          lokasi_jemput: p.lokasi_jemput,
          tujuan: p.tujuan,
          jumlah_penumpang: p.jumlah_penumpang,
          total_harga: p.total_harga,
          status_pemesanan: p.status_pemesanan,
        },
        pelanggan: {
          nama: p.nama,
          nomor_whatsapp: p.nomor_whatsapp,
        },
        kendaraan: {
          nama_kendaraan: p.nama_kendaraan,
        },
        jadwal: p.id_jadwal
          ? {
              jam_berangkat: p.jam_berangkat,
            }
          : null,
        pembayaran: p.id_pembayaran
          ? {
              id_pembayaran: p.id_pembayaran,
              metode_pembayaran: p.metode_pembayaran,
              status_pembayaran: p.status_pembayaran,
              bukti_pembayaran: p.bukti_pembayaran,
            }
          : null,
        kursi: detail.rows.map((x) => x.nomor_kursi),
      },
    });
  } catch (error) {
    console.error("ERROR CARI TIKET:", error);

    return res.status(500).json({
      pesan: "Gagal mengambil data tiket.",
    });
  }
});

// =====================================
// API PUBLIK UNGGAH BUKTI PEMBAYARAN
// =====================================
app.post("/api/tiket/bukti", async (req, res) => {
  try {
    const { kode_booking, nomor_whatsapp, bukti_pembayaran } = req.body;

    if (!kode_booking || !nomor_whatsapp || !bukti_pembayaran) {
      return res.status(400).json({
        pesan: "Data pembayaran belum lengkap.",
      });
    }

    if (
      typeof bukti_pembayaran !== "string" ||
      !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(bukti_pembayaran) ||
      bukti_pembayaran.length > 5 * 1024 * 1024
    ) {
      return res.status(400).json({
        pesan:
          "Bukti harus berupa gambar JPG, PNG, atau WEBP dengan ukuran maksimal sekitar 3,75 MB.",
      });
    }

    const hasil = await db.query(
      `SELECT
        p.id_pemesanan,
        p.status_pemesanan,
        pl.nomor_whatsapp,
        b.id_pembayaran,
        b.metode_pembayaran,
        b.status_pembayaran
      FROM pemesanan p
      JOIN pelanggan pl
        ON pl.id_pelanggan = p.id_pelanggan
      JOIN pembayaran b
        ON b.id_pemesanan = p.id_pemesanan
      WHERE UPPER(p.kode_booking) = UPPER($1)
        AND regexp_replace(pl.nomor_whatsapp, '\\D', '', 'g')
            = regexp_replace($2, '\\D', '', 'g')
      LIMIT 1`,
      [kode_booking.trim(), nomor_whatsapp.trim()],
    );

    if (!hasil.rowCount) {
      return res.status(404).json({
        pesan: "Data pesanan tidak cocok.",
      });
    }

    const p = hasil.rows[0];

    if (["ditolak", "dibatalkan"].includes(p.status_pemesanan)) {
      return res.status(400).json({
        pesan: "Pesanan sudah dibatalkan.",
      });
    }

    if (p.metode_pembayaran !== "transfer") {
      return res.status(400).json({
        pesan: "Unggah bukti hanya berlaku untuk pembayaran transfer.",
      });
    }

    if (p.status_pembayaran === "terverifikasi") {
      return res.status(400).json({
        pesan: "Pembayaran sudah diverifikasi.",
      });
    }

    await db.query(
      `UPDATE pembayaran
       SET bukti_pembayaran = $1,
           status_pembayaran = 'menunggu_verifikasi'
       WHERE id_pembayaran = $2`,
      [bukti_pembayaran, p.id_pembayaran],
    );

    return res.json({
      pesan: "Bukti pembayaran berhasil dikirim dan menunggu verifikasi.",
    });
  } catch (error) {
    console.error("ERROR UNGGAH BUKTI:", error);

    return res.status(500).json({
      pesan: "Gagal mengunggah bukti pembayaran.",
    });
  }
});

// =====================================
// API PUBLIK PEMBATALAN PESANAN
// =====================================
app.post("/api/tiket/batal", async (req, res) => {
  let client;
  let transaksi = false;

  try {
    const { kode_booking, nomor_whatsapp } = req.body;

    if (!kode_booking || !nomor_whatsapp) {
      return res.status(400).json({
        pesan: "Kode booking dan nomor WhatsApp wajib diisi.",
      });
    }

    client = await db.connect();

    await client.query("BEGIN");
    transaksi = true;

    const hasil = await client.query(
      `SELECT
         p.id_pemesanan,
         p.status_pemesanan,
         pl.nomor_whatsapp
       FROM pemesanan p
       JOIN pelanggan pl
         ON pl.id_pelanggan = p.id_pelanggan
       WHERE UPPER(p.kode_booking) = UPPER($1)
         AND regexp_replace(pl.nomor_whatsapp, '\\D', '', 'g')
             = regexp_replace($2, '\\D', '', 'g')
       FOR UPDATE OF p`,
      [kode_booking.trim(), nomor_whatsapp.trim()],
    );

    if (!hasil.rowCount) {
      await client.query("ROLLBACK");
      transaksi = false;

      return res.status(404).json({
        pesan: "Data pesanan tidak cocok.",
      });
    }

    const pesanan = hasil.rows[0];

    if (
      !["menunggu_pembayaran", "dikonfirmasi"].includes(
        pesanan.status_pemesanan,
      )
    ) {
      await client.query("ROLLBACK");
      transaksi = false;

      return res.status(400).json({
        pesan: "Pesanan tidak dapat dibatalkan pada status saat ini.",
      });
    }

    await client.query(
      `UPDATE pemesanan
       SET status_pemesanan = 'dibatalkan'
       WHERE id_pemesanan = $1`,
      [pesanan.id_pemesanan],
    );

    await client.query("COMMIT");
    transaksi = false;

    return res.json({
      pesan: "Pesanan berhasil dibatalkan.",
    });
  } catch (error) {
    if (transaksi) await client.query("ROLLBACK");

    console.error("ERROR PEMBATALAN PESANAN:", error);

    return res.status(500).json({
      pesan: "Gagal membatalkan pesanan.",
    });
  } finally {
    if (client) client.release();
  }
});

// ================================
// API PUBLIK KURSI TERISI
// ================================

app.get("/api/kursi-terisi/:idJadwal", async (req, res) => {
  try {
    const { idJadwal } = req.params;

    if (!/^\d+$/.test(idJadwal)) {
      return res.status(400).json({
        pesan: "ID jadwal tidak valid.",
      });
    }

    const hasil = await db.query(
      `
      SELECT DISTINCT dk.id_kursi
      FROM detail_kursi dk
      INNER JOIN pemesanan p
        ON p.id_pemesanan = dk.id_pemesanan
      WHERE dk.id_jadwal = $1
        AND p.status_pemesanan NOT IN ('ditolak', 'dibatalkan')
      `,
      [idJadwal],
    );

    res.json({
      pesan: "Data kursi terisi berhasil diambil.",
      data: hasil.rows.map((item) => String(item.id_kursi)),
    });
  } catch (error) {
    console.error("ERROR KURSI TERISI:", error);

    res.status(500).json({
      pesan: "Gagal mengambil data kursi terisi.",
    });
  }
});

// MENGAMBIL KURSI BERDASARKAN KENDARAAN
app.get("/api/kursi/:idKendaraan", async (req, res) => {
  try {
    const { idKendaraan } = req.params;

    if (!/^\d+$/.test(idKendaraan)) {
      return res.status(400).json({
        pesan: "ID kendaraan tidak valid.",
      });
    }

    const hasil = await db.query(
      `
      SELECT
        k.id_kursi,
        k.id_kendaraan,
        k.nomor_kursi
      FROM kursi k
      INNER JOIN kendaraan v
        ON v.id_kendaraan = k.id_kendaraan
      WHERE k.id_kendaraan = $1
        AND v.status = 'aktif'
      ORDER BY k.nomor_kursi
      `,
      [idKendaraan],
    );

    res.json({
      pesan: "Data kursi berhasil diambil.",
      data: hasil.rows,
    });
  } catch (error) {
    console.error("ERROR KURSI PUBLIK:", error);

    res.status(500).json({
      pesan: "Gagal mengambil data kursi.",
    });
  }
});
// KENDARAAN AKTIF
app.get("/api/kendaraan", async (req, res) => {
  try {
    const hasil = await db.query(`
      SELECT
        id_kendaraan,
        id_kategori,
        nama_kendaraan,
        jenis,
        kapasitas,
        harga_per_hari,
        deskripsi,
        fasilitas,
        gambar,
        status
      FROM kendaraan
      WHERE status = 'aktif'
      ORDER BY id_kendaraan DESC
    `);

    res.json({
      pesan: "Data kendaraan berhasil diambil.",
      data: hasil.rows,
    });
  } catch (error) {
    console.error("ERROR KENDARAAN PUBLIK:", error);
    res.status(500).json({
      pesan: "Gagal mengambil data kendaraan.",
    });
  }
});

// KATEGORI KENDARAAN
app.get("/api/kategori_kendaraan", async (req, res) => {
  try {
    const hasil = await db.query(`
      SELECT id_kategori, nama_kategori, deskripsi
      FROM kategori_kendaraan
      ORDER BY id_kategori DESC
    `);

    res.json({
      pesan: "Data kategori berhasil diambil.",
      data: hasil.rows,
    });
  } catch (error) {
    console.error("ERROR KATEGORI PUBLIK:", error);
    res.status(500).json({
      pesan: "Gagal mengambil data kategori.",
    });
  }
});

// RUTE AKTIF
app.get("/api/rute", async (req, res) => {
  try {
    const hasil = await db.query(`
      SELECT
        id_rute,
        kota_asal,
        kota_tujuan,
        jarak_km,
        tarif_dasar,
        status
      FROM rute
      WHERE status = 'aktif'
      ORDER BY id_rute DESC
    `);

    res.json({
      pesan: "Data rute berhasil diambil.",
      data: hasil.rows,
    });
  } catch (error) {
    console.error("ERROR RUTE PUBLIK:", error);
    res.status(500).json({
      pesan: "Gagal mengambil data rute.",
    });
  }
});

// JADWAL BUS AKTIF
app.get("/api/jadwal_bus", async (req, res) => {
  try {
    const hasil = await db.query(`
      SELECT
        id_jadwal,
        id_kendaraan,
        id_rute,
        tanggal_berangkat,
        jam_berangkat,
        harga_per_kursi,
        status
      FROM jadwal_bus
      WHERE status = 'aktif'
        AND tanggal_berangkat >= CURRENT_DATE
      ORDER BY tanggal_berangkat, jam_berangkat
    `);

    res.json({
      pesan: "Data jadwal berhasil diambil.",
      data: hasil.rows,
    });
  } catch (error) {
    console.error("ERROR JADWAL PUBLIK:", error);
    res.status(500).json({
      pesan: "Gagal mengambil data jadwal.",
    });
  }
});

// ================================
// MELINDUNGI SELURUH ENDPOINT ADMIN
// ================================

app.use("/api/admin", verifikasiAdmin);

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