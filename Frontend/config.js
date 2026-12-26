// Sesuaikan file ini jika URL API atau nilai status di database Anda berbeda.
window.CONFIG = {
  API: "http://localhost:5000/api",
  NAMA_USAHA: "Armada Pratama",
  REKENING: "BCA 1234567890 a.n. Armada Pratama",
  MAKS_KURSI: null, // Maksimal kursi per kendaraan (null = tidak dibatasi)
  // PIN demo: HANYA menyembunyikan tampilan, bukan keamanan sungguhan.
  PIN_ADMIN_DEMO: "admin123",

  // Harus sama dengan nilai yang diterima kolom status (ENUM / CHECK) di database.
  STATUS: {
    kendaraan: ["aktif", "nonaktif", "perawatan"],
    sopir: ["aktif", "nonaktif"],
    rute: ["aktif", "nonaktif"],
    jadwal: ["aktif", "nonaktif"],
    pemesanan: ["menunggu_pembayaran", "dikonfirmasi", "berlangsung", "selesai", "ditolak", "dibatalkan"],
    pembayaran: ["belum_bayar", "menunggu_verifikasi", "terverifikasi", "ditolak"],
  },
  // Pesanan dengan status ini tidak lagi menahan kursi / kendaraan.
  STATUS_BATAL: ["ditolak", "dibatalkan"],
};
