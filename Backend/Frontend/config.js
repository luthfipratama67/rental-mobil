// Sesuaikan file ini jika URL API atau nilai status di database Anda berbeda.
window.CONFIG = {
  API: "http://localhost:5000/api",
  NAMA_USAHA: "JalanTerus Rental",
  REKENING: "BCA 1234567890 a.n. JalanTerus Rental (contoh)",
  MAKS_KURSI: 6,
  // PIN demo: HANYA menyembunyikan tampilan, bukan keamanan sungguhan.
  PIN_ADMIN_DEMO: "admin123",

  // Harus sama dengan nilai yang diterima kolom status (ENUM / CHECK) di database.
  STATUS: {
    kendaraan: ["tersedia", "disewa", "perawatan"],
    sopir: ["tersedia", "bertugas", "nonaktif"],
    rute: ["aktif", "nonaktif"],
    jadwal: ["tersedia", "berangkat", "selesai", "dibatalkan"],
    pemesanan: ["menunggu", "dikonfirmasi", "berlangsung", "selesai", "ditolak", "dibatalkan"],
    pembayaran: ["menunggu", "menunggu_verifikasi", "lunas", "ditolak"],
  },
  // Pesanan dengan status ini tidak lagi menahan kursi / kendaraan.
  STATUS_BATAL: ["ditolak", "dibatalkan"],
};
