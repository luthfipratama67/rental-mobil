let D = { kendaraan: [], rute: [], jadwal_bus: [], kategori_kendaraan: [] };
let filterJenis = "";
const jenisDari = (k) => String(k.jenis || "").toLowerCase();

async function muat() {
  $("#daftar").innerHTML = Array(3)
    .fill('<div class="h-80 animate-pulse rounded-3xl bg-slate-200"></div>')
    .join("");
  try {
    const nama = Object.keys(D);
    const hasil = await Promise.all(nama.map((n) => api(n)));
    nama.forEach((n, i) => (D[n] = hasil[i]));
    tampilArmada();
  } catch (e) {
    $("#daftar").innerHTML =
      `<p class="col-span-full rounded-2xl bg-rose-50 p-6 text-rose-700">${esc(e.message)}</p>`;
  }
}

const foto = (k, kelas) =>
  gambarAman(k.gambar)
    ? `<img src="${esc(k.gambar)}" alt="${esc(k.nama_kendaraan)}" class="${kelas} w-full object-cover transition duration-500 group-hover:scale-110">`
    : `<div class="${kelas} flex w-full items-center justify-center bg-gradient-to-br from-slate-800 to-slate-600 text-7xl transition duration-500 group-hover:scale-110">${jenisDari(k) === "bus" ? "🚌" : "🚗"}</div>`;

const hargaBus = (k) => {
  const h = D.jadwal_bus
    .filter((j) => j.id_kendaraan == k.id_kendaraan && j.status === "aktif")
    .map((j) => Number(j.harga_per_kursi));
  return h.length
    ? `${rupiah(Math.min(...h))}<small class="font-medium text-slate-500">/kursi</small>`
    : '<small class="text-slate-500">Belum ada jadwal</small>';
};

function tampilArmada() {
  const list = D.kendaraan.filter(
    (k) =>
      k.status === "aktif" && (!filterJenis || jenisDari(k) === filterJenis),
  );
  $("#daftar").innerHTML = list.length
    ? list
        .map(
          (k, i) => `
      <article class="group animate-naik overflow-hidden rounded-3xl bg-white shadow-sm transition hover:-translate-y-2 hover:shadow-2xl" style="animation-delay:${i * 80}ms">
        <div class="overflow-hidden">${foto(k, "h-40 sm:h-44")}</div>
        <div class="p-4 sm:p-5">
          <div class="flex items-start justify-between gap-2"><h3 class="text-base font-bold sm:text-lg">${esc(k.nama_kendaraan)}</h3>${badge(k.status)}</div>
          <p class="text-sm text-slate-500">${esc(D.kategori_kendaraan.find((c) => c.id_kategori == k.id_kategori)?.nama_kategori || k.jenis)} · ${esc(k.kapasitas)} kursi</p>
          <p class="mt-3 text-xl font-extrabold">${jenisDari(k) === "bus" ? hargaBus(k) : `${rupiah(k.harga_per_hari)}<small class="font-medium text-slate-500">/hari</small>`}</p>
          <button class="btn btn-gelap mt-4 w-full" data-detail="${esc(k.id_kendaraan)}">Lihat detail</button>
        </div>
      </article>`,
        )
        .join("")
    : '<p class="col-span-full text-slate-500">Belum ada kendaraan. Tambahkan lewat halaman admin.</p>';
}

function detail(id) {
  const k = D.kendaraan.find(
    (x) => x.id_kendaraan == id && x.status === "aktif",
  );
  if (!k) {
    return toast("Kendaraan sedang tidak tersedia.", true);
  }
  modal(`
    <div class="group overflow-hidden rounded-2xl">${foto(k, "h-44 sm:h-60")}</div>
    <h3 class="mt-4 text-xl font-extrabold sm:text-2xl">${esc(k.nama_kendaraan)}</h3>
    <p class="text-slate-500">${esc(k.jenis)} · kapasitas ${esc(k.kapasitas)}</p>
    <p class="mt-3">${esc(k.deskripsi)}</p>
    <div class="mt-3 flex flex-wrap gap-2">${String(k.fasilitas || "")
      .split(",")
      .filter((f) => f.trim())
      .map(
        (f) =>
          `<span class="rounded-full bg-amber-50 px-3 py-1 text-sm">✓ ${esc(f.trim())}</span>`,
      )
      .join("")}</div>
    <button class="btn btn-utama mt-6 w-full" data-pesan="${esc(k.id_kendaraan)}" ${k.status === "perawatan" ? "disabled" : ""}>Pesan sekarang</button>`);
}

/* ---------- FORM PEMESANAN ---------- */
let F; // keadaan form aktif

function formPesan(id) {
  const k = D.kendaraan.find(
    (x) => x.id_kendaraan == id && x.status === "aktif",
  );

  if (!k) {
    return toast("Kendaraan sedang tidak tersedia untuk dipesan.", true);
  }
  const bus = jenisDari(k) === "bus";
  F = {
    k,
    bus,
    kursi: new Map(),
    dibuka: Date.now(),
    total: 0,
    jadwal: null,
  };
  const jadwal = D.jadwal_bus
    .filter(
      (j) =>
        j.id_kendaraan == id &&
        j.status === "aktif" &&
        tgl(j.tanggal_berangkat) >= hariIni(),
    )
    .sort((x, y) =>
      (tgl(x.tanggal_berangkat) + x.jam_berangkat).localeCompare(
        tgl(y.tanggal_berangkat) + y.jam_berangkat,
      ),
    );
  F.daftarJadwal = jadwal;
  const rute = D.rute.filter((r) => jadwal.some((j) => j.id_rute == r.id_rute));
  const f = (label, html) =>
    `<label class="block text-sm font-bold">${label}<div class="mt-1 font-normal">${html}</div></label>`;

  modal(`
    <h3 class="pr-10 text-xl sm:text-2xl font-extrabold">Pesan ${esc(k.nama_kendaraan)}</h3>
    <form id="formPesan" class="mt-5 space-y-6">
      <fieldset class="space-y-3"><legend class="mb-2 font-extrabold text-amber-600">1. Perjalanan</legend>
      ${
        bus
          ? (jadwal.length
              ? `
        <div class="grid gap-3 sm:grid-cols-2">
          ${f("Rute", `<select class="input" id="rute" required><option value="">Pilih rute</option>${rute.map((r) => `<option value="${esc(r.id_rute)}">${esc(r.kota_asal)} → ${esc(r.kota_tujuan)}</option>`).join("")}</select>`)}
          ${f("Tanggal berangkat", '<select class="input" id="tanggal" required disabled><option value="">Pilih rute dulu</option></select>')}
        </div>
        ${f("Jadwal", '<select class="input" id="jadwal" required disabled><option value="">Pilih tanggal dulu</option></select>')}
        ${f("Titik penjemputan", '<input class="input" name="lokasi_jemput" required maxlength="100" placeholder="Terminal / alamat">')}`
              : '<p class="rounded-xl bg-amber-50 p-4">Belum ada jadwal tersedia untuk bus ini.</p>') +
            '<div id="denah" aria-live="polite"></div>'
          : `
        <div class="grid gap-3 sm:grid-cols-2">
          ${f("Tanggal mulai", `<input type="date" class="input" name="tanggal_mulai" min="${hariIni()}" required>`)}
          ${f("Tanggal selesai", `<input type="date" class="input" name="tanggal_selesai" min="${hariIni()}" required>`)}
          ${f("Lokasi penjemputan", '<input class="input" name="lokasi_jemput" required maxlength="100">')}
          ${f("Lokasi pengembalian / tujuan", '<input class="input" name="tujuan" required maxlength="100">')}
          ${bus ? f("Jumlah penumpang",`<input type="number" class="input" name="jumlah_penumpang" min="1" max="${esc(k.kapasitas)}" value="1" required>`) : ""}
        </div>`
      }
      </fieldset>
      <fieldset class="grid gap-3 sm:grid-cols-2"><legend class="mb-2 font-extrabold text-amber-600">2. Data pemesan</legend>
        ${f("Nama lengkap", '<input class="input" name="nama" required minlength="3" maxlength="100" autocomplete="name">')}
        ${f("Nomor KTP (16 digit)", '<input class="input" name="nomor_ktp" required pattern="\\d{16}" inputmode="numeric" maxlength="16">')}
        ${f("Nomor WhatsApp aktif", '<input class="input" name="nomor_whatsapp" required pattern="(\\+?62|0)8\\d{7,12}" inputmode="tel" placeholder="08xxxxxxxxxx">')}
        ${f("Email (opsional)", '<input type="email" class="input" name="email" maxlength="100">')}
      </fieldset>
      <fieldset class="space-y-3"><legend class="mb-2 font-extrabold text-amber-600">3. Pembayaran</legend>
      <select class="input" name="metode">
        <option value="transfer">Transfer bank (manual)</option>
        <option value="tunai">Tunai saat penjemputan</option>
      </select>
      <input name="website" tabindex="-1" autocomplete="off" class="absolute -left-[9999px]" aria-hidden="true">
        ${f('Verifikasi anti-bot: <span id="soal">memuat...</span> = ?', '<input class="input" name="captcha" required inputmode="numeric">')}
      </fieldset>
      <div class="rounded-2xl bg-slate-950 p-4 sm:p-5 text-white">
        <p id="rincian" class="text-sm text-slate-400">Lengkapi perjalanan untuk melihat biaya.</p>
        <p class="text-2xl sm:text-3xl font-extrabold text-amber-400" id="total">Rp0</p>
      </div>
      <button class="btn btn-utama w-full" ${bus && !jadwal.length ? "disabled" : ""}>Checkout</button>
    </form>`);

  $("#formPesan").addEventListener("input", hitung);
  $("#formPesan").addEventListener("submit", kirim);
  if (bus && jadwal.length) pasangPilihanBus();
  muatCaptcha();
}

// Soal anti-bot dibuat dan diperiksa oleh server
async function muatCaptcha() {
  try {
    const c = await api("captcha");
    F.captchaId = c.id;
    const soal = $("#soal");
    if (soal) soal.textContent = c.soal;
  } catch (e) {
    toast(e.message, true);
  }
}

function pasangPilihanBus() {
  const rute = $("#rute"),
    tanggal = $("#tanggal"),
    jadwal = $("#jadwal");
  const kosongkan = () => {
    F.kursi.clear();
    F.jadwal = null;

    // Sembunyikan denah sampai jadwal dipilih
    $("#denah").innerHTML = "";

    hitung();
  };
  const opsi = (el, teks, list) => {
    el.innerHTML =
      `<option value="">${teks}</option>` +
      list
        .map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`)
        .join("");
    el.disabled = !list.length;
  };
  rute.onchange = () => {
    const t = [
      ...new Set(
        F.daftarJadwal
          .filter((j) => j.id_rute == rute.value)
          .map((j) => tgl(j.tanggal_berangkat)),
      ),
    ];
    opsi(
      tanggal,
      "Pilih tanggal",
      t.map((x) => [x, tglID(x)]),
    );
    opsi(jadwal, "Pilih tanggal dulu", []);
    kosongkan();
  };
  tanggal.onchange = () => {
    const l = F.daftarJadwal.filter(
      (j) =>
        j.id_rute == rute.value && tgl(j.tanggal_berangkat) === tanggal.value,
    );
    opsi(
      jadwal,
      "Pilih jadwal",
      l.map((j) => [
        j.id_jadwal,
        `Pukul ${jam(j.jam_berangkat)} · ${rupiah(j.harga_per_kursi)}`,
      ]),
    );
    kosongkan();
  };
  jadwal.onchange = () => {
    kosongkan();
    F.jadwal = F.daftarJadwal.find((j) => j.id_jadwal == jadwal.value) || null;
    if (F.jadwal) denahKursi();
    hitung();
  };
}

async function kursiTerisi(idJadwal) {
  const hasil = await api(`kursi-terisi/${idJadwal}`);

  return new Set(hasil);
}

function gambarDenah(kursi, terisi, judul, pratinjau = false) {
  // 5 kursi terakhir menjadi deret belakang
  const depan = kursi.length >= 9 ? kursi.length - 5 : kursi.length;
  const tombol = (s) =>
    `<button type="button" class="kursi" ${pratinjau ? "disabled" : `data-kursi="${esc(s.id_kursi)}"`} data-no="${esc(s.nomor_kursi)}" aria-pressed="false" ${terisi.has(String(s.id_kursi)) ? "disabled" : ""}>${esc(s.nomor_kursi)}</button>`;
  const pintu =
    '<div class="col-span-5 flex py-1"><span class="rounded-r-lg border-l-4 border-amber-500 bg-amber-100 px-2 py-2 text-[10px] font-bold text-amber-800">🚪 PINTU BELAKANG</span></div>';
  return `
    <p class="mb-2 text-sm font-bold">${judul}</p>
    <div class="mx-auto w-full max-w-[320px] animate-muncul rounded-t-[3rem] rounded-b-2xl border-4 border-slate-300 bg-slate-100 p-2 sm:p-3 ${pratinjau ? "pratinjau" : ""}">
      <div class="mb-4 flex justify-between border-b-2 border-dashed border-slate-300 px-2 pb-3 pt-1 text-xs font-bold text-slate-500"><span>🚪 PINTU DEPAN</span><span>🛞 SOPIR</span></div>
      <div class="grid grid-cols-[repeat(5,minmax(0,1fr))] gap-1.5 sm:gap-2">
        ${kursi
          .slice(0, depan)
          .map((s, i) => (i % 4 === 2 ? "<span></span>" : "") + tombol(s))
          .join("")}
        ${depan < kursi.length ? pintu + kursi.slice(depan).map(tombol).join("") : ""}
      </div>
    </div>
    ${pratinjau ? "" : '<p class="mt-3 flex justify-center gap-4 text-xs text-slate-500"><span>⬜ Kosong</span><span>🟧 Dipilih</span><span>◼️ Terisi</span></p>'}`;
}

// Tata letak sementara dari kapasitas, sebelum jadwal dipilih
function pratinjauDenah() {
  const kursi = nomorKursi(Number(F.k.kapasitas) || 0).map((no) => ({
    nomor_kursi: no,
  }));
  $("#denah").innerHTML = gambarDenah(
    kursi,
    new Set(),
    "Denah kursi (pilih jadwal untuk memilih kursi)",
    true,
  );
}

async function denahKursi() {
  const id = F.jadwal.id_jadwal;
  const wadah = $("#denah");

  wadah.innerHTML = `
        <div class="rounded-xl bg-slate-100 p-5 text-center">
            Memuat denah kursi...
        </div>
    `;

  try {
    const [kursi, terisi] = await Promise.all([
      api(`kursi/${F.k.id_kendaraan}`),
      kursiTerisi(id),
    ]);

    // Pastikan jadwal belum berubah
    if (F.jadwal?.id_jadwal != id) return;

    // Ambil kursi milik bus yang dipilih
    const kursiTerurut = kursi.sort((a, b) =>
      String(a.nomor_kursi).localeCompare(String(b.nomor_kursi), "id", {
        numeric: true,
      }),
    );

    console.log("ID Bus:", F.k.id_kendaraan);
    console.log("ID Jadwal:", id);
    console.log("Semua kursi:", kursi);
    console.log("Kursi bus:", kursi);
    console.log("Kursi terisi:", terisi);

    if (!kursi.length) {
      wadah.innerHTML = `
                <div class="rounded-xl bg-amber-50 p-4 text-amber-800">
                    <b>Denah kursi belum tersedia.</b>
                    <p class="mt-1 text-sm">
                        Admin perlu membuat kursi untuk bus ini.
                    </p>
                </div>
            `;
      return;
    }

    const tersedia = kursi.filter(
  (s) => !terisi.has(String(s.id_kursi)),
).length;

wadah.innerHTML = gambarDenah(
  kursiTerurut,
  terisi,
  `Pilih kursi (maks. ${kursi.length}) — tersedia ${tersedia}`,
);
  } catch (e) {
    console.error("Gagal memuat denah:", e);

    wadah.innerHTML = `
            <div class="rounded-xl bg-rose-50 p-4 text-rose-700">
                Gagal memuat denah kursi.
                <p class="text-sm">${esc(e.message)}</p>
            </div>
        `;
  }
}

function hariSewa(a, b) {
  return a && b && b >= a
    ? Math.round((new Date(b) - new Date(a)) / 864e5) + 1
    : 0;
}

function hitung() {
  const form = $("#formPesan");
  if (!form) return;
  let rinci = "Lengkapi perjalanan untuk melihat biaya.";
  F.total = 0;
  if (F.bus) {
    if (F.jadwal && F.kursi.size) {
      F.total = F.kursi.size * Number(F.jadwal.harga_per_kursi);
      rinci = `Kursi ${[...F.kursi.values()].join(", ")} · ${F.kursi.size} × ${rupiah(F.jadwal.harga_per_kursi)}`;
    }
  } else {
    const hari = hariSewa(form.tanggal_mulai.value, form.tanggal_selesai.value);
    if (hari) {
      F.total = hari * Number(F.k.harga_per_hari);
      rinci = `${hari} hari × ${rupiah(F.k.harga_per_hari)}`;
    }
  }
  $("#rincian").textContent = rinci;
  $("#total").textContent = rupiah(F.total);
}


async function kirim(e) {
  e.preventDefault();

  const form = e.target;
  const tombol = $("button.btn-utama", form);
  const v = Object.fromEntries(new FormData(form));

  if (v.website || Date.now() - F.dibuka < 3000)
    return toast("Pengiriman terlalu cepat, coba lagi.", true);

  if (
    Date.now() -
      Number(localStorage.getItem("pesanTerakhir") || 0) <
    30000
  ) {
    return toast("Tunggu 30 detik sebelum memesan lagi.", true);
  }

  if (F.bus && !F.kursi.size)
    return toast("Pilih minimal satu kursi.", true);

  if (!F.total)
    return toast("Periksa tanggal pemesanan.", true);

  if (F.bus && !F.jadwal)
    return toast("Silakan pilih jadwal bus.", true);

  tombol.disabled = true;
  tombol.textContent = "Memproses...";

  let pesananBerhasil = null;

  try {
    const rute = F.bus
      ? D.rute.find((x) => x.id_rute == F.jadwal.id_rute)
      : null;

    if (F.bus && !rute)
      throw new Error("Data rute tidak ditemukan.");

    const dataPemesanan = {
      pelanggan: {
        nama: v.nama.trim(),
        nomor_ktp: v.nomor_ktp.trim(),
        nomor_whatsapp: normalWA(v.nomor_whatsapp),
        email: v.email.trim() || null,
      },

      id_kendaraan: Number(F.k.id_kendaraan),

      id_jadwal: F.bus
        ? Number(F.jadwal.id_jadwal)
        : null,

      jenis_pemesanan: F.bus ? "bus" : "mobil",

      tanggal_mulai: F.bus
        ? tgl(F.jadwal.tanggal_berangkat)
        : v.tanggal_mulai,

      tanggal_selesai: F.bus
        ? tgl(F.jadwal.tanggal_berangkat)
        : v.tanggal_selesai,

      lokasi_jemput: v.lokasi_jemput.trim(),

      tujuan: F.bus
        ? rute.kota_tujuan
        : v.tujuan.trim(),

      jumlah_penumpang: F.bus
        ? F.kursi.size
        : 1,

      kursi: F.bus
        ? [...F.kursi.keys()].map(Number)
        : [],

      metode_pembayaran: v.metode,

      captcha_id: F.captchaId,
      captcha: v.captcha,
      website: v.website,
    };

    // Kirim seluruh pemesanan melalui satu transaksi backend.
    pesananBerhasil = await api(
      "pemesanan",
      "POST",
      dataPemesanan,
    );

    // Simpan waktu checkout agar tidak terjadi spam.
    localStorage.setItem("pesanTerakhir", Date.now());

    // Tampilkan tiket setelah pesanan berhasil dibuat.
    try {
      await tiket(
        pesananBerhasil.kode_booking,
        v.nomor_whatsapp,
      );

      toast("Pesanan berhasil dibuat.");
    } catch (errorTiket) {
      // Pesanan sudah tersimpan. Jangan menganggap checkout gagal.
      toast(
        `Pesanan berhasil dibuat. Kode booking: ${pesananBerhasil.kode_booking}. Gunakan kode dan nomor WhatsApp untuk mengecek tiket.`,
        true,
      );

      console.error("Gagal menampilkan tiket:", errorTiket);
    }
  } catch (err) {
    toast(err.message || "Gagal membuat pesanan.", true);
    // Soal hanya bisa dipakai sekali
    form.captcha.value = "";
    muatCaptcha();
  } finally {
    tombol.disabled = false;
    tombol.textContent = "Checkout";
  }
}

/* ---------- TIKET / CEK STATUS ---------- */

async function tiket(kode, wa) {
  const data = await api("tiket/cari", "POST", {
    kode_booking: kode.trim().toUpperCase(),
    nomor_whatsapp: normalWA(wa),
  });

  const p = data.pesanan;
  const c = data.pelanggan;
  const b = data.pembayaran;
  const k = data.kendaraan;
  const j = data.jadwal;
  const no = data.kursi || [];

  if (!p || !c || !k)
    throw new Error("Data tiket tidak lengkap.");

  const lunas = b?.status_pembayaran === "terverifikasi";

  const batal = CONFIG.STATUS_BATAL.includes(
    p.status_pemesanan,
  );

  const perluBukti =
    b &&
    !lunas &&
    !batal &&
    b.metode_pembayaran === "transfer";

  const baris = (l, v) =>
    `<div class="flex justify-between gap-4 border-b border-dashed py-2">
      <span class="text-slate-500">${l}</span>
      <b class="text-right">${v}</b>
    </div>`;

  modal(
    `
    <p class="text-sm font-bold text-amber-600">
      ${lunas && !batal ? "E-TIKET" : "INVOICE"} ·
      ${esc(CONFIG.NAMA_USAHA)}
    </p>

    <h3 class="text-3xl font-extrabold tracking-wider" id="kode">
      ${esc(p.kode_booking)}
    </h3>

    <div class="my-3 flex gap-2">
      ${badge(p.status_pemesanan)}
      ${badge(b?.status_pembayaran || "belum_bayar")}
    </div>

    <div class="text-sm">
      ${baris("Nama", esc(c.nama))}

      ${baris("Kendaraan", esc(k.nama_kendaraan))}

      ${baris(
        "Tanggal",
        tglID(p.tanggal_mulai) +
          (
            tgl(p.tanggal_selesai) !== tgl(p.tanggal_mulai)
              ? " – " + tglID(p.tanggal_selesai)
              : ""
          ) +
          (j ? " · " + jam(j.jam_berangkat) : ""),
      )}

      ${baris(
        "Rute",
        `${esc(p.lokasi_jemput)} → ${esc(p.tujuan)}`,
      )}

      ${no.length ? baris("Kursi", esc(no.join(", "))) : ""}

      ${baris(
        "Metode",
        esc(
          String(b?.metode_pembayaran || "-").replace(/_/g, " "),
        ),
      )}

      ${baris("Total", rupiah(p.total_harga))}
    </div>

    <div id="qr" class="mt-4 flex justify-center"></div>

    ${
      perluBukti
        ? `
        <div class="no-print mt-4 rounded-2xl bg-amber-50 p-4">
          <p class="text-sm">
            Bayar <b>${rupiah(p.total_harga)}</b>
            ke ${esc(CONFIG.REKENING)}, lalu unggah buktinya.
          </p>

          ${
            b.status_pembayaran === "ditolak"
              ? '<p class="mt-1 text-sm font-bold text-rose-700">Bukti sebelumnya ditolak. Silakan unggah ulang.</p>'
              : b.bukti_pembayaran
              ? '<p class="mt-1 text-sm font-bold text-emerald-700">Bukti sudah diunggah dan menunggu verifikasi.</p>'
              : ""
          }

          <input
            type="file"
            id="bukti"
            accept="image/jpeg,image/png,image/webp"
            class="mt-3 w-full text-sm"
            aria-label="Bukti pembayaran"
            ${b.bukti_pembayaran && b.status_pembayaran !== "ditolak" ? "disabled" : ""}
          >
        </div>
        `
        : ""
    }

    
<div class="no-print mt-5 flex flex-wrap gap-2">
  <button class="btn btn-gelap" id="cetak">
    Cetak / simpan PDF
  </button>

  ${
    ["menunggu_pembayaran", "dikonfirmasi"].includes(
      p.status_pemesanan,
    )
      ? `
      <button class="btn bg-red-600 text-white" id="batal-pesanan">
        Batalkan Pesanan
      </button>
      `
      : ""
  }

  <a
    class="btn bg-emerald-500 text-white"
    target="_blank"
    rel="noopener"
    href="${linkWA(
      c.nomor_whatsapp,
      `Pesanan ${p.kode_booking} di ${CONFIG.NAMA_USAHA}
${k.nama_kendaraan}, ${tglID(p.tanggal_mulai)}
Total ${rupiah(p.total_harga)}
Status: ${p.status_pemesanan}`,
    )}"
  >
    Simpan ke WhatsApp saya
  </a>
</div>

    </div>
    `,
    "max-w-lg",
  );

  // QR hanya muncul setelah pembayaran terverifikasi.
  if (window.QRCode && lunas && !batal) {
    new QRCode($("#qr"), {
      text: p.kode_booking,
      width: 130,
      height: 130,
    });
  }

  $("#cetak").onclick = () => window.print();

$("#batal-pesanan")?.addEventListener("click", async () => {
  if (!(await konfirmasiBatal())) return;

  try {
    const hasilBatal = await api("tiket/batal", "POST", {
      kode_booking: p.kode_booking,
      nomor_whatsapp: c.nomor_whatsapp,
    });

    toast(hasilBatal?.pesan || "Pesanan berhasil dibatalkan.");
    await tiket(p.kode_booking, c.nomor_whatsapp);
  } catch (err) {
    toast(err.message || "Gagal membatalkan pesanan.", true);
  }
});

  // Unggah bukti pembayaran.
  $("#bukti")?.addEventListener("change", async (e) => {
    const file = e.target.files[0];

    if (!file) return;

    try {
      const dataGambar = await kompresGambar(file);

      await api("tiket/bukti", "POST", {
        kode_booking: p.kode_booking,
        nomor_whatsapp: c.nomor_whatsapp,
        bukti_pembayaran: dataGambar,
      });

      toast("Bukti terkirim, menunggu verifikasi admin.");

      await tiket(p.kode_booking, c.nomor_whatsapp);
    } catch (err) {
      toast(err.message || "Gagal mengunggah bukti.", true);
      e.target.value = "";
    }
  });
}


// Dialog sendiri, ditumpuk di atas tiket (modal() akan menutup tiket)
function konfirmasiBatal() {
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.className =
      "no-print fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4 animate-pudar";
    el.innerHTML = `
      <div role="alertdialog" aria-modal="true" class="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl animate-muncul">
        <h3 class="text-xl font-extrabold">Batalkan pesanan?</h3>
        <p class="mt-2 text-sm text-slate-500">Pesanan yang sudah dibatalkan tidak bisa diaktifkan lagi.</p>
        <div class="mt-6 grid grid-cols-2 gap-3">
          <button type="button" class="btn btn-garis" data-jawab="tidak">Kembali</button>
          <button type="button" class="btn bg-rose-600 text-white" data-jawab="ya">Ya, batalkan</button>
        </div>
      </div>`;

    el.addEventListener("click", (e) => {
      const tombol = e.target.closest("[data-jawab]");
      if (!tombol) return;
      el.remove();
      resolve(tombol.dataset.jawab === "ya");
    });

    document.body.appendChild(el);
  });
}

document.addEventListener("click", (e) => {
  const t = e.target.closest(
    "[data-detail],[data-pesan],[data-jenis],[data-pilih],[data-kursi]",
  );
  if (!t) return;
  const d = t.dataset;
  if (d.detail) detail(d.detail);
  else if (d.pesan) formPesan(d.pesan);
  else if (d.kursi) {
  const maksKursi = Number(F.k.kapasitas);

  if (F.kursi.has(d.kursi)) {
    F.kursi.delete(d.kursi);
  } else if (F.kursi.size < maksKursi) {
    F.kursi.set(d.kursi, d.no);
  } else {
    return toast(`Maksimal ${maksKursi} kursi.`, true);
  }

  t.setAttribute("aria-pressed", F.kursi.has(d.kursi));
  hitung();
} else {
    filterJenis = d.jenis ?? d.pilih;
    $$("#filter button").forEach(
      (b) =>
        (b.className = `btn ${b.dataset.jenis === filterJenis ? "btn-gelap" : "btn-garis"}`),
    );
    tampilArmada();
    if (d.pilih) $("#armada").scrollIntoView();
  }
});

$("#formCek").addEventListener("submit", async (e) => {
  e.preventDefault();
  const v = Object.fromEntries(new FormData(e.target));
  try {
    await tiket(v.kode.trim().toUpperCase(), v.wa);
  } catch (err) {
    toast(err.message, true);
  }
});

muat();